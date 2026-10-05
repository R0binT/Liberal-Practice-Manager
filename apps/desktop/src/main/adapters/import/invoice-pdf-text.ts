import zlib from 'node:zlib';

const STREAM_TOKEN = 'stream';

/**
 * Pulls visible text out of a PDF buffer (literal strings and simple
 * ToUnicode maps). Enough for invoices produced by this app.
 */
export const extractPdfText = (buffer: Buffer): string => {
  const streams = findStreams(buffer);
  const decoded = streams.map(decodeStream);
  const cmap = buildCmap(decoded);
  return decoded
    .map(stream => extractTextFromContent(stream.toString('latin1'), cmap))
    .filter(text => text.length > 0)
    .join('\n');
};

const findStreams = (buffer: Buffer): Buffer[] => {
  const streams: Buffer[] = [];
  let cursor = 0;
  while (cursor < buffer.length) {
    const marker = buffer.indexOf(STREAM_TOKEN, cursor);
    if (marker < 0) {
      break;
    }
    if (!isStreamKeyword(buffer, marker)) {
      cursor = marker + STREAM_TOKEN.length;
      continue;
    }
    const dataStart = streamDataStart(buffer, marker);
    if (dataStart === undefined) {
      cursor = marker + STREAM_TOKEN.length;
      continue;
    }
    const dataEnd = streamDataEnd(buffer, marker, dataStart);
    if (dataEnd === undefined || dataEnd < dataStart) {
      break;
    }
    if (!isImageStream(buffer, marker)) {
      streams.push(buffer.subarray(dataStart, dataEnd));
    }
    cursor = dataEnd;
  }
  return streams;
};

const isStreamKeyword = (buffer: Buffer, marker: number): boolean => {
  if (marker >= 3 && buffer.subarray(marker - 3, marker).toString('latin1') === 'end') {
    return false;
  }
  if (marker === 0) {
    return true;
  }
  const previous = buffer[marker - 1];
  return previous === 0x0a || previous === 0x0d || previous === 0x20;
};

const streamDataStart = (buffer: Buffer, marker: number): number | undefined => {
  const dataStart = marker + STREAM_TOKEN.length;
  if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) {
    return dataStart + 2;
  }
  if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) {
    return dataStart + 1;
  }
  return undefined;
};

const streamDataEnd = (buffer: Buffer, marker: number, dataStart: number): number | undefined => {
  const declared = readDeclaredLength(buffer, marker);
  if (declared !== undefined && dataStart + declared <= buffer.length) {
    return dataStart + declared;
  }
  const end = buffer.indexOf('endstream', dataStart);
  if (end < 0) {
    return undefined;
  }
  let dataEnd = end;
  if (buffer[dataEnd - 1] === 0x0a) {
    dataEnd -= 1;
  }
  if (buffer[dataEnd - 1] === 0x0d) {
    dataEnd -= 1;
  }
  return dataEnd;
};

const readDeclaredLength = (buffer: Buffer, marker: number): number | undefined => {
  const start = Math.max(0, marker - 400);
  const prelude = buffer.subarray(start, marker).toString('latin1');
  const matches = [...prelude.matchAll(/\/Length\s+(\d+)/g)];
  const last = matches[matches.length - 1];
  if (!last) {
    return undefined;
  }
  return Number(last[1]);
};

const isImageStream = (buffer: Buffer, marker: number): boolean => {
  const start = Math.max(0, marker - 250);
  const prelude = buffer.subarray(start, marker).toString('latin1');
  return /\/Subtype\s*\/Image\b/.test(prelude) || prelude.includes('/DCTDecode');
};

const decodeStream = (data: Buffer): Buffer => {
  if (data.length < 2 || data[0] !== 0x78) {
    return data;
  }
  try {
    return zlib.inflateSync(data);
  } catch {
    return data;
  }
};

const buildCmap = (streams: readonly Buffer[]): ReadonlyMap<string, string> => {
  const cmap = new Map<string, string>();
  for (const stream of streams) {
    const text = stream.toString('latin1');
    collectBfChars(text, cmap);
    collectBfRanges(text, cmap);
  }
  return cmap;
};

const collectBfChars = (text: string, cmap: Map<string, string>): void => {
  const blocks = text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g);
  for (const block of blocks) {
    const pairs = block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const pair of pairs) {
      cmap.set(pair[1].toLowerCase(), hexToUnicode(pair[2]));
    }
  }
};

const collectBfRanges = (text: string, cmap: Map<string, string>): void => {
  const blocks = text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g);
  for (const block of blocks) {
    const ranges = block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const range of ranges) {
      addCodeRange(cmap, range[1], range[2], range[3]);
    }
  }
};

const addCodeRange = (
  cmap: Map<string, string>,
  startHex: string,
  endHex: string,
  destHex: string
): void => {
  const start = Number.parseInt(startHex, 16);
  const end = Number.parseInt(endHex, 16);
  const dest = Number.parseInt(destHex, 16);
  const width = startHex.length;
  const span = Math.min(end - start, 512);
  for (let offset = 0; offset <= span; offset += 1) {
    const key = (start + offset).toString(16).padStart(width, '0');
    cmap.set(key.toLowerCase(), String.fromCodePoint(dest + offset));
  }
};

const hexToUnicode = (hex: string): string => {
  let text = '';
  for (let index = 0; index + 3 < hex.length; index += 4) {
    text += String.fromCharCode(Number.parseInt(hex.slice(index, index + 4), 16));
  }
  return text.length > 0 ? text : String.fromCharCode(Number.parseInt(hex, 16));
};

const extractTextFromContent = (content: string, cmap: ReadonlyMap<string, string>): string => {
  if (!content.includes('Tj') && !content.includes('TJ')) {
    return '';
  }
  if (content.includes('beginbfchar') || content.includes('beginbfrange')) {
    return '';
  }
  const lines: string[] = [];
  let line = '';
  let index = 0;
  while (index < content.length) {
    if (content.startsWith('T*', index) || content.startsWith('ET', index)) {
      pushLine(lines, line);
      line = '';
      index += content.startsWith('T*', index) ? 2 : 2;
      continue;
    }
    if (content[index] === '(') {
      const literal = readLiteral(content, index);
      if (!literal) {
        break;
      }
      line += literalToUtf8(literal.text);
      index = literal.end;
      continue;
    }
    if (content[index] === '<' && content[index + 1] !== '<') {
      const hexEnd = content.indexOf('>', index + 1);
      if (hexEnd < 0) {
        break;
      }
      line += decodeHexString(content.slice(index + 1, hexEnd), cmap);
      index = hexEnd + 1;
      continue;
    }
    index += 1;
  }
  pushLine(lines, line);
  return lines.join('\n');
};

const pushLine = (lines: string[], line: string): void => {
  const trimmed = line.trim();
  if (trimmed.length > 0) {
    lines.push(trimmed);
  }
};

const readLiteral = (content: string, start: number): { text: string; end: number } | undefined => {
  let depth = 0;
  let raw = '';
  for (let index = start; index < content.length; index += 1) {
    const char = content[index] ?? '';
    if (char === '\\') {
      raw += char;
      const escaped = content[index + 1];
      if (escaped !== undefined) {
        raw += escaped;
        index += 1;
      }
      continue;
    }
    if (char === '(') {
      if (depth > 0) {
        raw += char;
      }
      depth += 1;
      continue;
    }
    if (char === ')') {
      depth -= 1;
      if (depth === 0) {
        return { text: decodePdfLiteral(raw), end: index + 1 };
      }
      raw += char;
      continue;
    }
    if (depth > 0) {
      raw += char;
    }
  }
  return undefined;
};

const decodePdfLiteral = (source: string): string => {
  let result = '';
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char !== '\\') {
      result += char ?? '';
      continue;
    }
    const next = source[index + 1];
    if (next === undefined) {
      break;
    }
    const simple: Readonly<Record<string, string>> = {
      n: '\n',
      r: '\r',
      t: '\t',
      b: '\b',
      f: '\f',
      '(': '(',
      ')': ')',
      '\\': '\\',
    };
    if (simple[next] !== undefined) {
      result += simple[next];
      index += 1;
      continue;
    }
    const octal = /^[0-7]{1,3}/.exec(source.slice(index + 1));
    if (octal) {
      result += String.fromCharCode(Number.parseInt(octal[0], 8));
      index += octal[0].length;
      continue;
    }
    result += next;
    index += 1;
  }
  return result;
};

const literalToUtf8 = (latin1: string): string => {
  const asUtf8 = Buffer.from(latin1, 'latin1').toString('utf8');
  return asUtf8.includes('\uFFFD') ? latin1 : asUtf8;
};

const decodeHexString = (hex: string, cmap: ReadonlyMap<string, string>): string => {
  const compact = hex.replace(/[^0-9A-Fa-f]/g, '');
  if (compact.length === 0) {
    return '';
  }
  const mapped = applyCmap(compact, cmap);
  if (mapped !== undefined) {
    return mapped;
  }
  if (compact.toLowerCase().startsWith('feff') && compact.length % 4 === 0) {
    return hexToUtf16(compact.slice(4));
  }
  return hexToLatin1(compact);
};

const applyCmap = (compact: string, cmap: ReadonlyMap<string, string>): string | undefined => {
  const keySize = dominantKeySize(cmap);
  if (keySize === 0 || compact.length % keySize !== 0) {
    return undefined;
  }
  let decoded = '';
  for (let index = 0; index < compact.length; index += keySize) {
    const char = cmap.get(compact.slice(index, index + keySize).toLowerCase());
    if (char === undefined) {
      return undefined;
    }
    decoded += char;
  }
  return decoded;
};

const dominantKeySize = (cmap: ReadonlyMap<string, string>): number => {
  const counts = new Map<number, number>();
  for (const key of cmap.keys()) {
    counts.set(key.length, (counts.get(key.length) ?? 0) + 1);
  }
  let bestSize = 0;
  let bestCount = 0;
  for (const [size, count] of counts) {
    if (count > bestCount) {
      bestSize = size;
      bestCount = count;
    }
  }
  return bestSize;
};

const hexToUtf16 = (compact: string): string => {
  let decoded = '';
  for (let index = 0; index < compact.length; index += 4) {
    decoded += String.fromCharCode(Number.parseInt(compact.slice(index, index + 4), 16));
  }
  return decoded;
};

const hexToLatin1 = (compact: string): string => {
  let decoded = '';
  for (let index = 0; index + 1 < compact.length; index += 2) {
    decoded += String.fromCharCode(Number.parseInt(compact.slice(index, index + 2), 16));
  }
  return decoded;
};
