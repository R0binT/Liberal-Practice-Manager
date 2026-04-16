import type { Practitioner, UpdatePractitionerInput } from '@practice-manager/shared';

import { getPractitionerUseCases } from '@/composition/root';

export const getPractitioner = async (): Promise<Practitioner | undefined> => {
  const useCases = await getPractitionerUseCases();
  return useCases.getPractitioner();
};

export const updatePractitioner = async (
  input: UpdatePractitionerInput
): Promise<Practitioner> => {
  const useCases = await getPractitionerUseCases();
  return useCases.updatePractitioner(input);
};
