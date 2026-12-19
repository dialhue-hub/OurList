// Búsqueda de canciones, cover art y enlaces entre plataformas. Todo sin claves de API.
const hi = u => (u ? u.replace(/\d+x\d+bb/, '600x600bb') : '');

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

const mapItunes = t => ({
  title: t.trackName, artist: t.artistName, album: t.collectionName,
  cover: hi(t.artworkUrl100), links: { apple: t.trackViewUrl }
});

// Por nombre y/o artista (iTunes Search API)
export async function searchSongs(q) {
  const p = new URLSearchParams({ term: q, entity: 'song', media: 'music', limit: '8' });
  const j = await getJSON('https://itunes.apple.com/search?' + p);
  return (j.results || []).filter(t => t.trackName).map(mapItunes);
}

// Para asignar cover automáticamente si no se eligió uno
export async function findCover(title, artist) {
  try {
    const r = await searchSongs(`${title} ${artist || ''}`.trim());
    return r[0] ? { cover: r[0].cover, apple: r[0].links.apple } : null;
  } catch { return null; }
}

// Un enlace (Apple Music / Spotify / YouTube) → datos de la canción, sin claves de API.
// - Apple Music: datos completos (iTunes lookup).
// - Spotify / YouTube: oEmbed da título y portada; devuelve `pick: true` y una consulta
//   para que la persona elija la versión correcta (así se obtiene artista y portada de calidad).
export async function resolveLink(url) {
  const u = new URL(url), h = u.hostname, enc = encodeURIComponent(url);
  if (/(music|itunes)\.apple\.com$/.test(h)) {
    const id = u.searchParams.get('i');
    if (id) {
      const t = (await getJSON('https://itunes.apple.com/lookup?id=' + id)).results?.[0];
      if (t) return mapItunes(t);
    }
    throw new Error('Pega el enlace de una canción, no de un álbum');
  }
  if (h.endsWith('spotify.com')) {
    const j = await getJSON('https://open.spotify.com/oembed?url=' + enc);
    return { title: j.title, artist: '', cover: j.thumbnail_url || '', links: { spotify: url }, pick: true, query: j.title };
  }
  if (h.endsWith('youtube.com') || h === 'youtu.be') {
    const j = await getJSON('https://www.youtube.com/oembed?format=json&url=' + enc);
    const title = j.title.replace(/\s*[([].*?[)\]]/g, '').trim();
    const artist = (j.author_name || '').replace(/ - Topic$/, '').replace(/VEVO$/i, '');
    return { title, artist, cover: j.thumbnail_url || '', links: { youtube: url }, pick: true, query: title };
  }
  throw new Error('Enlace no reconocido');
}

export function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1);
    return u.searchParams.get('v');
  } catch { return null; }
}

// Playlist temporal de YouTube con varios videos (hasta 50), sin API ni login
export function youtubePlaylistUrl(items) {
  const ids = items.map(i => youtubeId(i.links?.youtube)).filter(Boolean).slice(0, 50);
  return ids.length ? 'https://www.youtube.com/watch_videos?video_ids=' + ids.join(',') : null;
}

export function linksFor(item) {
  const q = encodeURIComponent(`${item.title} ${item.artist || ''}`.trim());
  const l = item.links || {};
  return [
    { id: 'spotify', name: 'Spotify', url: l.spotify || `https://open.spotify.com/search/${q}`, exact: !!l.spotify },
    { id: 'apple', name: 'Apple Music', url: l.apple || `https://music.apple.com/search?term=${q}`, exact: !!l.apple },
    { id: 'youtube', name: 'YouTube', url: l.youtube || `https://www.youtube.com/results?search_query=${q}`, exact: !!l.youtube }
  ];
}
