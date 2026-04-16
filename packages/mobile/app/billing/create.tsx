import type { ReactElement } from 'react';

import { BillingSessionEditor } from './session-editor';

export default function CreateBillingSessionScreen(): ReactElement {
  return <BillingSessionEditor mode="create" />;
}
