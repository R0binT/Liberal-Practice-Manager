import {
  parseYearCountersFromMetaValue,
  safeJsonParse,
} from '../mobile-persistence-helpers';

describe('mobile-persistence-helpers', () => {
  it('parseYearCountersFromMetaValue keeps finite numeric year entries', () => {
    const actual = parseYearCountersFromMetaValue('{"2024":3,"2025":1,"bad":"x","n":null}');
    expect(actual).toEqual({ '2024': 3, '2025': 1 });
  });

  it('safeJsonParse returns fallback on empty or invalid input', () => {
    expect(safeJsonParse(null, [])).toEqual([]);
    expect(safeJsonParse('{', { ok: false })).toEqual({ ok: false });
    expect(safeJsonParse('[1,2]', [])).toEqual([1, 2]);
  });
});