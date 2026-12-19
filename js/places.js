// Búsqueda de lugares con OpenStreetMap (Nominatim). Sin claves de API.
export async function searchPlaces(q) {
  const p = new URLSearchParams({ q, format: 'jsonv2', limit: '6', 'accept-language': 'es', addressdetails: '0' });
  const r = await fetch('https://nominatim.openstreetmap.org/search?' + p);
  if (!r.ok) throw new Error(r.status);
  const j = await r.json();
  return j.map(x => ({
    name: x.name || x.display_name.split(',')[0],
    address: x.display_name,
    lat: +x.lat, lng: +x.lon
  }));
}

export const directionsUrl = p =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const viewUrl = p =>
  `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
