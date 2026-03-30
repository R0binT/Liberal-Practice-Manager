/**
 * Page-level layout classes (billing, appointments, calendar, invoice lists, practitioner forms).
 * Migrated from index.css; use with Tailwind responsive variants where possible.
 */
import { cn } from '@/lib/utils';

export const BILLING_CONTAINER = cn(
  'grid min-h-0 min-w-0 flex-1 gap-8 overflow-hidden',
  'grid-cols-1 lg:grid-cols-2'
);

export const BILLING_SELECTION_SIDEBAR = cn(
  'min-h-0 min-w-0 overflow-y-auto rounded-[var(--radius-xl)] bg-card p-[var(--spacing-xl)] shadow-[var(--shadow-md)]',
  'max-lg:max-h-none'
);

export const BILLING_GENERATE_SECTION = cn(
  'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto rounded-[var(--radius-xl)] bg-card p-[var(--spacing-xl)] shadow-[var(--shadow-md)]'
);

export const SESSIONS_PREVIEW = cn(
  'my-6 max-h-[300px] overflow-y-auto rounded-[var(--radius-md)] bg-[var(--color-gray-50)] p-4'
);

export const SESSION_ITEM = cn('flex justify-between border-b border-border py-3 last:border-b-0');

export const SESSION_TOTAL = cn(
  'mt-4 border-t-2 border-[#2c3e50] pt-4 text-[1.1rem] font-semibold'
);

export const INVOICE_ITEM = cn(
  'mb-4 rounded-[var(--radius-xl)] border border-border bg-card p-[var(--spacing-lg)]',
  'shadow-[0_2px_4px_rgba(0,0,0,0.05)] transition-shadow duration-200 hover:shadow-[0_4px_8px_rgba(0,0,0,0.1)]'
);

export const INVOICE_HEADER = 'flex items-start justify-between';

export const INVOICE_INFO = 'min-w-0 flex-1';

export const INVOICE_INFO_H3 = 'text-[1.2rem] text-foreground';

export const INVOICE_IDENTIFIER = 'font-bold text-primary';

export const INVOICE_PAID_DATE = 'mt-1 text-[0.85rem] text-[var(--color-success)]';

export const INVOICE_ITEM_PAID = 'border-l-4 border-[var(--color-success)]';

export const INVOICE_ITEM_UNPAID = 'border-l-4 border-[var(--color-danger)]';

export const INVOICE_DATE = 'mb-1 text-[0.9rem] text-muted';

export const INVOICE_PERIOD = 'text-[0.85rem] italic text-muted';

export const INVOICE_AMOUNT = 'text-right';

export const INVOICE_AMOUNT_STRONG = cn(
  'mb-1 block text-[1.5rem] font-normal text-[var(--color-success)]'
);

export const INVOICE_SESSIONS = 'text-[0.9rem] text-muted';

export const INVOICE_ACTIONS = cn('flex gap-2 border-t border-border pt-4');

export const PATIENT_DETAIL_INFO = cn(
  'mb-[var(--spacing-xl)] rounded-[var(--radius-xl)] bg-card p-[var(--spacing-xl)] shadow-[var(--shadow-md)]'
);

export const PATIENT_DETAIL_INFO_H3 = 'mb-4 text-2xl text-foreground';

export const PATIENT_APPOINTMENTS_SECTION = cn(
  'rounded-[var(--radius-xl)] bg-card p-[var(--spacing-xl)] shadow-[var(--shadow-md)]'
);

export const SECTION_HEADER = cn('mb-[var(--spacing-lg)] flex items-center justify-between');

export const SECTION_HEADER_H3 = 'm-0 text-[1.3rem] text-foreground';

export const APPOINTMENTS_LAYOUT = cn('flex min-h-0 flex-1 gap-6 overflow-hidden max-lg:flex-col');

export const APPOINTMENTS_FILTERS_SIDEBAR = cn(
  'flex max-h-full min-h-0 w-full flex-shrink-0 flex-col gap-0 overflow-y-auto rounded-[var(--radius-xl)] bg-card p-[var(--spacing-lg)] shadow-[var(--shadow-md)]',
  'lg:w-[280px] lg:flex-[0_0_280px] max-lg:max-h-none'
);

export const FILTERS_HEADER = cn('mb-[var(--spacing-lg)] border-b-2 border-[#e0e0e0] pb-4');

export const FILTERS_HEADER_H3 = 'm-0 text-[1.1rem] font-semibold text-foreground';

export const FILTERS_CONTENT = 'flex flex-col gap-4';

export const APPOINTMENTS_CONTENT = cn('flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden');

export const APPOINTMENTS_VIEW_CONTROLS = 'mb-[var(--spacing-lg)] flex w-full';

export const VIEW_MODE_SELECTOR = cn(
  'flex w-full flex-1 flex-wrap items-center justify-between gap-4 rounded-[var(--radius-xl)] bg-card p-4 px-6 shadow-[var(--shadow-md)]',
  'max-md:flex-col'
);

export const VIEW_MODE_BUTTONS = cn(
  'flex gap-2 rounded-[var(--radius-md)] border border-border p-1 [&_button]:m-0'
);

export const VIEW_MODE_LABEL = 'm-0 font-medium text-foreground';

export const APPOINTMENTS_LIST = 'flex flex-col gap-4';

export const APPOINTMENT_ITEM = cn(
  'flex items-center justify-between rounded-[var(--radius-md)] border border-border p-4 transition-colors hover:bg-[var(--color-gray-50)]'
);

export const APPOINTMENT_INFO_STRONG = cn('mb-1 block text-[1.1rem] text-foreground');

export const APPOINTMENT_DETAILS = 'text-[0.9rem] text-muted';

export const APPOINTMENT_ACTIONS = 'flex gap-2';

export const APPOINTMENT_CHECKBOX_ITEM = cn(
  'mb-3 flex cursor-pointer items-start gap-4 rounded-[var(--radius-md)] border border-border p-4 transition-all',
  'hover:border-primary hover:bg-[var(--color-gray-50)]'
);

export const APPOINTMENT_CHECKBOX_ITEM_SELECTED = 'border-primary bg-[var(--color-info-light)]';

export const APPOINTMENT_CHECKBOX_ITEM_BILLED = 'bg-[var(--color-bg-secondary)] opacity-70';

export const APPOINTMENT_CHECKBOX_CONTENT = 'min-w-0 flex-1';

export const APPOINTMENT_CHECKBOX_CHECKBOX = 'mt-1 h-[18px] w-[18px] shrink-0 cursor-pointer';

export const APPOINTMENT_PRICE = 'text-[1.1rem] font-semibold text-[var(--color-success)]';

export const BILLED_BADGE = cn(
  'inline-block rounded-xl bg-[#95a5a6] px-2 py-0.5 text-[0.75rem] font-semibold text-white'
);

export const INVOICE_BADGE = cn(
  'inline-block rounded-xl bg-[#ecf0f1] px-2 py-0.5 text-[0.75rem] text-foreground'
);

export const APPOINTMENT_INVOICE_INFO = 'mt-2 flex flex-wrap gap-2';

export const APPOINTMENT_META = cn('mt-1 flex flex-wrap gap-2 text-[0.85rem] text-muted');

export const MONTHLY_REVENUE_PATIENT_ROW = cn(
  'rounded border border-border bg-card p-3 transition-[background-color,border-color,box-shadow] duration-150'
);

export const MONTHLY_REVENUE_PATIENT_ROW_CLICKABLE = cn(
  'cursor-pointer hover:border-[var(--color-border-medium)] hover:bg-[var(--color-gray-50)]',
  'focus:outline-none focus:shadow-[0_0_0_2px_var(--color-border-medium)]'
);

export const MONTHLY_REVENUE_PATIENT_NAME = cn('text-primary group-hover:text-foreground');

export const CALENDAR_VIEW = cn(
  'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-xl)] bg-card p-[var(--spacing-lg)] shadow-[var(--shadow-md)]'
);

export const CALENDAR_HEADER = cn(
  'mb-[var(--spacing-lg)] flex items-center justify-between max-md:flex-col max-md:items-stretch max-md:gap-4'
);

export const CALENDAR_MONTH_YEAR = 'text-[1.2rem] font-semibold text-foreground';

export const CALENDAR_GRID_CONTAINER = 'min-h-0 flex-1 overflow-y-auto';

export const CALENDAR_GRID = 'grid grid-cols-7 gap-2';

export const CALENDAR_DAY_HEADER = cn('p-2 text-center text-[0.9rem] font-semibold text-muted');

export const CALENDAR_DAY = cn(
  'relative flex min-h-[var(--calendar-day-min-height)] cursor-pointer flex-col overflow-visible rounded-[var(--radius-md)] border border-border bg-card p-[var(--calendar-day-padding)] transition-all',
  'hover:border-primary hover:bg-[var(--color-gray-50)]'
);

export const CALENDAR_DAY_EMPTY = cn(
  'cursor-default bg-[var(--color-gray-50)] hover:border-border hover:bg-[var(--color-gray-50)]'
);

export const CALENDAR_DAY_TODAY = cn('border-primary bg-[var(--color-info-light)] font-semibold');

export const CALENDAR_DAY_HAS_APPOINTMENTS = 'border-[#27ae60]';

export const CALENDAR_DAY_NUMBER = 'text-[0.9rem]';

export const CALENDAR_DAY_APPOINTMENTS = cn(
  'mt-1 flex min-h-0 flex-1 flex-col gap-[var(--calendar-appointment-gap)] text-[0.7rem]'
);

export const CALENDAR_APPOINTMENT = cn(
  'box-border shrink-0 cursor-pointer overflow-hidden text-ellipsis whitespace-nowrap rounded-[var(--radius-sm)] bg-primary px-1 py-0.5 text-[var(--color-text-inverse)]',
  'hover:bg-[var(--color-primary-hover)]'
);

export const CALENDAR_APPOINTMENT_CANCELLED = 'opacity-60 line-through';

export const CALENDAR_APPOINTMENT_TIME = 'mr-2 font-semibold';

export const CALENDAR_APPOINTMENT_PATIENT = 'text-[0.75rem] opacity-90';

export const CALENDAR_APPOINTMENT_MORE = cn('bg-[#7f8c8d] py-0.5 text-center text-[0.7rem]');

export const CALENDAR_SEE_ALL_BTN = cn(
  'relative z-[100] mt-auto w-full cursor-pointer rounded border-0 bg-primary px-1.5 py-0.5 text-[0.65rem] font-semibold text-white transition-colors hover:bg-[var(--color-primary-hover)]'
);

export const CALENDAR_DAY_APPOINTMENTS_LIST = cn(
  'flex max-h-[500px] flex-col gap-3 overflow-y-auto'
);

export const CALENDAR_APPOINTMENT_ITEM = cn(
  'flex cursor-pointer gap-4 rounded-md border border-border bg-[var(--color-gray-50)] p-4 transition-all hover:border-primary hover:bg-[var(--color-info-light)]'
);

export const CALENDAR_APPOINTMENT_ITEM_CANCELLED = 'opacity-60';

export const CALENDAR_APPOINTMENT_ITEM_TIME = cn(
  'min-w-[60px] text-base font-semibold text-primary'
);

export const CALENDAR_APPOINTMENT_ITEM_DETAILS = 'min-w-0 flex-1';

export const CALENDAR_APPOINTMENT_ITEM_PATIENT = cn('mb-1 text-base font-semibold text-foreground');

export const CALENDAR_APPOINTMENT_ITEM_INFO = 'text-[0.9rem] text-muted';

export const CALENDAR_APPOINTMENT_ITEM_NOTES = 'italic text-[var(--color-text-light)]';

export const ADDRESS_AUTOCOMPLETE_CONTAINER = 'relative';

export const ADDRESS_SUGGESTIONS = cn(
  'absolute left-0 right-0 top-full z-[100] mt-1 max-h-[300px] overflow-y-auto rounded-[var(--radius-md)] border border-border bg-card shadow-[0_4px_12px_rgba(0,0,0,0.15)]'
);

export const ADDRESS_SUGGESTION_ITEM = cn(
  'flex cursor-pointer items-center gap-2 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-[var(--color-gray-50)]'
);

export const ADDRESS_SUGGESTION_ICON = 'text-[1.2rem] text-primary';

export const ADDRESS_SUGGESTION_TEXT = 'min-w-0 flex-1';

export const ADDRESS_SUGGESTION_LABEL = 'font-medium text-foreground';

export const ADDRESS_SUGGESTION_DETAILS = 'mt-1 text-[0.85rem] text-muted';

export const FORM_SECTION = cn(
  'mb-[var(--spacing-lg)] rounded-[var(--radius-xl)] border-l-4 border-primary bg-[var(--color-gray-50)] p-[var(--spacing-lg)]'
);

export const FORM_SECTION_TITLE = cn('text-[1.1rem] font-semibold text-primary');

export const FORM_SECTION_SUBTITLE = cn(
  'mb-3 border-b border-primary pb-2 text-base font-semibold text-foreground'
);

export const PRACTITIONER_FORM = 'max-w-full';

export const FORM_PAGE_BG = cn(
  'bg-[var(--color-bg-secondary)] shadow-none [&_.form-section]:bg-card'
);

export const SIGNATURE_INPUT_WRAPPER = cn(
  'relative',
  '[&_input[type=file]]:absolute [&_input[type=file]]:h-[0.1px] [&_input[type=file]]:w-[0.1px] [&_input[type=file]]:overflow-hidden [&_input[type=file]]:opacity-0 [&_input[type=file]]:z-[-1]'
);

export const SIGNATURE_UPLOAD_CONTAINER = 'flex flex-col gap-4';

export const SIGNATURE_UPLOAD_LABEL = cn(
  'inline-block cursor-pointer rounded-[var(--radius-md)] bg-primary px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--color-primary-hover)]'
);

export const SIGNATURE_PREVIEW = 'mt-4 flex flex-wrap items-start gap-4';

export const SIGNATURE_PREVIEW_IMG = cn(
  'max-h-[150px] max-w-[300px] shrink-0 rounded-[var(--radius-md)] border border-border bg-card p-2 object-contain'
);

export const INVOICE_PREVIEW = cn(
  'min-h-0 min-w-0 flex-1 overflow-auto rounded-[var(--radius-md)] border border-border bg-[var(--color-bg-tertiary)] p-[var(--spacing-lg)]'
);

export const INVOICE_PREVIEW_CONTENT = cn(
  'w-full min-w-0 rounded-[var(--radius-md)] bg-card p-[var(--spacing-xl)] shadow-[0_1px_3px_rgba(0,0,0,0.1)]'
);

export const INVOICE_PREVIEW_HEADER = 'mb-14 text-center';

export const INVOICE_PREVIEW_NUMBER = cn(
  'm-0 text-[1.5rem] font-bold text-[var(--color-invoice-accent)]'
);

export const INVOICE_PREVIEW_TWO_COLUMNS = cn(
  'mb-[var(--spacing-xl)] flex flex-wrap gap-5 max-md:flex-col'
);

export const INVOICE_PREVIEW_EMITTER = 'min-w-0 flex-1 max-md:min-w-full';

export const INVOICE_PREVIEW_RECIPIENT = 'min-w-0 flex-1 max-md:min-w-full';

export const INVOICE_PREVIEW_RECIPIENT_TOP_INFO = cn(
  'mb-3 whitespace-pre-wrap font-inherit text-[0.625rem] leading-snug text-black [&_strong]:font-bold'
);

export const INVOICE_PREVIEW_SECTION_TITLE = cn(
  'mb-[0.9375rem] text-[0.75rem] font-bold uppercase text-[var(--color-invoice-accent)]'
);

export const INVOICE_PREVIEW_EMITTER_NAME = cn(
  'mb-[0.9375rem] text-[0.6875rem] font-bold text-[var(--color-invoice-text)]'
);

export const INVOICE_PREVIEW_RECIPIENT_NAME = 'mb-[0.9375rem] text-[0.6875rem] font-bold';

export const INVOICE_PREVIEW_EMITTER_TEXT = cn(
  'mb-[0.9375rem] text-[0.625rem] leading-snug text-[var(--color-invoice-text)]'
);

export const INVOICE_PREVIEW_RECIPIENT_TEXT = 'mb-[0.9375rem] text-[0.625rem] leading-snug';

export const INVOICE_PREVIEW_EMITTER_EMAIL = cn(
  'mb-[0.9375rem] text-[0.625rem] text-[var(--color-invoice-text)]'
);

export const INVOICE_PREVIEW_DATE = 'mt-6 text-[0.625rem]';

export const INVOICE_PREVIEW_DATE_LABEL = cn(
  'text-[0.75rem] font-bold text-[var(--color-invoice-accent)]'
);

export const INVOICE_PREVIEW_DATE_VALUE = 'text-[var(--color-invoice-text)]';

export const INVOICE_PREVIEW_TABLE_CONTAINER = 'my-[1.875rem] overflow-x-auto';

export const INVOICE_PREVIEW_TABLE_HEADER = cn(
  'mb-2.5 flex px-[0.3125rem] py-2 text-[0.75rem] font-bold text-[var(--color-invoice-accent)]'
);

export const INVOICE_PREVIEW_TABLE_BODY = 'flex flex-col';

export const INVOICE_PREVIEW_TABLE_ROW = cn('mb-2 flex px-[0.3125rem] text-[0.625rem]');

export const INVOICE_PREVIEW_COL_DESC = cn(
  'min-w-0 flex-[1_1_auto] pl-[0.3125rem] max-md:flex-[1_1_auto] md:flex-[0_0_200px]'
);

export const INVOICE_PREVIEW_COL_DATE = 'flex-[0_0_100px] pl-[0.3125rem] max-md:flex-[0_0_auto]';

export const INVOICE_PREVIEW_COL_PRICE = 'flex-[0_0_100px] pl-[0.3125rem] max-md:flex-[0_0_auto]';

export const INVOICE_PREVIEW_COL_AMOUNT = 'flex-[0_0_95px] pl-[0.3125rem] max-md:flex-[0_0_auto]';

export const INVOICE_PREVIEW_TOTAL = 'my-2.5 text-right text-[0.6875rem]';

export const INVOICE_PREVIEW_TOTAL_LABEL = cn('font-bold text-[var(--color-invoice-accent)]');

export const INVOICE_PREVIEW_TOTAL_VALUE = cn('font-bold text-[var(--color-invoice-text)]');

export const INVOICE_PREVIEW_TVA = cn(
  'my-5 text-right text-[0.5625rem] text-[var(--color-invoice-text)]'
);

export const INVOICE_PREVIEW_PAYMENT_CONDITIONS = 'my-[1.875rem]';

export const INVOICE_PREVIEW_PAYMENT_CONDITIONS_TITLE = cn(
  'mb-[0.9375rem] text-[0.75rem] font-bold uppercase text-[var(--color-invoice-accent)]'
);

export const INVOICE_PREVIEW_PAYMENT_CONDITIONS_TEXT = cn(
  'text-[0.625rem] text-[var(--color-invoice-text)] [&>div]:mb-2 [&>div:last-child]:mb-0'
);

export const INVOICE_PREVIEW_SIGNATURE = 'mt-8 clear-both text-right';

export const INVOICE_PREVIEW_FOOTER = 'mt-12 text-center text-[0.625rem]';

export const INVOICE_PREVIEW_FOOTER_ITEM = 'mb-2 [&_strong]:font-bold';

export const GDPR_CONTAINER = 'max-w-[900px]';

export const GDPR_TABS =
  'mb-6 flex gap-0 overflow-x-auto border-b-2 border-border [-webkit-overflow-scrolling:touch]';

export const GDPR_TAB = cn(
  '-mb-0.5 cursor-pointer whitespace-nowrap border-b-2 border-transparent bg-transparent px-5 py-2.5 text-[0.85rem] text-muted transition-colors',
  'hover:text-foreground'
);

export const GDPR_TAB_ACTIVE = 'border-primary font-medium text-primary';

export const GDPR_SECTION = 'mb-8';

export const GDPR_SECTION_H3 = 'mb-3 text-base font-semibold text-foreground';

export const GDPR_SECTION_P = 'mb-2 text-[0.9rem] leading-relaxed text-muted';

export const GDPR_FORM_GROUP = cn(
  'mb-4',
  '[&>label]:mb-1.5 [&>label]:block [&>label]:text-[0.85rem] [&>label]:font-medium [&>label]:text-foreground'
);

export const GDPR_AUDIT_TABLE = 'w-full border-collapse text-[0.85rem]';

export const GDPR_AUDIT_TH = cn(
  'sticky top-0 bg-[var(--color-bg-secondary)] px-3 py-2 text-left font-semibold'
);

export const GDPR_AUDIT_TD = 'border-b border-border px-3 py-2';

export const GDPR_AUDIT_TR = 'hover:bg-primary/5';

export const GDPR_RETENTION_SETTINGS = 'grid max-w-[500px] gap-4';

export const GDPR_RETENTION_ROW = 'flex items-center justify-between gap-4';

export const GDPR_RETENTION_ROW_LABEL = 'flex-1 text-[0.9rem]';

export const GDPR_RETENTION_NUMBER_INPUT = cn(
  'w-[100px] rounded-md border border-border bg-card px-2 py-1.5 text-right text-[0.9rem] text-foreground',
  'focus:border-primary focus:outline-none'
);

export const GDPR_PRIVACY_POLICY = cn(
  'max-h-[500px] overflow-y-auto rounded-lg border border-border bg-[var(--color-bg-secondary)] p-4'
);

export const GDPR_PRIVACY_POLICY_H4 = 'mb-2 mt-4 text-[0.95rem] font-semibold first:mt-0';

export const GDPR_PRIVACY_POLICY_P = 'text-[0.85rem] leading-relaxed text-muted';

export const GDPR_PRIVACY_POLICY_UL = 'my-2 pl-6';

export const GDPR_INFO_CARD = cn(
  'mb-4 rounded-lg border-l-[3px] border-primary bg-primary/5 px-4 py-3 text-[0.85rem] leading-relaxed'
);

export const GDPR_ACTIONS = 'mt-4 flex flex-wrap gap-3';

export const EMAIL_CONFIG_TEMPLATES_LAYOUT = cn(
  'flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-8'
);

export const EMAIL_CONFIG_TEMPLATES_SECTION = 'min-w-0 flex-1';

export const EMAIL_CONFIG_VARIABLES_SECTION = cn(
  'w-full shrink-0 rounded-[var(--radius-md)] border border-border bg-[var(--color-bg-secondary)] p-5 lg:order-none lg:w-[280px]'
);
