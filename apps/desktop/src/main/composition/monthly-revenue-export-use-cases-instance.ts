import { MonthlyRevenueExportUseCases } from '@practice-manager/application';

import { persistence } from '../persistence';

export const monthlyRevenueExportUseCases = new MonthlyRevenueExportUseCases(persistence);
