export const parseYearCountersFromMetaValue = (raw: string | null | undefined): Record<string, number> => {
  if (raw == null || raw === '') {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, number> = {};
    for (const [year, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        out[year] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
};

export const safeJsonParse = <T>(raw: string | null | undefined, fallback: T): T => {
  if (raw == null || raw === '') {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};