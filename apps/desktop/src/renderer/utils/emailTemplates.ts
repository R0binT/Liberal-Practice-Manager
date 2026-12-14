import { getEmailTemplates } from '../application-client/email-client';

/**
 * Utility to apply email template variables.
 * Placeholders: {{name}}, {{firstName}}, {{lastName}}, {{identifier}}, {{amount}}
 */
export function replaceTemplateVars(
  template: string,
  vars: {
    name?: string;
    firstName?: string;
    lastName?: string;
    identifier?: string;
    amount?: string;
  }
): string {
  return template
    .replace(/\{\{name\}\}/g, vars.name ?? '')
    .replace(/\{\{firstName\}\}/g, vars.firstName ?? '')
    .replace(/\{\{lastName\}\}/g, vars.lastName ?? '')
    .replace(/\{\{identifier\}\}/g, vars.identifier ?? '')
    .replace(/\{\{amount\}\}/g, vars.amount ?? '');
}

export interface EmailTemplateVars {
  name: string;
  firstName: string;
  lastName: string;
  identifier: string;
  amount: string;
}

/** Split full name into firstName and lastName (first word vs rest) */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = fullName.trim();
  if (!trimmed) return { firstName: '', lastName: '' };
  const spaceIndex = trimmed.indexOf(' ');
  if (spaceIndex === -1) return { firstName: trimmed, lastName: '' };
  return {
    firstName: trimmed.slice(0, spaceIndex),
    lastName: trimmed.slice(spaceIndex + 1).trim(),
  };
}

/**
 * Resolves subject and body for invoice or quote email.
 * Uses custom templates if saved, otherwise returns null (caller uses i18n).
 */
export async function getResolvedEmailTemplate(
  type: 'invoice' | 'quote',
  vars: EmailTemplateVars
): Promise<{ subject?: string; body: string } | null> {
  const templates = await getEmailTemplates();
  const tmpl = type === 'invoice' ? templates.invoice : templates.quote;
  if (tmpl && (tmpl.subject.trim() || tmpl.body.trim())) {
    const resolvedBody = replaceTemplateVars(tmpl.body, vars);
    const resolvedSubjectRaw = tmpl.subject.trim()
      ? replaceTemplateVars(tmpl.subject, vars)
      : undefined;
    // If the template subject resolves to an empty string (e.g. all variables
    // were empty), return `undefined` so callers can fall back to defaults.
    const resolvedSubject =
      resolvedSubjectRaw && resolvedSubjectRaw.trim() ? resolvedSubjectRaw : undefined;
    return {
      subject: resolvedSubject,
      body: resolvedBody,
    };
  }
  return null;
}
