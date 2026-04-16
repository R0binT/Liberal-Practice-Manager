import type { Practitioner, UpdatePractitionerInput } from '../../shared/types/practitioner';

export const getPractitioner = async (): Promise<Practitioner | undefined> =>
  window.electronAPI.practitioner.get();

export const getPractitionerSignature = async (): Promise<string | null> =>
  window.electronAPI.practitioner.getSignature();

export const getPractitionerOriginalSignature = async (): Promise<string | null> =>
  window.electronAPI.practitioner.getOriginalSignature();

export const updatePractitioner = async (
  practitioner: UpdatePractitionerInput,
  signatureData?: string,
  originalSignatureData?: string
): Promise<Practitioner> =>
  window.electronAPI.practitioner.update(practitioner, signatureData, originalSignatureData);
