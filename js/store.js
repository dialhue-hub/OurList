// Estado y persistencia. Hoy vive en localStorage (offline).
// La sincronización con Google Drive se enganchará a `subscribe` + `mergeRemote`.
import { DEFAULT_LISTS } from './templates.js';

// Entorno: la versión de pruebas (repo OurList-test o localhost) usa claves propias,
// porque todas las páginas de *.github.io comparten el mismo almacenamiento del navegador.
export const IS_TEST = /test/i.test(location.pathname) || ['localhost', '127.0.0.1'].includes(location.hostname);
const KEY = IS_TEST ? 'ourlist.test.v1' : 'cuaderno.v1';
const ME_KEY = IS_TEST ? 'ourlist.test.me' : 'cuaderno.me';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => new Date().toISOString();

const fresh = () => ({
  v: 1, profiles: null, lists: structuredClone(DEFAULT_LISTS),
  items: {}, notes: {}, updated: now()
});

export let state = (() => {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v) return s; } catch {}
  return fresh();
})();

const subs = new Set();
export const subscribe = f => (subs.add(f), () => subs.delete(f));
const emit = () => subs.forEach(f => f());

function commit() {
  state.updated = now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('No se pudo guardar', e); }
  emit();
}

// ---- Quién soy en este dispositivo ----
export const me = () => localStorage.getItem(ME_KEY);
export const other = () => (me() === 'a' ? 'b' : 'a');
export const setMe = slot => { localStorage.setItem(ME_KEY, slot); emit(); };

// ---- Perfiles ----
export function setProfiles(p) { state.profiles = p; commit(); }

// ---- Elementos ----
export function saveItem(fields) {
  const prev = state.items[fields.id];
  const it = { ...prev, ...fields, updated: now() };
  if (!prev) { it.created = it.updated; it.by = it.by || me(); it.reactions = it.reactions || {}; }
  state.items[it.id] = it;
  commit();
  return it;
}
export const newItem = (list, fields) => saveItem({ id: uid(), list, ...fields });
export function removeItem(id) {
  const it = state.items[id];
  if (it) { it.deleted = true; it.updated = now(); commit(); }
}
export const itemsOf = list => Object.values(state.items).filter(i => i.list === list && !i.deleted);

export function react(id, emoji) {
  const it = state.items[id];
  if (!it) return;
  const cur = it.reactions?.[me()];
  it.reactions = { ...it.reactions, [me()]: cur === emoji ? null : emoji };
  it.updated = now();
  commit();
}

// ---- Post-it ----
export function setNote(slot, note) { state.notes[slot] = { ...note, updated: now() }; commit(); }

// ---- Listas ----
export function addList(l) { const list = { id: uid(), ...l }; state.lists.push(list); commit(); return list; }

// ---- Fusión (importar / Drive): gana lo más reciente por elemento ----
export function mergeRemote(remote) {
  if (!remote || !remote.v) return;
  for (const [id, it] of Object.entries(remote.items || {})) {
    const mine = state.items[id];
    if (!mine || (it.updated || '') > (mine.updated || '')) state.items[id] = it;
  }
  for (const slot of ['a', 'b']) {
    const n = remote.notes?.[slot], m = state.notes[slot];
    if (n && (!m || (n.updated || '') > (m.updated || ''))) state.notes[slot] = n;
  }
  for (const l of remote.lists || []) if (!state.lists.some(x => x.id === l.id)) state.lists.push(l);
  if (!state.profiles && remote.profiles) state.profiles = remote.profiles;
  commit();
}

// ---- Exportar ----
export function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportJSON = () => JSON.stringify(state, null, 2);

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}_${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = Array.isArray(v) ? v.join('; ') : v ?? '';
  }
  return out;
}

export function exportCSV(listId) {
  const list = state.lists.find(l => l.id === listId);
  const rows = itemsOf(listId).map(i => {
    const f = flatten({ ...i, by: state.profiles?.[i.by]?.name || i.by });
    delete f.id; delete f.list; delete f.deleted;
    return f;
  });
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.map(q).join(','), ...rows.map(r => cols.map(c => q(r[c])).join(','))].join('\r\n');
  return { name: `${list?.name || 'lista'}.csv`, csv: '﻿' + csv };
}
