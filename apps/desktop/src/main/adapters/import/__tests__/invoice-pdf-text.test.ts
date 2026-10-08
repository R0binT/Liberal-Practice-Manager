import zlib from 'node:zlib';

import PDFDocument from 'pdfkit';

import { extractPdfText } from '../invoice-pdf-text';

const renderPdf = (lines: readonly string[]): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const document = new PDFDocument();
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    for (const line of lines) {
      document.text(line);
    }
    document.end();
  });

const wrapStream = (body: Buffer, prelude = ''): Buffer =>
  Buffer.concat([
    Buffer.from(`%PDF-1.4\n1 0 obj\n<< ${prelude} /Length ${body.length} >>\nstream\n`),
    body,
    Buffer.from('\nendstream\nendobj\n'),
  ]);

describe('extractPdfText', () => {
  it('reads a literal string from an uncompressed stream', () => {
    const pdf = wrapStream(Buffer.from('BT (FACTURE-2026-001) Tj ET', 'latin1'));

    expect(extractPdfText(pdf)).toContain('FACTURE-2026-001');
  });

  it('reads a FlateDecode stream', () => {
    const compressed = zlib.deflateSync(Buffer.from('BT (Total HT : 60.00 €) Tj ET', 'utf8'));
    const pdf = wrapStream(compressed);

    expect(extractPdfText(pdf)).toContain('Total HT : 60.00');
  });

  it('reads text written by PDFKit', async () => {
    const pdf = await renderPdf(['FACTURE-2026-008', 'Date : 4 mars 2026', 'Total HT : 80.00 €']);

    const text = extractPdfText(pdf);
    expect(text).toContain('FACTURE-2026-008');
    expect(text).toContain('Total HT');
    expect(text).toContain('80.00');
  });

  it('applies a ToUnicode map to hex strings', () => {
    const cmap = Buffer.from('beginbfchar\n<41> <0046>\n<42> <0041>\nendbfchar\n', 'latin1');
    const content = Buffer.from('BT <4142> Tj ET', 'latin1');
    const pdf = Buffer.concat([wrapStream(cmap), wrapStream(content)]);

    expect(extractPdfText(pdf)).toContain('FA');
  });

  it('skips image streams, false stream words, and streams without text operators', () => {
    const image = Buffer.from(
      '<< /Subtype /Image >>\nstream\nBT (SECRET) Tj ET\nendstream\n',
      'latin1'
    );
    const dct = Buffer.from('<< /DCTDecode >>\nstream\nBT (SECRET) Tj ET\nendstream\n', 'latin1');
    const plain = Buffer.from('<< >>\nstream\nBT (KEEP) Tj ET\nendstream\n', 'latin1');
    const noise = Buffer.from('endstream Xstream streamNOPE\n', 'latin1');

    expect(extractPdfText(image)).toBe('');
    expect(extractPdfText(dct)).toBe('');
    expect(extractPdfText(Buffer.concat([noise, plain]))).toContain('KEEP');
    expect(extractPdfText(Buffer.from('BT (NOOP) ET', 'latin1'))).toBe('');
    expect(extractPdfText(Buffer.alloc(0))).toBe('');
  });

  it('reads a stream that starts at byte zero and one that uses CR LF', () => {
    const atStart = Buffer.from('stream\nBT (START) Tj ET\nendstream', 'latin1');
    const crlf = Buffer.from('stream\r\nBT (CRLF) Tj ET\r\nendstream', 'latin1');
    const crOnly = Buffer.from(' << >>\rstream\rBT (CR) Tj ET\r\nendstream', 'latin1');

    expect(extractPdfText(atStart)).toContain('START');
    expect(extractPdfText(crlf)).toContain('CRLF');
    expect(extractPdfText(crOnly)).toContain('CR');
  });

  it('uses the last declared length and stops when the stream never ends', () => {
    const declared = Buffer.from(
      '<< /Length 2 /Length 11 >>\nstream\nBT (AB) TjJUNK\nendstream',
      'latin1'
    );
    const truncated = Buffer.from('<< /Length 99999 >>\nstream\nBT (LOST) Tj ET', 'latin1');
    const broken = Buffer.from('stream\nBT (OK) Tj ET\nendstream\nstream\r\nendstream', 'latin1');

    expect(extractPdfText(declared)).toContain('AB');
    expect(extractPdfText(truncated)).toBe('');
    expect(extractPdfText(broken)).toContain('OK');
  });

  it('returns the original bytes when deflate fails', () => {
    const broken = Buffer.from([0x78, 0x00, 0x01]);
    const pdf = wrapStream(broken);
    expect(extractPdfText(pdf)).toBe('');
    expect(extractPdfText(wrapStream(Buffer.from([0x41])))).toBe('');
  });

  it('decodes literals, hex strings, and a ToUnicode range', () => {
    const cmap = Buffer.from(
      [
        'beginbfchar',
        '<41> <46>',
        '<0042> <00410042>',
        '<0043> <0043>',
        'endbfchar',
        'beginbfrange',
        '<10> <12> <41>',
        '<0000> <0258> <0041>',
        'endbfrange',
      ].join('\n'),
      'latin1'
    );
    const literal = Buffer.from(
      'BT (a(b)c) Tj T* (a\\n\\r\\t\\b\\f\\(\\)\\\\\\101\\7\\q) Tj ET (   ) Tj',
      'latin1'
    );
    const hex = Buffer.from('BT <101112> Tj ET <> <41 <</X>>', 'latin1');
    const unicode = Buffer.from('BT <FEFF0041> Tj ET', 'latin1');
    const odd = Buffer.from('BT <414> Tj ET', 'latin1');
    const cmapText = Buffer.from('BT <41> Tj ET beginbfchar endbfchar', 'latin1');

    const text = extractPdfText(
      Buffer.concat([
        wrapStream(cmap),
        wrapStream(literal),
        wrapStream(hex),
        wrapStream(unicode),
        wrapStream(odd),
        wrapStream(cmapText),
      ])
    );
    expect(text).toContain('a(b)c');
    expect(text).toContain('A');
    expect(text).not.toContain('beginbfchar');
  });

  it('keeps latin1 when a literal is not valid UTF-8 and ignores an open string', () => {
    const invalidUtf8 = Buffer.from('BT (\\377) Tj ET', 'latin1');
    const openLiteral = Buffer.from('BT (hello Tj', 'latin1');
    const openHex = Buffer.from('BT <4142 Tj', 'latin1');
    const arrayText = Buffer.from('BT [(Hello)] TJ ET', 'latin1');

    expect(extractPdfText(wrapStream(invalidUtf8))).toContain('\u00ff');
    expect(extractPdfText(wrapStream(openLiteral))).toBe('');
    expect(extractPdfText(wrapStream(openHex))).toBe('');
    expect(extractPdfText(wrapStream(arrayText))).toContain('Hello');
  });

  it('reads a stream that is not wrapped in a newline and a trailing escape', () => {
    const tight = Buffer.from('stream\nBT (X) Tj ETendstream', 'latin1');
    const body = Buffer.from('Tj (hello\\', 'latin1');
    const trailing = Buffer.concat([
      Buffer.from(`<< /Length ${body.length} >>\nstream\n`, 'latin1'),
      body,
    ]);
    expect(extractPdfText(tight)).toContain('X');
    expect(extractPdfText(trailing)).toBe('');
  });

  it('keeps the most common character width when a map mixes sizes', () => {
    const cmap = Buffer.from(
      'beginbfchar\n<41> <41>\n<42> <42>\n<0043> <0043>\nendbfchar\n',
      'latin1'
    );
    const content = Buffer.from('BT <4142> Tj ET', 'latin1');
    expect(extractPdfText(Buffer.concat([wrapStream(cmap), wrapStream(content)]))).toContain('AB');
  });
});
