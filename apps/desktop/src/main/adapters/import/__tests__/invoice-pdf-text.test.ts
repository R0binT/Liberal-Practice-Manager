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
});
