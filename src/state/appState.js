import { storage } from '../utils/storage.js';

const DEFAULT_STATE = {
  theme: 'light',
};

const stored = storage.get('app-state', {});
const initialState = {
  ...DEFAULT_STATE,
  ...(typeof stored.theme === 'string' ? { theme: stored.theme } : {}),
};

let state = initialState;

const listeners = new Set();

export function getState() {
  return { ...state };
}

export function setState(partialState) {
  state = { ...state, ...partialState };
  storage.set('app-state', state);
  listeners.forEach((listener) => listener(getState()));
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
