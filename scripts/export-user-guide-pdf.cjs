const fs = require('node:fs');
const path = require('node:path');
const { marked } = require('marked');
const { chromium } = require('playwright');

function slugify(value, usedSlugs) {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  if (!usedSlugs.has(base)) {
    usedSlugs.add(base);
    return base;
  }
  let index = 2;
  while (usedSlugs.has(`${base}-${index}`)) {
    index += 1;
  }
  const unique = `${base}-${index}`;
  usedSlugs.add(unique);
  return unique;
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function addAnchorsAndToc(markdown) {
  const lines = markdown.split(/\r?\n/);
  const headings = [];
  const usedSlugs = new Set();
  const transformedLines = lines.map(line => {
    const sanitizedLine = line.trimEnd();
    const match = sanitizedLine.match(/^(#{2,3})\s+(.+)$/);
    if (!match) {
      return line;
    }
    const level = match[1].length;
    const title = match[2].trim();
    const id = slugify(title, usedSlugs);
    headings.push({ level, title, id });
    if (level === 2) {
      return `<h2 id="${id}" class="section-title">${escapeHtml(title)}</h2>`;
    }
    return `<h3 id="${id}" class="subsection-title">${escapeHtml(title)}</h3>`;
  });
  const tocItems = headings
    .filter(({ level }) => level === 2 || level === 3)
    .map(
      ({ level, title, id }) =>
        `<li class="toc-level-${level}"><a href="#${id}"><span class="toc-text">${escapeHtml(title)}</span><span class="toc-leader" aria-hidden="true"></span><span class="toc-page" data-target="${id}"></span></a></li>`
    )
    .join('\n');
  const tocBlock = `<div class="page-break"></div>\n\n<h2 class="toc-title">Table of Contents</h2>\n<ul class="toc-list">\n${tocItems}\n</ul>\n<div class="page-break"></div>\n`;
  const transformedMarkdown = transformedLines.join('\n');
  const separator = '\n---\n';
  const splitIndex = transformedMarkdown.indexOf(separator);
  if (splitIndex === -1) {
    return `${tocBlock}\n${transformedMarkdown}`;
  }
  return `${transformedMarkdown.slice(0, splitIndex)}\n\n${tocBlock}${transformedMarkdown.slice(splitIndex)}`;
}

function imageFileToDataUri(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const extension = path.extname(filePath).toLowerCase();
  const mimeType = extension === '.jpg' || extension === '.jpeg' ? 'image/jpeg' : 'image/png';
  const base64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mimeType};base64,${base64}`;
}

async function main() {
  const root = path.resolve(__dirname, '..');
  const docsDir = path.join(root, 'docs');
  const packageJsonPath = path.join(root, 'package.json');
  const logoPath = path.join(root, 'assets', 'logo.png');
  const markdownPath = path.join(root, 'docs', 'CLIENT-USER-GUIDE.md');
  const outputPdfPath = path.join(root, 'docs', 'CLIENT-USER-GUIDE.pdf');
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const productName = packageJson.productName || packageJson.name || 'Liberal Practice Manager';
  const productVersion = packageJson.version || 'N/A';
  const generatedAt = new Date().toLocaleDateString('en-GB');
  const logoDataUri = imageFileToDataUri(logoPath);
  const markdown = fs.readFileSync(markdownPath, 'utf8');
  const markdownWithAnchorsAndToc = addAnchorsAndToc(markdown);
  const markdownWithEmbeddedImages = markdownWithAnchorsAndToc.replace(
    /\((\.\/user-guide\/screenshots\/[^)]+)\)/g,
    (_match, relPath) => {
      const normalizedRelPath = relPath.replace(/^\.\//, '');
      const absolutePath = path.join(docsDir, normalizedRelPath);
      if (!fs.existsSync(absolutePath)) {
        return `(${relPath})`;
      }
      const extension = path.extname(absolutePath).toLowerCase();
      const mimeType = extension === '.jpg' || extension === '.jpeg' ? 'image/jpeg' : 'image/png';
      const base64 = fs.readFileSync(absolutePath).toString('base64');
      return `(data:${mimeType};base64,${base64})`;
    }
  );
  const htmlBody = marked.parse(markdownWithEmbeddedImages);
  const coverHtml = `
    <section class="cover-page">
      <div class="cover-card">
        ${
          logoDataUri
            ? `<img class="cover-logo" src="${logoDataUri}" alt="${escapeHtml(productName)} logo" />`
            : ''
        }
        <div class="cover-label">User Manual</div>
        <h1>${escapeHtml(productName)}</h1>
        <p class="cover-subtitle">Complete guide for daily practice management workflows</p>
        <div class="cover-meta">
          <div><strong>Version:</strong> ${escapeHtml(String(productVersion))}</div>
          <div><strong>Generated:</strong> ${escapeHtml(generatedAt)}</div>
        </div>
      </div>
    </section>
    <div class="page-break"></div>
  `;
  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: Arial, Helvetica, sans-serif; line-height: 1.65; color: #1f2937; max-width: 820px; margin: 24px auto; padding: 0 14px; }
      .cover-page { min-height: 92vh; display: flex; align-items: center; justify-content: center; }
      .cover-card {
        width: 100%;
        max-width: 760px;
        border-top: 6px solid #0f766e;
        border-bottom: 1px solid #d1d5db;
        padding: 54px 28px 40px 28px;
        text-align: center;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .cover-logo {
        width: 168px;
        height: 168px;
        object-fit: contain;
        margin: 0 auto 18px auto;
        border: 0;
      }
      .cover-label {
        display: inline-block;
        font-size: 11px;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: #0f766e;
        margin-bottom: 12px;
        font-weight: 700;
      }
      .cover-card h1 {
        font-size: 46px;
        line-height: 1.12;
        margin: 0;
        letter-spacing: -0.02em;
        max-width: 640px;
      }
      .cover-subtitle {
        font-size: 17px;
        color: #4b5563;
        margin: 14px auto 0 auto;
        max-width: 560px;
      }
      .cover-meta {
        margin: 30px auto 0 auto;
        padding-top: 14px;
        border-top: 1px solid #e5e7eb;
        max-width: 320px;
        font-size: 13px;
        color: #111827;
        display: grid;
        gap: 7px;
      }
      .page-break { page-break-after: always; break-after: page; }
      h1, h2, h3 { color: #111827; }
      h1 { margin-top: 0; margin-bottom: 0.55rem; }
      h2 { font-size: 1.6rem; margin-top: 1.2rem; margin-bottom: 0.9rem; }
      h3 { font-size: 1.22rem; margin-top: 1rem; margin-bottom: 0.7rem; }
      h2, h3 { break-after: avoid-page; page-break-after: avoid; }
      h2 + *, h3 + * { break-before: avoid-page; page-break-before: avoid; }
      .section-title { break-before: page; page-break-before: always; }
      .section-title:first-of-type { break-before: auto; page-break-before: auto; }
      .toc-title { break-before: auto; page-break-before: auto; }
      .toc-list {
        list-style: none;
        margin: 0.35rem 0 0 0;
        padding: 0;
      }
      .toc-list li {
        margin: 0.14rem 0;
      }
      .toc-level-2 { padding-left: 0.2rem; }
      .toc-level-3 { padding-left: 1.35rem; }
      .toc-list a {
        text-decoration: none;
        color: #1f2937;
        display: flex;
        align-items: baseline;
        width: 100%;
        font-size: 11.5px;
        line-height: 1.2;
      }
      .toc-text { white-space: nowrap; }
      .toc-leader {
        flex: 1;
        height: 1px;
        margin: 0 0.55rem;
        border-bottom: 1px dotted #9ca3af;
        transform: translateY(-2px);
      }
      .toc-page {
        min-width: 20px;
        text-align: right;
        font-variant-numeric: tabular-nums;
      }
      p, li { font-size: 14px; }
      p { margin: 0 0 0.9rem 0; }
      ul, ol { margin: 0.45rem 0 1rem 1.35rem; padding: 0; }
      li + li { margin-top: 0.35rem; }
      p, ul, ol, table, img, blockquote { break-inside: avoid-page; page-break-inside: avoid; }
      table { border-collapse: collapse; width: 100%; font-size: 13px; margin: 0.6rem 0 1.1rem 0; }
      th, td { border: 1px solid #d1d5db; padding: 8px 10px; vertical-align: top; text-align: left; }
      img { max-width: 100%; height: auto; border: 1px solid #e5e7eb; border-radius: 8px; margin: 0.55rem 0 0.55rem 0; }
      code { background: #f3f4f6; padding: 1px 4px; border-radius: 4px; }
      pre code { display: block; padding: 8px; white-space: pre-wrap; }
    </style>
  </head>
  <body>${coverHtml}${htmlBody}</body>
</html>`;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => {
      const pageHeightPx = (297 / 25.4) * 96;
      const marginTopPx = (14 / 25.4) * 96;
      const marginBottomPx = (14 / 25.4) * 96;
      const contentPageHeightPx = pageHeightPx - marginTopPx - marginBottomPx;
      const tocPageNodes = document.querySelectorAll('.toc-page[data-target]');
      tocPageNodes.forEach(node => {
        const targetId = node.getAttribute('data-target');
        if (!targetId) {
          return;
        }
        const targetElement = document.getElementById(targetId);
        if (!targetElement) {
          node.textContent = '-';
          return;
        }
        const y = targetElement.getBoundingClientRect().top + window.scrollY;
        const pageNumber = Math.floor(y / contentPageHeightPx) + 1;
        node.textContent = String(pageNumber);
      });
    });
    await page.pdf({
      path: outputPdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '14mm', right: '12mm', bottom: '14mm', left: '12mm' },
    });
  } finally {
    await browser.close();
  }

  console.log(`PDF generated: ${outputPdfPath}`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
