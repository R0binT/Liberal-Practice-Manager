import { useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import InfoScrollScreen from '@/components/info-scroll-screen';

export default function EmailConfigScreen(): ReactElement {
  const { t } = useTranslation();
  const paragraphs = useMemo(
    () => [t('mobile.screens.emailConfig.paragraph1'), t('mobile.screens.emailConfig.paragraph2')],
    [t]
  );
  const bullets = useMemo(
    () => [t('mobile.screens.emailConfig.bullet1'), t('mobile.screens.emailConfig.bullet2')],
    [t]
  );
  return (
    <InfoScrollScreen
      title={t('mobile.screens.emailConfig.title')}
      paragraphs={paragraphs}
      bullets={bullets}
    />
  );
}
