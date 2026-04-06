/**
 * User preference: lock the session after this many minutes without input (renderer-side timer).
 * Stored in localStorage so it applies per profile/machine browser partition.
 */

export const SESSION_IDLE_LOCK_MINUTES_KEY = 'session-idle-lock-minutes';

/** Dispatched when the user changes the idle lock preference (same window). */
export const SESSION_AUTO_LOCK_PREF_CHANGED = 'session-auto-lock-pref-changed';

/** Dispatched when session-lock policy changes (e.g. migrate to app password, enable OS unlock). */
export const SESSION_LOCK_POLICY_CHANGED = 'session-lock-policy-changed';

export const SESSION_IDLE_LOCK_ALLOWED_MINUTES = [0, 5, 10, 15, 30, 60] as const;

export type SessionIdleLockMinutes = (typeof SESSION_IDLE_LOCK_ALLOWED_MINUTES)[number];

const isAllowedMinutes = (value: number): value is SessionIdleLockMinutes =>
  (SESSION_IDLE_LOCK_ALLOWED_MINUTES as readonly number[]).includes(value);

export const readSessionIdleLockMinutes = (): SessionIdleLockMinutes => {
  const raw = localStorage.getItem(SESSION_IDLE_LOCK_MINUTES_KEY);
  if (raw === null) {
    return 0;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || !isAllowedMinutes(parsed)) {
    localStorage.removeItem(SESSION_IDLE_LOCK_MINUTES_KEY);
    return 0;
  }
  return parsed;
};

export const writeSessionIdleLockMinutes = (minutes: SessionIdleLockMinutes): void => {
  localStorage.setItem(SESSION_IDLE_LOCK_MINUTES_KEY, String(minutes));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_AUTO_LOCK_PREF_CHANGED));
  }
};
