// Búsqueda de lugares y fotos.
//  - Con clave de Google (config.js o localStorage 'ourlist.gkey'): Google Places API (New) → mejor cobertura y fotos.
//  - Sin clave: OpenStreetMap (Nominatim + Photon), sin fotos.
import { GOOGLE_API_KEY } from './config.js';

export const key = () => { try { return localStorage.getItem('ourlist.gkey') || GOOGLE_API_KEY || ''; } catch { return GOOGLE_API_KEY || ''; } };
export const hasGoogle = () => !!key();

const GP = 'https://places.googleapis.com/v1';
let lastWarn = '';
export const warning = () => lastWarn;

/* ---------- Enlaces / coordenadas pegadas ---------- */
export function parseMapsLink(q) {
  q = q.trim();
  const coords = q.match(/^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/);
  if (coords) return { place: { name: 'Ubicación', address: `${coords[1]}, ${coords[2]}`, lat: +coords[1], lng: +coords[2], source: 'link' } };
  if (!/^https?:\/\//i.test(q)) return null;
  let u; try { u = new URL(q); } catch { return null; }
  if (/(^|\.)(maps\.app\.goo\.gl|goo\.gl)$/.test(u.hostname))
    return { error: 'Ese es un enlace corto y el navegador no puede leerlo. Ábrelo, copia la dirección larga de la barra del navegador y pégala aquí. O busca el nombre del lugar.' };
  if (!/google\./.test(u.hostname) || !/\/maps/.test(u.pathname + u.search)) return null;
  const href = decodeURIComponent(q);
  const m = href.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || href.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || href.match(/[?&](?:q|query|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  const nameM = u.pathname.match(/\/place\/([^/]+)/);
  const name = nameM ? decodeURIComponent(nameM[1]).replace(/\+/g, ' ') : (u.searchParams.get('q') || 'Lugar de Google Maps');
  if (!m) return { error: 'No encontré coordenadas en ese enlace. Prueba buscando el nombre del lugar.' };
  return { place: { name, address: '', lat: +m[1], lng: +m[2], source: 'link' } };
}

/* ---------- Búsqueda ---------- */
async function googleSearch(q) {
  const r = await fetch(`${GP}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'X-Goog-Api-Key': key(),
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location'
    },
    body: JSON.stringify({ textQuery: q, languageCode: 'es', pageSize: 6 })
  });
  if (!r.ok) throw new Error('google ' + r.status);
  const j = await r.json();
  return (j.places || []).map(p => ({
    id: p.id, name: p.displayName?.text || q, address: p.formattedAddress || '',
    lat: p.location?.latitude ?? null, lng: p.location?.longitude ?? null, source: 'google'
  }));
}

async function nominatim(q) {
  const p = new URLSearchParams({ q, format: 'jsonv2', limit: '6', 'accept-language': 'es' });
  const r = await fetch('https://nominatim.openstreetmap.org/search?' + p);
  if (!r.ok) throw new Error(r.status);
  return (await r.json()).map(x => ({
    name: x.name || x.display_name.split(',')[0], address: x.display_name, lat: +x.lat, lng: +x.lon, source: 'osm'
  }));
}
async function photon(q) {
  const r = await fetch('https://photon.komoot.io/api/?limit=6&lang=es&q=' + encodeURIComponent(q));
  if (!r.ok) throw new Error(r.status);
  return ((await r.json()).features || []).map(f => {
    const p = f.properties, [lng, lat] = f.geometry.coordinates;
    const addr = [p.street && (p.street + (p.housenumber ? ' ' + p.housenumber : '')), p.district || p.suburb, p.city || p.county, p.state, p.country].filter(Boolean).join(', ');
    return { name: p.name || p.street || addr.split(',')[0], address: addr, lat, lng, source: 'osm' };
  });
}
async function osmSearch(q) {
  const res = await Promise.allSettled([nominatim(q), photon(q)]);
  const all = res.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
  if (!all.length && res.every(r => r.status === 'rejected')) throw new Error('offline');
  const seen = [];
  return all.filter(p => {
    if (seen.some(s => Math.abs(s.lat - p.lat) < 0.0007 && Math.abs(s.lng - p.lng) < 0.0007)) return false;
    seen.push(p); return true;
  }).slice(0, 8);
}

export async function searchPlaces(q) {
  lastWarn = '';
  if (hasGoogle()) {
    try { return await googleSearch(q); }
    catch (e) { lastWarn = 'Google Maps no respondió (' + e.message + '); usé la búsqueda básica.'; }
  }
  return osmSearch(q);
}

/* ---------- Fotos (Google Places) ---------- */
const PHOTO_TTL = 24 * 3600 * 1000;
const mem = new Map();
let queue = Promise.resolve();
const readCache = () => { try { return JSON.parse(localStorage.getItem('ourlist.photos') || '{}'); } catch { return {}; } };
const writeCache = c => { try { localStorage.setItem('ourlist.photos', JSON.stringify(c)); } catch {} };

export function placePhotos(placeId) {
  if (!placeId || !hasGoogle()) return Promise.resolve([]);
  if (mem.has(placeId)) return mem.get(placeId);
  const c = readCache()[placeId];
  if (c && Date.now() - c.t < PHOTO_TTL) { const p = Promise.resolve(c.photos); mem.set(placeId, p); return p; }
  const p = (queue = queue.then(async () => {
    try {
      const r = await fetch(`${GP}/places/${encodeURIComponent(placeId)}`, { headers: { 'X-Goog-Api-Key': key(), 'X-Goog-FieldMask': 'photos' } });
      if (!r.ok) throw new Error(r.status);
      const photos = ((await r.json()).photos || []).slice(0, 6).map(x => ({
        n: x.name, by: x.authorAttributions?.[0]?.displayName || '', uri: x.authorAttributions?.[0]?.uri || ''
      }));
      const cache = readCache(); cache[placeId] = { t: Date.now(), photos }; writeCache(cache);
      return photos;
    } catch { mem.delete(placeId); return []; }
  }));
  mem.set(placeId, p);
  return p;
}
export const photoUrl = (name, w = 600) => `${GP}/${name}/media?maxWidthPx=${w}&key=${encodeURIComponent(key())}`;

/* ---------- Enlaces a Google Maps ---------- */
const enc = encodeURIComponent;
const hasCoords = p => p && p.lat != null && p.lng != null;
export function directionsUrl(p) {
  if (p.id) return `https://www.google.com/maps/dir/?api=1&destination=${enc(p.name)}&destination_place_id=${p.id}`;
  if (hasCoords(p)) return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${enc(p.name)}`;
}
export function viewUrl(p) {
  if (p.id) return `https://www.google.com/maps/search/?api=1&query=${enc(p.name)}&query_place_id=${p.id}`;
  if (hasCoords(p)) return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${enc(p.name)}`;
}
export const searchOnMapsUrl = q => `https://www.google.com/maps/search/?api=1&query=${enc(q)}`;
export { hasCoords };
