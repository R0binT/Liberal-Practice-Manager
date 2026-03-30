/**
 * Replace <div className={IDENT}> with <Box sx={...}> using a map, then match </div> -> </Box>
 * with a stack (line-based). Run from repo root: node scripts/layout-div-to-box.mjs <file> <mapName>
 * mapName: billing | quotes
 */
import fs from 'node:fs';

const billingMap = {
  VIEW_SHELL: 'layoutSx.viewShell',
  VIEW_HEADER: 'layoutSx.viewHeader',
  BILLING_CONTAINER: 'pageLayoutSx.billingContainer',
  BILLING_SELECTION_SIDEBAR: 'pageLayoutSx.billingSelectionSidebar',
  BILLING_GENERATE_SECTION: 'pageLayoutSx.billingGenerateSection',
  FORM_GROUP: 'layoutSx.formGroup',
  FORM_ROW: 'layoutSx.formRow',
  SESSIONS_PREVIEW: 'pageLayoutSx.sessionsPreview',
  APPOINTMENT_CHECKBOX_CONTENT: 'pageLayoutSx.appointmentCheckboxContent',
  APPOINTMENT_META: 'pageLayoutSx.appointmentMeta',
  APPOINTMENT_INVOICE_INFO: 'pageLayoutSx.appointmentInvoiceInfo',
  APPOINTMENT_PRICE: 'pageLayoutSx.appointmentPrice',
  SESSION_TOTAL: 'pageLayoutSx.sessionTotal',
  INVOICE_PREVIEW: 'pageLayoutSx.invoicePreview',
  INVOICE_PREVIEW_CONTENT: 'pageLayoutSx.invoicePreviewContent',
  INVOICE_PREVIEW_HEADER: 'pageLayoutSx.invoicePreviewHeader',
  INVOICE_PREVIEW_TWO_COLUMNS: 'pageLayoutSx.invoicePreviewTwoColumns',
  INVOICE_PREVIEW_EMITTER: 'pageLayoutSx.invoicePreviewEmitter',
  INVOICE_PREVIEW_SECTION_TITLE: 'pageLayoutSx.invoicePreviewSectionTitle',
  INVOICE_PREVIEW_EMITTER_NAME: 'pageLayoutSx.invoicePreviewEmitterName',
  INVOICE_PREVIEW_EMITTER_TEXT: 'pageLayoutSx.invoicePreviewEmitterText',
  INVOICE_PREVIEW_EMITTER_EMAIL: 'pageLayoutSx.invoicePreviewEmitterEmail',
  INVOICE_PREVIEW_DATE: 'pageLayoutSx.invoicePreviewDate',
  INVOICE_PREVIEW_DATE_LABEL: 'pageLayoutSx.invoicePreviewDateLabel',
  INVOICE_PREVIEW_DATE_VALUE: 'pageLayoutSx.invoicePreviewDateValue',
  INVOICE_PREVIEW_RECIPIENT: 'pageLayoutSx.invoicePreviewRecipient',
  INVOICE_PREVIEW_RECIPIENT_TOP_INFO: 'pageLayoutSx.invoicePreviewRecipientTopInfo',
  INVOICE_PREVIEW_RECIPIENT_NAME: 'pageLayoutSx.invoicePreviewRecipientName',
  INVOICE_PREVIEW_RECIPIENT_TEXT: 'pageLayoutSx.invoicePreviewRecipientText',
  INVOICE_PREVIEW_TABLE_CONTAINER: 'pageLayoutSx.invoicePreviewTableContainer',
  INVOICE_PREVIEW_TABLE_HEADER: 'pageLayoutSx.invoicePreviewTableHeader',
  INVOICE_PREVIEW_COL_DESC: 'pageLayoutSx.invoicePreviewColDesc',
  INVOICE_PREVIEW_COL_DATE: 'pageLayoutSx.invoicePreviewColDate',
  INVOICE_PREVIEW_COL_PRICE: 'pageLayoutSx.invoicePreviewColPrice',
  INVOICE_PREVIEW_COL_AMOUNT: 'pageLayoutSx.invoicePreviewColAmount',
  INVOICE_PREVIEW_TABLE_BODY: 'pageLayoutSx.invoicePreviewTableBody',
  INVOICE_PREVIEW_TABLE_ROW: 'pageLayoutSx.invoicePreviewTableRow',
  INVOICE_PREVIEW_TOTAL: 'pageLayoutSx.invoicePreviewTotal',
  INVOICE_PREVIEW_TOTAL_LABEL: 'pageLayoutSx.invoicePreviewTotalLabel',
  INVOICE_PREVIEW_TOTAL_VALUE: 'pageLayoutSx.invoicePreviewTotalValue',
  INVOICE_PREVIEW_TVA: 'pageLayoutSx.invoicePreviewTva',
  INVOICE_PREVIEW_PAYMENT_CONDITIONS: 'pageLayoutSx.invoicePreviewPaymentConditions',
  INVOICE_PREVIEW_PAYMENT_CONDITIONS_TITLE: 'pageLayoutSx.invoicePreviewPaymentConditionsTitle',
  INVOICE_PREVIEW_PAYMENT_CONDITIONS_TEXT: 'pageLayoutSx.invoicePreviewPaymentConditionsText',
  INVOICE_PREVIEW_SIGNATURE: 'pageLayoutSx.invoicePreviewSignature',
  INVOICE_PREVIEW_FOOTER: 'pageLayoutSx.invoicePreviewFooter',
  INVOICE_PREVIEW_FOOTER_ITEM: 'pageLayoutSx.invoicePreviewFooterItem',
};

const quotesMap = {
  VIEW_SHELL: 'layoutSx.viewShell',
  VIEW_HEADER: 'layoutSx.viewHeader',
  BILLING_CONTAINER: 'pageLayoutSx.billingContainer',
  BILLING_SELECTION_SIDEBAR: 'pageLayoutSx.billingSelectionSidebar',
  BILLING_GENERATE_SECTION: 'pageLayoutSx.billingGenerateSection',
  FORM_GROUP: 'layoutSx.formGroup',
  FORM_ROW: 'layoutSx.formRow',
  FORM_CARD: 'layoutSx.formCard',
  APPOINTMENT_CHECKBOX_ITEM: 'pageLayoutSx.appointmentCheckboxItem',
  INVOICE_PREVIEW: 'pageLayoutSx.invoicePreview',
  INVOICE_PREVIEW_CONTENT: 'pageLayoutSx.invoicePreviewContent',
  INVOICE_PREVIEW_HEADER: 'pageLayoutSx.invoicePreviewHeader',
  INVOICE_PREVIEW_TWO_COLUMNS: 'pageLayoutSx.invoicePreviewTwoColumns',
  INVOICE_PREVIEW_EMITTER: 'pageLayoutSx.invoicePreviewEmitter',
  INVOICE_PREVIEW_SECTION_TITLE: 'pageLayoutSx.invoicePreviewSectionTitle',
  INVOICE_PREVIEW_EMITTER_NAME: 'pageLayoutSx.invoicePreviewEmitterName',
  INVOICE_PREVIEW_EMITTER_TEXT: 'pageLayoutSx.invoicePreviewEmitterText',
  INVOICE_PREVIEW_EMITTER_EMAIL: 'pageLayoutSx.invoicePreviewEmitterEmail',
  INVOICE_PREVIEW_DATE: 'pageLayoutSx.invoicePreviewDate',
  INVOICE_PREVIEW_DATE_LABEL: 'pageLayoutSx.invoicePreviewDateLabel',
  INVOICE_PREVIEW_DATE_VALUE: 'pageLayoutSx.invoicePreviewDateValue',
  INVOICE_PREVIEW_RECIPIENT: 'pageLayoutSx.invoicePreviewRecipient',
  INVOICE_PREVIEW_RECIPIENT_TOP_INFO: 'pageLayoutSx.invoicePreviewRecipientTopInfo',
  INVOICE_PREVIEW_RECIPIENT_NAME: 'pageLayoutSx.invoicePreviewRecipientName',
  INVOICE_PREVIEW_RECIPIENT_TEXT: 'pageLayoutSx.invoicePreviewRecipientText',
  INVOICE_PREVIEW_TABLE_CONTAINER: 'pageLayoutSx.invoicePreviewTableContainer',
  INVOICE_PREVIEW_TABLE_HEADER: 'pageLayoutSx.invoicePreviewTableHeader',
  INVOICE_PREVIEW_COL_DESC: 'pageLayoutSx.invoicePreviewColDesc',
  INVOICE_PREVIEW_COL_PRICE: 'pageLayoutSx.invoicePreviewColPrice',
  INVOICE_PREVIEW_COL_AMOUNT: 'pageLayoutSx.invoicePreviewColAmount',
  INVOICE_PREVIEW_TABLE_BODY: 'pageLayoutSx.invoicePreviewTableBody',
  INVOICE_PREVIEW_TABLE_ROW: 'pageLayoutSx.invoicePreviewTableRow',
  INVOICE_PREVIEW_TOTAL: 'pageLayoutSx.invoicePreviewTotal',
  INVOICE_PREVIEW_TOTAL_LABEL: 'pageLayoutSx.invoicePreviewTotalLabel',
  INVOICE_PREVIEW_TOTAL_VALUE: 'pageLayoutSx.invoicePreviewTotalValue',
  INVOICE_PREVIEW_TVA: 'pageLayoutSx.invoicePreviewTva',
  INVOICE_PREVIEW_SIGNATURE: 'pageLayoutSx.invoicePreviewSignature',
  INVOICE_PREVIEW_FOOTER: 'pageLayoutSx.invoicePreviewFooter',
  INVOICE_PREVIEW_FOOTER_ITEM: 'pageLayoutSx.invoicePreviewFooterItem',
  SESSION_TOTAL: 'pageLayoutSx.sessionTotal',
};

const maps = { billing: billingMap, quotes: quotesMap };

const [, , filePath, mapName] = process.argv;
const classToSx = maps[mapName];
if (!filePath || !classToSx) {
  console.error('Usage: node scripts/layout-div-to-box.mjs <path-to-tsx> billing|quotes');
  process.exit(1);
}

let s = fs.readFileSync(filePath, 'utf8');

s = s.replace(/<div className=\{([A-Z_]+)\}>/g, (full, id) => {
  const sx = classToSx[id];
  return sx ? `<Box sx={${sx}}>` : full;
});

if (mapName === 'billing') {
  s = s.replace(
    /<form className=\{FORM_CARD\}>/g,
    '<Box component="form" sx={layoutSx.formCard}>'
  );
  s = s.replace(/\n\s*<\/form>/g, match => match.replace('</form>', '</Box>'));
}

if (mapName === 'quotes') {
  s = s.replace(
    /<form className=\{FORM_CARD\}>/g,
    '<Box component="form" sx={layoutSx.formCard}>'
  );
  s = s.replace(/\n\s*<\/form>/g, match => match.replace('</form>', '</Box>'));
}

const h2Map = {
  billing: {
    VIEW_HEADER_TITLE: 'layoutSx.viewHeaderTitle',
    INVOICE_PREVIEW_NUMBER: 'pageLayoutSx.invoicePreviewNumber',
  },
  quotes: {
    VIEW_HEADER_TITLE: 'layoutSx.viewHeaderTitle',
    INVOICE_PREVIEW_NUMBER: 'pageLayoutSx.invoicePreviewNumber',
  },
}[mapName];

s = s.replace(/<h2 className=\{([A-Z_]+)\}>/g, (full, id) => {
  const sx = h2Map[id];
  return sx ? `<Typography component="h2" sx={${sx}}>` : full;
});
s = s.replace(/<\/h2>/g, '</Typography>');

const lines = s.split('\n');
const stack = [];
const out = [];
for (const line of lines) {
  const t = line.trimStart();
  if (/^<Box\s/.test(t)) {
    if (/\/>/.test(line)) {
      out.push(line);
      continue;
    }
    if (/<\/div>/.test(line)) {
      out.push(line.replace(/<\/div>/g, '</Box>'));
      continue;
    }
    stack.push('b');
    out.push(line);
    continue;
  }
  if (/^<Typography\s/.test(t)) {
    if (/<\/Typography>/.test(line)) {
      out.push(line);
      continue;
    }
    stack.push('t');
    out.push(line);
    continue;
  }
  if (/^<div\b/.test(t)) {
    if (/<\/div>/.test(line)) {
      out.push(line);
      continue;
    }
    stack.push('d');
    out.push(line);
    continue;
  }
  if (t.startsWith('</div>')) {
    const k = stack.pop();
    out.push(k === 'b' ? line.replace('</div>', '</Box>') : line);
    continue;
  }
  if (t.startsWith('</Box>')) {
    stack.pop();
    out.push(line);
    continue;
  }
  if (t.startsWith('</Typography>')) {
    stack.pop();
    out.push(line);
    continue;
  }
  out.push(line);
}

if (stack.length !== 0) {
  console.error('Unbalanced stack depth', stack.length, stack);
  fs.writeFileSync(filePath + '.debug', out.join('\n'));
  process.exit(1);
}

fs.writeFileSync(filePath, out.join('\n'));
console.log('OK', filePath);
