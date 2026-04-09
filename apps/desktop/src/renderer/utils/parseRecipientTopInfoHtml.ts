import type { RecipientTopInfoSegment } from '../../shared/types/pdf';

/** Parse HTML from WYSIWYG editor into lines of segments for PDF generation */
export function parseRecipientTopInfoHtml(html: string): RecipientTopInfoSegment[][] {
  if (!html?.trim()) return [];

  const doc = new DOMParser().parseFromString(`<body>${html.trim()}</body>`, 'text/html');
  const lines: RecipientTopInfoSegment[][] = [];
  let currentLine: RecipientTopInfoSegment[] = [];

  function walk(node: Node, format: { bold: boolean; color: string | undefined }): void {
    if (node.nodeType === Node.TEXT_NODE) {
      const textContent = node.textContent || '';
      if (textContent.length > 0) {
        currentLine.push({
          text: textContent,
          ...(format.bold && { bold: true }),
          ...(format.color && { color: format.color }),
        });
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'br' || tag === 'div' || tag === 'p') {
      if (currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = [];
      }
      if (tag === 'br') return;
    }

    const nextFormat = { ...format };
    if (tag === 'b' || tag === 'strong') nextFormat.bold = true;
    const colorAttr = (el as HTMLElement).getAttribute?.('color') || el.style?.color;
    if (colorAttr) {
      const color = String(colorAttr);
      if (color.startsWith('#')) nextFormat.color = color;
      else if (color.startsWith('rgb')) {
        const m = color.match(/rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
        if (m)
          nextFormat.color = `#${[m[1], m[2], m[3]]
            .map(n => parseInt(n, 10).toString(16).padStart(2, '0'))
            .join('')}`;
      } else nextFormat.color = color;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i], nextFormat);
    }

    if (tag === 'br' || tag === 'div' || tag === 'p') {
      if (currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = [];
      }
    }
  }

  const body = doc.body;
  if (body) {
    for (let i = 0; i < body.childNodes.length; i++) {
      walk(body.childNodes[i], { bold: false, color: undefined });
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);

  return lines;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Keep only line breaks and bold formatting from rich text input. */
export function sanitizeRecipientTopInfoHtml(html: string): string {
  const hasTrailingLineBreak =
    /(?:<br\s*\/?>|<\/div>|<\/p>)\s*$/i.test(html) ||
    /<div>\s*<br\s*\/?>\s*<\/div>\s*$/i.test(html);
  const lines = parseRecipientTopInfoHtml(html);
  if (lines.length === 0) {
    return '';
  }
  const normalized = lines
    .map(line =>
      line
        .map(segment => {
          const safeText = escapeHtml(segment.text);
          return segment.bold ? `<strong>${safeText}</strong>` : safeText;
        })
        .join('')
    )
    .join('<br />');
  return hasTrailingLineBreak ? `${normalized}<br />` : normalized;
}
