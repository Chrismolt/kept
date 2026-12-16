/**
 * App state: one plain JSON object, kept on this device only (localStorage).
 * Every change goes through update(), which saves and notifies subscribers.
 * Swapping storage for IndexedDB or a sync backend later only touches this file.
 */
import { migrate } from '../domain/model.js';

const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo');
const KEY = DEMO ? 'kept:demo:v1' : 'kept:v1';

let state = null;
const subs = new Set();

function read() {
  try {
    const text = localStorage.getItem(KEY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function write() {
  try {
    if (state) localStorage.setItem(KEY, JSON.stringify(state));
    else localStorage.removeItem(KEY);
    return true;
  } catch (err) {
    console.warn('Kept could not save', err);
    return false;
  }
}

const emit = () => subs.forEach((fn) => fn(state));

export function initStore() {
  const saved = read();
  state = saved ? migrate(saved) : null;
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    try { state = e.newValue ? migrate(JSON.parse(e.newValue)) : null; emit(); } catch { /* ignore */ }
  });
  return state;
}

export const getState = () => state;

export function setState(next) {
  state = next ? migrate(next) : null;
  write();
  emit();
  return state;
}

/**
 * Mutate a copy of the state; the copy becomes the new state.
 * fn may instead return a whole new state object; any other return value
 * (as from `d => d.x = 1`) is ignored, so a one-line setter can't replace the state.
 */
export function update(fn) {
  const draft = structuredClone(state);
  const result = fn(draft);
  state = result && typeof result === 'object' ? migrate(result) : draft;
  write();
  emit();
  return state;
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function exportJSON() {
  return JSON.stringify({ app: 'kept', exportedAt: new Date().toISOString(), state }, null, 2);
}
