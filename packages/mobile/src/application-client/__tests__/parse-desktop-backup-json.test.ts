import { parseDesktopBackupJson } from '../parse-desktop-backup-json';

describe('parseDesktopBackupJson', () => {
  it('parses a minimal valid desktop snapshot', () => {
    const json = JSON.stringify({
      patients: [{ id: 1, firstName: 'Ada', lastName: 'Lovelace' }],
      billingSessions: [],
      invoices: [],
      quotes: [],
    });
    const snapshot = parseDesktopBackupJson(json);
    expect(snapshot.patients).toHaveLength(1);
    expect(snapshot.patients[0]?.firstName).toBe('Ada');
  });

  it('rejects invalid JSON and missing patients array', () => {
    expect(() => parseDesktopBackupJson('not-json')).toThrow(/JSON valide/i);
    expect(() => parseDesktopBackupJson(JSON.stringify({ billingSessions: [] }))).toThrow(/patients/i);
  });
});