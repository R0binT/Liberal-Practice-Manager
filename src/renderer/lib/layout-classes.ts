/**
 * Shared Tailwind class strings for renderer layout (views, modals, forms, auth).
 * Prefer these over duplicate globals in index.css.
 */
import { cn } from '@/lib/utils';

export const VIEW_SHELL =
  'flex h-full min-h-0 w-full min-w-0 flex-col overflow-x-hidden overflow-y-auto';

export const VIEW_HEADER =
  'mb-[var(--spacing-xl)] flex shrink-0 flex-wrap items-center justify-between gap-[var(--spacing-md)] max-md:flex-col max-md:items-stretch max-md:gap-[var(--spacing-md)]';

export const VIEW_HEADER_TITLE =
  'text-[var(--font-size-3xl)] font-semibold text-foreground max-md:text-[var(--font-size-2xl)]';

export const LIST_CONTAINER =
  'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden overflow-y-auto rounded-[var(--radius-xl)] bg-card shadow-[var(--shadow-md)]';

export const LIST_CONTAINER_PAGE_BG = 'bg-[var(--color-bg-secondary)] shadow-none';

export const MODAL_CONTENT = cn(
  'flex max-h-[95vh] w-full max-w-[var(--modal-max-width)] flex-col overflow-hidden',
  'rounded-[var(--modal-border-radius)] bg-card shadow-[var(--modal-shadow)]',
  'animate-modal-slide-in motion-reduce:animate-none'
);

export const MODAL_CONTENT_INVOICE_DETAIL = 'max-w-[900px]';

export const MODAL_CONTENT_EMAIL = 'max-w-[600px] w-[90%]';

export const MODAL_BACKDROP = cn(
  'fixed inset-0 z-[var(--z-modal-backdrop)] flex items-center justify-center',
  'bg-[var(--modal-backdrop-bg)] p-[var(--spacing-xl)] backdrop-blur-[var(--modal-backdrop-blur)]'
);

export const INVOICE_DETAIL_CONTENT = 'flex flex-1 flex-col overflow-y-auto p-[var(--spacing-lg)]';

export const INVOICE_DETAIL_SECTION = 'mb-[var(--spacing-xl)]';

export const INVOICE_DETAIL_SECTION_TITLE =
  'mb-4 border-b-2 border-[#e0e0e0] pb-2 text-[1.1rem] font-semibold text-foreground';

export const INVOICE_DETAIL_INFO = 'mb-4 [&_p]:my-2 [&_strong]:text-foreground';

export const INVOICE_DETAIL_SESSIONS = 'mt-4';

export const INVOICE_DETAIL_TABLE = 'mt-4 w-full border-collapse';

export const INVOICE_DETAIL_THEAD = 'bg-[#2c3e50] text-white';

export const INVOICE_DETAIL_TH = 'px-3 py-3 text-left text-[0.9rem] font-semibold';

export const INVOICE_DETAIL_TD = 'border-b border-border px-3 py-3';

export const INVOICE_DETAIL_TBODY_ROW =
  'hover:bg-[var(--color-gray-50)] [&.clickable]:cursor-pointer';

export const INVOICE_DETAIL_TFOOT = 'bg-[var(--color-bg-secondary)] font-semibold';

export const INVOICE_DETAIL_TFOOT_TD = 'border-t-2 border-[#2c3e50] px-3 py-4 pt-4';

export const INVOICE_DETAIL_ACTIONS = 'mt-8 flex flex-wrap gap-3 border-t-2 border-[#f0f0f0] pt-6';

export const EMAIL_COMPOSE_BODY = 'flex flex-col gap-4 p-6';

export const EMAIL_NOT_CONFIGURED = 'px-4 py-6 text-center';

export const EMAIL_NOT_CONFIGURED_HINT = 'text-[0.9rem] text-muted';

export const EMAIL_COMPOSE_ACTIONS = 'mt-2 flex gap-3';

export const EMAIL_ATTACHMENT_INFO = cn(
  'flex items-center gap-2 rounded-[var(--radius-md)] border border-border',
  'bg-[var(--color-bg-secondary)] px-3 py-2 text-[0.9rem]'
);

export const EMAIL_ATTACHMENT_ICON = 'text-[1.1rem]';

export const EMAIL_ATTACHMENT_NAME = 'break-all text-foreground';

export const MODAL_HEADER = cn(
  'flex items-center justify-between gap-[var(--spacing-md)]',
  'border-b-2 border-border bg-gradient-to-b from-card to-[var(--color-bg-tertiary)]',
  'px-[var(--spacing-xl)] py-[var(--spacing-lg)]',
  '[&_h2]:m-0 [&_h2]:text-[var(--font-size-2xl)] [&_h2]:font-semibold [&_h2]:text-foreground'
);

export const MODAL_BODY = 'flex-1 overflow-y-auto p-[var(--modal-padding)]';

/** Form layout inside {@link MODAL_BODY} (replaces legacy `.form` in index.css). */
export const MODAL_INLINE_FORM = 'flex w-full min-w-0 flex-col gap-4';

export const MODAL_FOOTER = cn(
  'flex justify-end gap-[var(--spacing-sm)] border-t-2 border-border bg-[var(--color-bg-tertiary)]',
  'px-[var(--spacing-xl)] py-[var(--spacing-lg)] [&_button]:min-w-[120px]'
);

export const MODAL_CLOSE_BUTTON = cn(
  'h-9 w-9 shrink-0 rounded-md border-0 bg-transparent p-0 text-[1.75rem] font-light leading-none text-muted',
  'transition-colors hover:bg-[var(--color-gray-200)] hover:text-foreground'
);

export const FORM_GROUP = cn(
  'mb-[var(--spacing-lg)]',
  '[&>label]:mb-[var(--spacing-sm)] [&>label]:block [&>label]:font-medium [&>label]:text-[var(--font-size-base)] [&>label]:text-foreground'
);

export const FORM_CONTROL = cn(
  'w-full rounded-[var(--input-border-radius)] border-[length:var(--input-border-width)] border-border bg-card',
  'px-[var(--input-padding-x)] py-[var(--input-padding-y)] font-sans text-[var(--input-font-size)] text-foreground',
  'transition-[border-color,box-shadow] duration-200 focus:border-primary focus:shadow-[var(--input-focus-ring)] focus:outline-none'
);

export const FORM_CONTROL_INVALID = 'border-[#e74c3c]';

export const FORM_ERROR_TEXT = 'mt-1 block text-[0.875rem] text-[#e74c3c]';

export const FORM_HINT = 'mt-1 block text-[0.75rem] text-muted';

export const FORM_ROW = 'grid grid-cols-1 gap-4 md:grid-cols-2';

export const FORM_ACTIONS = 'mt-[var(--spacing-xl)] flex gap-[var(--spacing-md)]';

/** Reset/clear row in appointments filter sidebar (replaces nested `.filters-content .form-actions`) */
export const FILTERS_FORM_ACTIONS = cn(
  'mt-2 flex gap-[var(--spacing-md)] border-t border-border pt-4'
);

export const FORM_CARD = cn(
  'w-full max-w-full rounded-[var(--card-border-radius)] p-[var(--card-padding)] shadow-[var(--card-shadow)]'
);

/** Form inside modal body: no card chrome, scrolls with dialog */
export const FORM_IN_MODAL = cn(
  'flex flex-1 flex-col overflow-y-auto bg-transparent p-[var(--spacing-xl)] shadow-none'
);

export const AUTH_MAIN = 'flex min-h-0 flex-1 flex-col items-stretch justify-stretch p-0';

export const AUTH_SHELL = cn(
  'flex min-h-full flex-1 items-center justify-center p-[var(--spacing-xl)]',
  'bg-[radial-gradient(ellipse_70%_40%_at_50%_0%,rgba(52,152,219,0.1),transparent),var(--color-bg-secondary)]',
  'dark:bg-[radial-gradient(ellipse_70%_40%_at_50%_0%,rgba(0,163,196,0.16),transparent),var(--color-bg-secondary)]'
);

export const AUTH_CARD = cn(
  'w-full max-w-[min(32rem,100%)] rounded-[var(--radius-2xl)] border border-border bg-card p-[var(--spacing-2xl)] shadow-[var(--shadow-xl)]'
);

export const AUTH_CARD_BRAND = 'mb-[var(--spacing-lg)] flex items-center gap-[var(--spacing-md)]';

export const AUTH_CARD_MARK = cn(
  'h-11 w-11 shrink-0 rounded-[var(--radius-lg)] bg-gradient-to-br from-[var(--color-primary-light)] to-[var(--color-primary)] shadow-[var(--shadow-md)]'
);

export const AUTH_CARD_PRODUCT_NAME =
  'm-0 text-[var(--font-size-md)] font-semibold leading-[var(--line-height-tight)] text-foreground';

export const AUTH_CARD_PRODUCT_TAGLINE =
  'm-0 mt-0.5 text-[var(--font-size-xs)] leading-[var(--line-height-normal)] text-muted';

export const AUTH_CARD_TITLE =
  'mb-[var(--spacing-sm)] text-[var(--font-size-2xl)] font-semibold leading-[var(--line-height-tight)] text-foreground';

export const AUTH_CARD_DESCRIPTION =
  'mb-[var(--spacing-xl)] text-[var(--font-size-sm)] leading-[var(--line-height-relaxed)] text-muted';

export const AUTH_CARD_ACTIONS = 'flex flex-col gap-[var(--spacing-md)] [&_button]:w-full';

export const AUTH_LOADING_ROW =
  'flex items-center gap-[var(--spacing-md)] text-[var(--font-size-md)] text-muted';

export const VIEW_LOADING_SPINNER = cn(
  'h-10 w-10 shrink-0 rounded-full border-[3px] border-border border-t-[var(--color-primary)]',
  'animate-spin motion-reduce:animate-none motion-reduce:border-[3px] motion-reduce:border-primary motion-reduce:opacity-85'
);

export const NOTIFICATION_CONTAINER = cn(
  'pointer-events-none fixed right-5 top-5 z-[10000] flex max-w-[400px] flex-col gap-3'
);

export const NOTIFICATION_BASE = cn(
  'pointer-events-auto flex min-w-[300px] max-w-[400px] items-center gap-3 rounded-[var(--radius-xl)] p-4',
  'shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-[transform,box-shadow] duration-200',
  'animate-notification-slide-in motion-reduce:animate-none',
  'border-l-4 border-l-transparent bg-card'
);

export const NOTIFICATION_SUCCESS = cn(
  'border-l-[var(--color-success)] bg-[var(--color-success-light)]'
);

export const NOTIFICATION_ERROR = cn(
  'border-l-[var(--color-danger)] bg-[var(--color-danger-light)]'
);

export const NOTIFICATION_INFO = cn('border-l-[var(--color-info)] bg-[var(--color-info-light)]');

export const NOTIFICATION_ICON = 'shrink-0 text-xl font-bold';

export const NOTIFICATION_ICON_SUCCESS = 'text-[var(--color-success)]';

export const NOTIFICATION_ICON_ERROR = 'text-[var(--color-danger)]';

export const NOTIFICATION_ICON_INFO = 'text-primary';

export const NOTIFICATION_MESSAGE = 'flex-1 text-[0.95rem] leading-snug text-foreground';

export const NOTIFICATION_CLICKABLE =
  'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(0,0,0,0.2)]';

export const NOTIFICATION_CLOSE = cn(
  'flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-md)] border-0 bg-transparent p-0',
  'text-2xl leading-none text-muted transition-colors hover:bg-black/10 hover:text-foreground'
);

export const CONTEXT_MENU = cn(
  'min-w-[200px] rounded-[var(--radius-md)] border border-border bg-card py-2 shadow-[0_4px_12px_rgba(0,0,0,0.15)]'
);

export const CONTEXT_MENU_ITEM = cn(
  'w-full cursor-pointer border-0 bg-transparent px-4 py-3 text-left text-[0.9rem] text-foreground',
  'transition-colors hover:bg-[var(--color-gray-50)]'
);

export const CONTEXT_MENU_HEADER = cn(
  'mb-1 border-b border-border px-4 py-2 text-[0.8rem] font-semibold uppercase text-muted'
);

export const CONTEXT_MENU_SECTION_HEADER = CONTEXT_MENU_HEADER;

export const SETTINGS_CONTAINER = 'max-w-[800px]';

export const SETTINGS_SECTION = cn(
  'mb-[var(--spacing-xl)] rounded-[var(--radius-lg)] border border-border bg-card p-[var(--spacing-xl)]'
);

export const SETTINGS_SECTION_TITLE = cn(
  'mb-[var(--spacing-lg)] border-b-2 border-primary pb-[var(--spacing-md)] text-[1.2rem] font-semibold text-primary'
);

export const SETTINGS_ITEM = cn(
  'flex items-start justify-between gap-[var(--spacing-lg)] border-b border-border py-[var(--spacing-md)] last:border-b-0'
);

export const SETTINGS_ITEM_CONTENT = 'min-w-0 flex-1';

export const SETTINGS_LABEL = 'mb-0.5 block font-medium text-foreground';

export const SETTINGS_DESCRIPTION = 'm-0 text-[0.9rem] leading-normal text-muted';

export const SETTINGS_ITEM_CONTROL = 'min-w-[200px] shrink-0';

export const EMPTY_STATE_PANEL = cn(
  'mx-auto my-[var(--spacing-xl)] flex w-full max-w-[28rem] shrink-0 flex-col items-center self-center',
  'rounded-[var(--radius-2xl)] border border-border bg-card p-[var(--spacing-3xl)] px-[var(--spacing-xl)] text-center text-muted shadow-[var(--shadow-sm)]',
  '[&>button]:mt-[var(--spacing-md)]'
);

/** Overrides when used with {@link EMPTY_STATE_PANEL} for compact inline variant */
export const EMPTY_STATE_PANEL_INLINE = cn(
  'my-[var(--spacing-md)] mx-0 max-w-none rounded-[var(--radius-lg)] px-[var(--spacing-md)] py-[var(--spacing-lg)] text-left shadow-none'
);

export const EMPTY_STATE_TITLE =
  'mb-[var(--spacing-sm)] text-[var(--font-size-lg)] font-semibold leading-[var(--line-height-tight)] text-foreground';

export const EMPTY_STATE_DESCRIPTION =
  'm-0 text-[var(--font-size-md)] leading-[var(--line-height-relaxed)]';

export const RICH_TEXT_TOOLBAR = cn('mb-1 flex items-center gap-2 border-b border-border py-1');

export const RICH_TEXT_CONTENT = cn(
  'min-h-[4.5rem] w-full overflow-y-auto rounded-[var(--input-border-radius)] border-[length:var(--input-border-width)] border-border',
  'px-[var(--input-padding-x)] py-[var(--input-padding-y)] font-sans text-[var(--input-font-size)] text-foreground outline-none',
  'focus:border-primary focus:shadow-[var(--input-focus-ring)]'
);

export const PATIENT_ITEM = cn(
  'flex w-full shrink-0 cursor-pointer flex-wrap items-center justify-between gap-[var(--spacing-md)]',
  'border-b border-border p-[var(--spacing-lg)] transition-colors duration-200 hover:bg-[var(--color-gray-50)]',
  'last:border-b-0 max-md:flex-col max-md:items-start'
);

export const PATIENT_INFO_H3 =
  'mb-[var(--spacing-sm)] text-[var(--font-size-xl)] font-semibold text-foreground';

export const PATIENT_INFO_P =
  'text-[var(--font-size-base)] leading-[var(--line-height-normal)] text-muted';

export const PATIENT_ACTIONS = 'flex gap-2 max-md:w-full max-md:justify-start';

export const PAYMENT_STATUS_BADGE = 'inline-block rounded-xl px-3 py-1 text-[0.8rem] font-semibold';

export const PAYMENT_STATUS_BADGE_PAID =
  'bg-[var(--color-success-light)] text-[var(--color-success-dark)]';

export const PAYMENT_STATUS_BADGE_UNPAID =
  'bg-[var(--color-danger-light)] text-[var(--color-danger-dark)]';

export const PAYMENT_METHOD_BADGE =
  'inline-block rounded-xl bg-[#e7f3ff] px-3 py-1 text-[0.8rem] font-medium text-[#004085]';

export * from './page-layout-classes';
