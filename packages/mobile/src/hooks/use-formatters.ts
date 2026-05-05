import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export type AppFormatters = Readonly<{
  locale: string;
  formatEuro: (amount: number) => string;
  formatDateTime: (iso: string) => string;
}>;

export const useFormatters = (): AppFormatters => {
  const { i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'fr-FR';
  return useMemo(
    (): AppFormatters => ({
      locale,
      formatEuro: (amount: number): string =>
        `${amount.toLocaleString(locale, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} €`,
      formatDateTime: (iso: string): string => {
        try {
          return new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(iso));
        } catch {
          return iso;
        }
      },
    }),
    [locale]
  );
};
