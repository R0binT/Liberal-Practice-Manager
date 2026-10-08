import type { EmailTemplates } from '../../../shared/types/email';
import { getResolvedEmailTemplate, replaceTemplateVars, splitFullName } from '../emailTemplates';

jest.mock(
  '@/application-client/email-client',
  () => ({
    getEmailTemplates: jest.fn(),
  }),
  { virtual: true }
);

const { getEmailTemplates } = jest.requireMock('@/application-client/email-client') as {
  getEmailTemplates: jest.MockedFunction<() => Promise<EmailTemplates>>;
};

const vars = {
  name: 'Ada Lovelace',
  firstName: 'Ada',
  lastName: 'Lovelace',
  identifier: 'INV-1',
  amount: '10',
};

describe('replaceTemplateVars', () => {
  it('replaces known placeholders and blanks missing values', () => {
    expect(
      replaceTemplateVars('{{name}} {{firstName}} {{lastName}} {{identifier}} {{amount}}', vars)
    ).toBe('Ada Lovelace Ada Lovelace INV-1 10');
    expect(
      replaceTemplateVars('{{name}} {{firstName}} {{lastName}} {{identifier}} {{amount}}', {})
    ).toBe('    ');
  });
});

describe('splitFullName', () => {
  it('splits a trimmed full name into first and last', () => {
    expect(splitFullName('   ')).toEqual({ firstName: '', lastName: '' });
    expect(splitFullName('Ada')).toEqual({ firstName: 'Ada', lastName: '' });
    expect(splitFullName('  Ada Lovelace Byron  ')).toEqual({
      firstName: 'Ada',
      lastName: 'Lovelace Byron',
    });
  });
});

describe('getResolvedEmailTemplate', () => {
  it('returns null when no usable template is saved', async () => {
    getEmailTemplates.mockResolvedValue({});
    await expect(getResolvedEmailTemplate('invoice', vars)).resolves.toBeNull();
    getEmailTemplates.mockResolvedValue({
      invoice: { subject: '   ', body: '  ' },
      quote: { subject: '', body: '' },
    });
    await expect(getResolvedEmailTemplate('invoice', vars)).resolves.toBeNull();
    await expect(getResolvedEmailTemplate('quote', vars)).resolves.toBeNull();
  });

  it('resolves invoice and quote templates, including an empty subject', async () => {
    getEmailTemplates.mockResolvedValue({
      invoice: { subject: 'Hello {{name}}', body: 'Amount {{amount}}' },
      quote: { subject: '   ', body: 'Quote {{identifier}}' },
    });
    await expect(getResolvedEmailTemplate('invoice', vars)).resolves.toEqual({
      subject: 'Hello Ada Lovelace',
      body: 'Amount 10',
    });
    await expect(getResolvedEmailTemplate('quote', vars)).resolves.toEqual({
      subject: undefined,
      body: 'Quote INV-1',
    });
  });

  it('drops a subject that resolves to blank', async () => {
    getEmailTemplates.mockResolvedValue({
      invoice: { subject: '{{name}}', body: 'Body {{firstName}}' },
    });
    await expect(getResolvedEmailTemplate('invoice', { ...vars, name: '' })).resolves.toEqual({
      subject: undefined,
      body: 'Body Ada',
    });
    await expect(getResolvedEmailTemplate('invoice', { ...vars, name: '   ' })).resolves.toEqual({
      subject: undefined,
      body: 'Body Ada',
    });
  });
});
