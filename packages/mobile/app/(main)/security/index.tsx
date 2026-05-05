import { useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import InfoScrollScreen from '@/components/info-scroll-screen';

export default function SecurityScreen(): ReactElement {
  const { t } = useTranslation();
  const paragraphs = useMemo(
    () => [t('mobile.screens.security.paragraph1'), t('mobile.screens.security.paragraph2')],
    [t]
  );
  const bullets = useMemo(
    () => [
      t('mobile.screens.security.bullet1'),
      t('mobile.screens.security.bullet2'),
      t('mobile.screens.security.bullet3'),
    ],
    [t]
  );
  return (
    <InfoScrollScreen title={t('navigation.security')} paragraphs={paragraphs} bullets={bullets} />
  );
}
