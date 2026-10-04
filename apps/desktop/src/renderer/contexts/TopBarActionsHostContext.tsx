import { useSyncExternalStore } from 'react';

let topBarActionsHost: HTMLElement | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getTopBarActionsHost = (): HTMLElement | null => topBarActionsHost;

/** Called from the app bar slot. Skips parent state so the page does not re-render in a loop. */
export const setTopBarActionsHost = (node: HTMLElement | null): void => {
  if (topBarActionsHost === node) {
    return;
  }
  topBarActionsHost = node;
  listeners.forEach(listener => listener());
};

export const useTopBarActionsHost = (): HTMLElement | null =>
  useSyncExternalStore(subscribe, getTopBarActionsHost, getTopBarActionsHost);
