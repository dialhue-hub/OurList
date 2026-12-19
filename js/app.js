import * as S from './store.js';
import { TEMPLATES, COLORS, NOTE_COLORS, LIST_ICONS } from './templates.js';
import * as Music from './music.js';
import * as Geo from './places.js';

/* ============ utilidades ============ */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? esc(u) : '#');
const listById = id => S.state.lists.find(l => l.id === id);
const T = l => TEMPLATES[l?.template] || TEMPLATES.generic;
const prof = slot => S.state.profiles?.[slot] || { name: '?', color: '#999' };
const SC = ['#D4A03C', '#4F7CAC', '#5E9C76'];
const parseTags = s => [...new Set(String(s || '').split(',').map(x => x.trim()).filter(Boolean))];
const dot = slot => `<span class="dot" style="background:${prof(slot).color}"></span>`;

function fmtDate(d) {
  if (!d) return '';
  return new Date(d + 'T12:00').toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });
}
function ago(iso) {
  const m = (Date.now() - new Date(iso)) / 60000;
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${Math.floor(m)} min`;
  if (m < 1440) return `hace ${Math.floor(m / 60)} h`;
  if (m < 43200) return `hace ${Math.floor(m / 1440)} d`;
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400);
}
const swatches = (name, sel) => `<div class="swatches">${COLORS.map(c =>
  `<label><input type="radio" name="${name}" value="${c}" ${c === sel ? 'checked' : ''}><span style="--c:${c}"></span></label>`).join('')}</div>`;

const ICON = {
  home: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
  gear: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
};

/* ============ estado de interfaz ============ */
const ui = { tab: 'home', mode: {}, status: {}, tag: {}, sTag: '', pick: null, sList: null };
let map = null, after = null, sheet = null, draft = {};
const root = $('#app');

/* ============ render principal ============ */
function render() {
  if (map) { map.remove(); map = null; }
  after = null;
  if (!S.state.profiles) { root.innerHTML = setupView(); return; }
  if (!S.me()) { root.innerHTML = pickMeView(); return; }

  const lists = S.state.lists;
  if (ui.tab !== 'home' && ui.tab !== 'settings' && !listById(ui.tab)) ui.tab = 'home';
  let body = '', fab = '';
  if (ui.tab === 'home') body = homeView();
  else if (ui.tab === 'settings') body = settingsView();
  else { const l = listById(ui.tab); body = listView(l); fab = `<button class="fab" data-act="add" data-list="${l.id}" aria-label="${esc(T(l).addLabel)}">+</button>`; }

  const tabs = [
    { id: 'home', ico: ICON.home, lbl: 'Inicio', raw: true },
    ...lists.map(l => ({ id: l.id, ico: l.icon, lbl: l.name })),
    { id: 'settings', ico: ICON.gear, lbl: 'Ajustes', raw: true }
  ];
  root.innerHTML = body + fab + `<nav class="tabs">${tabs.map(t =>
    `<button data-act="tab" data-tab="${t.id}" aria-current="${t.id === ui.tab}"><span class="ico" ${t.raw ? 'style="filter:none"' : ''}>${t.ico}</span><span class="lbl">${esc(t.lbl)}</span></button>`).join('')}</nav>`;
  if (after) after();
}

/* ============ bienvenida ============ */
function setupView() {
  return `<form class="welcome" data-form="setup">
    <div><h1>Un cuaderno<br>para dos.</h1><p>Planes por hacer, lugares por visitar y música para compartir.</p></div>
    <div class="card stack">
      <div class="field"><label>Tu nombre</label><input name="na" required maxlength="24" autocomplete="given-name"></div>
      ${swatches('ca', COLORS[0])}
    </div>
    <div class="card stack">
      <div class="field"><label>Su nombre</label><input name="nb" required maxlength="24"></div>
      ${swatches('cb', COLORS[1])}
    </div>
    <button class="btn primary block">Empezar</button>
  </form>`;
}
function pickMeView() {
  const p = S.state.profiles;
  return `<div class="welcome"><div><h1>¿Quién eres?</h1><p>Se guarda solo en este teléfono.</p></div>
    <div>${['a', 'b'].map(s => `<button class="bigpick" data-act="iam" data-slot="${s}">${dot(s)} Soy ${esc(p[s].name)}</button>`).join('')}</div></div>`;
}

/* ============ inicio ============ */
function homeView() {
  const me = S.me(), ot = S.other();
  const h = new Date().getHours();
  const hello = h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
  const nOther = S.state.notes[ot], nMe = S.state.notes[me];
  const recent = Object.values(S.state.items).filter(i => !i.deleted)
    .sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 6);
  const canSurprise = S.state.lists.some(l => T(l).surprise);

  return `<div class="head"><div><h1>${hello}, ${esc(prof(me).name)}</h1>
      <div class="sub">${new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}</div></div></div>

    <div class="postits">
      <button class="postit ${nOther?.text ? '' : 'empty'}" style="--pc:${nOther?.color || NOTE_COLORS[0]}" data-act="note-read">
        <span class="from">${dot(ot)} De ${esc(prof(ot).name)}</span>
        <span class="txt">${nOther?.text ? esc(nOther.text) : 'Aún no hay nada por aquí.'}</span>
        ${nOther?.text ? `<span class="when">${ago(nOther.updated)}</span>` : ''}
      </button>
      <button class="postit ${nMe?.text ? '' : 'empty'}" style="--pc:${nMe?.color || NOTE_COLORS[1]}" data-act="note-edit">
        <span class="from">${dot(me)} Para ${esc(prof(ot).name)}</span>
        <span class="txt">${nMe?.text ? esc(nMe.text) : 'Toca para dejarle una nota.'}</span>
        ${nMe?.text ? `<span class="when">${ago(nMe.updated)} · toca para editar</span>` : ''}
      </button>
    </div>

    ${canSurprise ? `<button class="bigpick" data-act="surprise" data-list="" style="margin-bottom:24px"><span style="font-size:30px">🎲</span> Sorpréndeme</button>` : ''}

    <div class="section-title" style="margin-top:0">Lo último</div>
    ${recent.length ? `<div class="list">${recent.map(i => itemCard(i, true)).join('')}</div>`
      : `<div class="empty"><div class="big">🌱</div>Todo empieza con una primera idea.<br>Agrégala en una de tus listas.</div>`}`;
}

/* ============ listas ============ */
function itemCard(it, showList) {
  const list = listById(it.list), t = T(list);
  const rx = Object.values(it.reactions || {}).filter(Boolean).join('');
  const byLine = `<span class="by">${dot(it.by)} ${esc(prof(it.by).name)}${showList ? ' · ' + esc(list.icon + ' ' + list.name) : ''}</span>`;
  if (t.song) {
    return `<button class="card item" data-act="open" data-id="${it.id}">
      ${it.cover ? `<img class="cover" src="${esc(it.cover)}" alt="" loading="lazy">` : `<div class="cover">🎵</div>`}
      <div class="body"><div class="t">${esc(it.title)}</div><div class="s">${esc(it.artist)}</div>
        ${it.notes ? `<div class="q">“${esc(it.notes)}”</div>` : ''}
        <div class="meta">${byLine}${rx ? `<span class="rx">${rx}</span>` : ''}${it.status === t.statuses[1] ? '<span class="pill s2">Escuchada</span>' : ''}</div></div></button>`;
  }
  const si = Math.max(0, t.statuses.indexOf(it.status));
  return `<button class="card item" data-act="open" data-id="${it.id}">
    <div class="cover">${t.place ? '📍' : esc(list.icon)}</div>
    <div class="body"><div class="t">${esc(it.title)}</div>
      ${it.place ? `<div class="s">${esc(it.place.name)}</div>` : it.notes ? `<div class="s">${esc(it.notes)}</div>` : ''}
      <div class="meta"><span class="pill s${si}">${esc(it.status)}</span>
        ${it.date ? `<span class="pill">📅 ${fmtDate(it.date)}</span>` : ''}
        ${(it.tags || []).map(x => `<span class="pill tag">#${esc(x)}</span>`).join('')}
        ${byLine}${rx ? `<span class="rx">${rx}</span>` : ''}</div></div></button>`;
}

function listView(list) {
  const t = T(list), all = S.itemsOf(list.id);
  const st = ui.status[list.id] || '', tg = ui.tag[list.id] || '';
  const mode = t.map ? (ui.mode[list.id] || 'list') : 'list';
  const items = all.filter(i => (!st || i.status === st) && (!tg || (i.tags || []).includes(tg)))
    .sort((a, b) => b.created.localeCompare(a.created));
  const tags = [...new Set(all.flatMap(i => i.tags || []))].sort();
  const yt = t.song ? Music.youtubePlaylistUrl(items.filter(i => i.status !== t.statuses[1])) : null;

  let content;
  if (mode === 'map') {
    content = `<div id="map"></div><p class="hint center" style="margin-top:10px">${items.filter(i => i.place).length} de ${items.length} con ubicación</p>`;
    after = () => initMap(items);
  } else if (items.length) {
    content = `<div class="list">${items.map(i => itemCard(i)).join('')}</div>`;
  } else {
    content = `<div class="empty"><div class="big">${esc(list.icon)}</div>${all.length ? 'Nada con estos filtros.' : 'Esta lista está vacía.<br>Toca + para agregar la primera.'}</div>`;
  }

  return `<div class="head"><div><h1>${esc(list.name)}</h1><div class="sub">${all.length} ${all.length === 1 ? 'elemento' : 'elementos'}</div></div>
      ${t.surprise ? `<button class="icon-btn" data-act="surprise" data-list="${list.id}" aria-label="Sorpréndeme">🎲</button>` : ''}</div>
    ${t.map ? `<div class="toolbar"><div class="seg" role="group">
      <button data-act="mode" data-list="${list.id}" data-m="list" aria-pressed="${mode === 'list'}">Lista</button>
      <button data-act="mode" data-list="${list.id}" data-m="map" aria-pressed="${mode === 'map'}">Mapa</button></div></div>` : ''}
    <div class="chips">
      <button class="chip" data-act="fstatus" data-list="${list.id}" data-v="" aria-pressed="${!st}">Todo</button>
      ${t.statuses.map(s => `<button class="chip" data-act="fstatus" data-list="${list.id}" data-v="${esc(s)}" aria-pressed="${st === s}">${esc(s)}</button>`).join('')}
    </div>
    ${tags.length ? `<div class="chips">${tags.map(x => `<button class="chip" data-act="ftag" data-list="${list.id}" data-v="${esc(x)}" aria-pressed="${tg === x}">#${esc(x)}</button>`).join('')}</div>` : ''}
    ${yt ? `<a class="btn dark sm" style="margin-bottom:14px;text-decoration:none" href="${esc(yt)}" target="_blank" rel="noopener">▶ Reproducir pendientes en YouTube</a>` : ''}
    ${content}`;
}

function initMap(items) {
  const el = $('#map'); if (!el) return;
  if (typeof L === 'undefined') { el.innerHTML = '<div class="empty">El mapa necesita conexión la primera vez.</div>'; return; }
  map = L.map(el, { zoomControl: false }).setView([19.43, -99.13], 5);
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  const pts = [];
  for (const i of items.filter(x => x.place && x.place.lat != null)) {
    const t = T(listById(i.list)), c = SC[Math.max(0, t.statuses.indexOf(i.status)) % 3];
    L.marker([i.place.lat, i.place.lng], {
      icon: L.divIcon({ className: '', html: `<span class="pin" style="--c:${c}"></span>`, iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -26] })
    }).addTo(map).bindPopup(`<strong>${esc(i.title)}</strong><br><span style="color:#8A7D75">${esc(i.status)}</span><br><button class="btn sm dark" data-act="open" data-id="${i.id}">Ver</button>`);
    pts.push([i.place.lat, i.place.lng]);
  }
  if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
  setTimeout(() => map && map.invalidateSize(), 50);
}

/* ============ hojas modales ============ */
function openSheet(fn, live = false) { sheet = { fn, live }; paintSheet(); }
function closeSheet() { sheet = null; $('#sheet-root').innerHTML = ''; }
function paintSheet() {
  const r = $('#sheet-root'), prev = $('.sheet', r)?.scrollTop || 0;
  if (!sheet) { r.innerHTML = ''; return; }
  r.innerHTML = `<div class="overlay"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${sheet.fn()}</div></div>`;
  $('.sheet', r).scrollTop = prev;
}

/* ---- detalle ---- */
function detailHTML(id) {
  const it = S.state.items[id];
  if (!it || it.deleted) return '<p class="empty">Este elemento ya no existe.</p>';
  const list = listById(it.list), t = T(list), me = S.me();
  const top = t.song
    ? `${it.cover ? `<img class="hero-cover" src="${esc(it.cover)}" alt="">` : ''}<div class="center" style="margin-bottom:14px"><h2 style="margin-bottom:2px">${esc(it.title)}</h2><div style="color:var(--mute)">${esc(it.artist)}</div></div>`
    : `<h2 style="margin-bottom:6px">${esc(it.title)}</h2>${it.place ? `<div style="color:var(--mute);margin-bottom:14px">📍 ${esc(it.place.name)}</div>` : ''}`;
  const links = [];
  if (t.song) {
    const L = Music.linksFor(it);
    links.push(...L.map(l => `<a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener">${l.name}${l.exact ? '' : ' 🔎'}</a>`));
  }
  if (it.place) links.push(`<a class="btn sm" href="${esc(Geo.directionsUrl(it.place))}" target="_blank" rel="noopener">🧭 Cómo llegar</a>`);
  if (it.link) links.push(`<a class="btn sm" href="${safeUrl(it.link)}" target="_blank" rel="noopener">🔗 Abrir enlace</a>`);
  const reacted = ['a', 'b'].filter(s => it.reactions?.[s]).map(s => `<span>${dot(s)} ${esc(prof(s).name)} ${it.reactions[s]}</span>`).join('');

  return `${top}
    <div class="stack">
      <div class="seg" style="align-self:center">${t.statuses.map(s => `<button data-act="status" data-id="${id}" data-v="${esc(s)}" aria-pressed="${it.status === s}">${esc(s)}</button>`).join('')}</div>
      ${it.notes ? `<div class="quote">${esc(it.notes)}<small>${dot(it.by)} ${esc(prof(it.by).name)} · ${ago(it.created)}</small></div>`
        : `<div class="by">${dot(it.by)} Agregado por ${esc(prof(it.by).name)} · ${ago(it.created)}</div>`}
      ${(it.tags || []).length ? `<div class="meta" style="margin:0">${it.tags.map(x => `<span class="pill tag">#${esc(x)}</span>`).join('')}</div>` : ''}
      ${t.date ? `<div class="field"><label>${esc(t.dateLabel)}</label><input type="date" value="${esc(it.date || '')}" data-change="date" data-id="${id}"></div>` : ''}
      <div class="field"><label>Tu reacción</label>
        <div class="reactions" style="--pc:${prof(me).color}">${t.emojis.map(e => `<button data-act="react" data-id="${id}" data-e="${e}" aria-pressed="${it.reactions?.[me] === e}">${e}</button>`).join('')}</div>
        ${reacted ? `<div class="reacted">${reacted}</div>` : ''}</div>
      ${links.length ? `<div class="linkrow">${links.join('')}</div>` : ''}
      ${t.song && Music.linksFor(it).some(l => !l.exact) ? '<div class="hint">🔎 = abre una búsqueda; aún no tengo el enlace exacto.</div>' : ''}
      <div class="row" style="margin-top:6px"><button class="btn grow" data-act="edit" data-id="${id}">Editar</button>
        <button class="btn danger" data-act="delete" data-id="${id}">Eliminar</button></div>
    </div>`;
}

/* ---- formulario de elementos ---- */
function itemFormHTML(listId, id) {
  const list = listById(listId), t = T(list), it = id ? S.state.items[id] : {};
  draft = { cover: it.cover || '', links: it.links || {}, place: it.place || null };
  const tagsAll = [...new Set(S.itemsOf(listId).flatMap(i => i.tags || []))].sort();
  const tagsField = t.tags ? `<div class="field"><label>Etiquetas (separadas por coma)</label>
      <input name="tags" value="${esc((it.tags || []).join(', '))}" placeholder="café, domingo, barato">
      ${tagsAll.length ? `<div class="chips" style="margin:0;padding:0">${tagsAll.map(x => `<button type="button" class="chip" data-act="tag-suggest" data-tag="${esc(x)}">#${esc(x)}</button>`).join('')}</div>` : ''}</div>` : '';

  if (t.song) {
    return `<h2>${id ? 'Editar canción' : 'Nueva canción'}</h2><div class="stack">
      <div class="field"><label>Busca por nombre y artista, o pega un enlace</label>
        <div class="row"><input id="q" type="search" placeholder="Ej. Ojalá Silvio Rodríguez" autocomplete="off" enterkeyhint="search" data-enter="song-search">
        <button class="btn dark sm" type="button" data-act="song-search">Buscar</button></div></div>
      <div id="results" class="results"></div>
      <form data-form="item" data-list="${listId}" data-id="${id || ''}" class="stack">
        <div id="preview">${previewHTML()}</div>
        <div class="field"><label>Canción</label><input name="title" required value="${esc(it.title)}"></div>
        <div class="field"><label>Artista</label><input name="artist" value="${esc(it.artist)}"></div>
        <div class="field"><label>${esc(t.notesLabel)}</label><textarea name="notes" placeholder="La escuché en…, me recordó a…">${esc(it.notes)}</textarea></div>
        ${tagsField}
        <button class="btn primary block" type="submit">Guardar</button>
      </form></div>`;
  }
  return `<h2>${id ? 'Editar' : esc(t.addLabel)}</h2>
    <form data-form="item" data-list="${listId}" data-id="${id || ''}" class="stack">
      <div class="field"><label>Título</label><input name="title" required value="${esc(it.title)}" placeholder="${t.place ? 'Ej. Desayuno en el mercado' : ''}"></div>
      ${t.place ? `<div class="field"><label>Lugar</label>
        <div class="row"><input id="pq" type="search" placeholder="Busca un lugar o dirección" autocomplete="off" enterkeyhint="search" data-enter="place-search">
        <button class="btn dark sm" type="button" data-act="place-search">Buscar</button></div>
        <div id="presults" class="results"></div><div id="pchip">${placeChipHTML()}</div></div>` : ''}
      ${t.link ? `<div class="field"><label>Enlace (opcional)</label><input name="link" type="url" value="${esc(it.link)}" placeholder="https://"></div>` : ''}
      ${t.date ? `<div class="field"><label>${esc(t.dateLabel)} (opcional)</label><input name="date" type="date" value="${esc(it.date)}"></div>` : ''}
      ${tagsField}
      <div class="field"><label>${esc(t.notesLabel)}</label><textarea name="notes">${esc(it.notes)}</textarea></div>
      <button class="btn primary block" type="submit">Guardar</button>
    </form>`;
}
const previewHTML = () => draft.cover ? `<div class="preview"><img src="${esc(draft.cover)}" alt=""><div class="hint">Portada asignada ✓<br>Si no eliges una, la busco al guardar.</div></div>` : '';
const placeChipHTML = () => draft.place ? `<div class="preview"><span style="font-size:22px">📍</span><div><b>${esc(draft.place.name)}</b><div class="hint">${esc((draft.place.address || '').slice(0, 90))}</div></div><button type="button" class="btn sm" data-act="place-clear" style="margin-left:auto">Quitar</button></div>` : '';

/* ---- sorpréndeme ---- */
function surpriseHTML() {
  const lists = ui.sList ? [listById(ui.sList)] : S.state.lists.filter(l => T(l).surprise);
  const pool = lists.flatMap(l => S.itemsOf(l.id).filter(i => i.status === T(l).statuses[0]));
  const tags = [...new Set(pool.flatMap(i => i.tags || []))].sort();
  const cand = pool.filter(i => !ui.sTag || (i.tags || []).includes(ui.sTag));
  if (!cand.length) return `<h2>Sorpréndeme</h2><div class="empty"><div class="big">🎲</div>No hay nada pendiente${ui.sTag ? ' con esa etiqueta' : ''}.<br>Agrega más ideas primero.</div>${tags.length ? '' : ''}`;
  let pick = cand.find(i => i.id === ui.pick) || cand[Math.floor(Math.random() * cand.length)];
  ui.pick = pick.id;
  const t = T(listById(pick.list));
  return `<h2>¿Qué tal esto?</h2><div class="stack">
    ${tags.length ? `<div class="chips" style="margin-top:0"><button class="chip" data-act="stag" data-v="" aria-pressed="${!ui.sTag}">Cualquiera</button>${tags.map(x => `<button class="chip" data-act="stag" data-v="${esc(x)}" aria-pressed="${ui.sTag === x}">#${esc(x)}</button>`).join('')}</div>` : ''}
    <div class="card" style="text-align:center;padding:26px 18px"><div style="font-size:44px">${t.place ? '📍' : esc(listById(pick.list).icon)}</div>
      <h2 style="margin:8px 0 4px">${esc(pick.title)}</h2>${pick.place ? `<div style="color:var(--mute)">${esc(pick.place.name)}</div>` : ''}
      ${pick.notes ? `<div class="hint" style="margin-top:8px">${esc(pick.notes)}</div>` : ''}
      <div class="meta" style="justify-content:center">${(pick.tags || []).map(x => `<span class="pill tag">#${esc(x)}</span>`).join('')}</div></div>
    <div class="row"><button class="btn grow" data-act="surprise-again">🎲 Otra</button>
      <button class="btn primary grow" data-act="surprise-go" data-id="${pick.id}">¡Vamos!</button></div>
    <button class="btn block" data-act="open" data-id="${pick.id}">Ver detalle</button></div>`;
}

/* ---- post-it ---- */
function noteFormHTML() {
  const n = S.state.notes[S.me()] || {};
  return `<h2>Nota para ${esc(prof(S.other()).name)}</h2>
    <form data-form="note" class="stack">
      <div class="field"><label>Lo que quieras decirle (puedes cambiarlo cuando quieras)</label><textarea name="text" maxlength="200" autofocus>${esc(n.text)}</textarea></div>
      <div class="swatches">${NOTE_COLORS.map(c => `<label><input type="radio" name="color" value="${c}" ${c === (n.color || NOTE_COLORS[1]) ? 'checked' : ''}><span style="--c:${c}"></span></label>`).join('')}</div>
      <div class="row"><button class="btn primary grow" type="submit">Pegar nota</button>${n.text ? '<button class="btn danger" type="button" data-act="note-clear">Quitar</button>' : ''}</div>
    </form>`;
}

/* ============ ajustes ============ */
function settingsView() {
  const p = S.state.profiles, me = S.me();
  return `<div class="head"><div><h1>Ajustes</h1></div></div>
    <div class="section-title" style="margin-top:0">Nosotros</div>
    <form class="card stack" data-form="profiles">
      ${['a', 'b'].map(s => `<div class="field"><label>${s === me ? 'Tú' : 'La otra persona'}</label>
        <input name="n${s}" value="${esc(p[s].name)}" maxlength="24" required>${swatches('c' + s, p[s].color)}</div>`).join('')}
      <button class="btn dark sm" style="align-self:flex-start">Guardar cambios</button>
    </form>
    <div class="card" style="margin-top:12px"><div class="setting"><div>Este teléfono es de<small>${esc(prof(me).name)}</small></div>
      <button class="btn sm" data-act="iam" data-slot="${S.other()}">Cambiar a ${esc(prof(S.other()).name)}</button></div></div>

    <div class="section-title">Sincronización</div>
    <div class="card"><div class="setting"><div>☁️ Google Drive<small>Todavía no conectado. Tus datos se guardan en este teléfono y funcionan sin conexión.</small></div></div></div>

    <div class="section-title">Listas</div>
    <div class="card">${S.state.lists.map(l => `<div class="setting"><div>${esc(l.icon)} ${esc(l.name)}<small>${esc(T(l).label)} · ${S.itemsOf(l.id).length} elementos</small></div>
      <button class="btn sm" data-act="export-csv" data-list="${l.id}">CSV</button></div>`).join('')}
      <div class="setting"><button class="btn sm" data-act="new-list">+ Nueva lista</button></div></div>

    <div class="section-title">Respaldo</div>
    <div class="card"><div class="setting"><div>Exportar todo<small>Archivo JSON con todo el cuaderno</small></div><button class="btn sm" data-act="export-json">JSON</button></div>
      <div class="setting"><div>Importar<small>Une un respaldo con lo que ya tienes</small></div>
      <label class="btn sm" style="cursor:pointer">Elegir<input type="file" accept="application/json,.json" data-change="import" hidden></label></div></div>`;
}

function newListHTML() {
  return `<h2>Nueva lista</h2><form class="stack" data-form="newlist">
    <div class="field"><label>Nombre</label><input name="name" required maxlength="24" placeholder="Películas, Recetas, Libros…"></div>
    <div class="field"><label>Ícono</label><div class="swatches">${LIST_ICONS.map((ic, i) => `<label><input type="radio" name="icon" value="${ic}" ${i === 0 ? 'checked' : ''}><span style="--c:var(--soft);display:grid;place-items:center;font-size:18px">${ic}</span></label>`).join('')}</div></div>
    <div class="hint">Tendrá estado, etiquetas, fecha, enlace, notas y reacciones.</div>
    <button class="btn primary block">Crear lista</button></form>`;
}

/* ============ acciones (clics) ============ */
const acts = {
  tab: el => { ui.tab = el.dataset.tab; render(); scrollTo(0, 0); },
  iam: el => { S.setMe(el.dataset.slot); ui.tab = 'home'; },
  mode: el => { ui.mode[el.dataset.list] = el.dataset.m; render(); },
  fstatus: el => { ui.status[el.dataset.list] = el.dataset.v; render(); },
  ftag: el => { const l = el.dataset.list; ui.tag[l] = ui.tag[l] === el.dataset.v ? '' : el.dataset.v; render(); },
  open: el => openSheet(() => detailHTML(el.dataset.id), true),
  add: el => openSheet(() => itemFormHTML(el.dataset.list)),
  edit: el => { const it = S.state.items[el.dataset.id]; openSheet(() => itemFormHTML(it.list, it.id)); },
  delete: el => { if (confirm('¿Eliminar este elemento?')) { S.removeItem(el.dataset.id); closeSheet(); toast('Eliminado'); } },
  status: el => S.saveItem({ id: el.dataset.id, status: el.dataset.v }),
  react: el => S.react(el.dataset.id, el.dataset.e),
  'tag-suggest': el => {
    const inp = $('input[name=tags]'), cur = parseTags(inp.value), t = el.dataset.tag;
    inp.value = (cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]).join(', ');
  },
  'song-search': async el => {
    const q = $('#q').value.trim(), box = $('#results'); if (!q) return;
    box.innerHTML = '<div class="hint center"><span class="spin">⏳</span> Buscando…</div>';
    try {
      let res;
      if (/^https?:\/\//i.test(q)) {
        const r = await Music.resolveLink(q);
        if (r.pick) {
          const found = (await Music.searchSongs(r.query)).map(x => ({ ...x, links: { ...x.links, ...r.links } }));
          res = [{ ...r, album: 'Usar tal cual (sin artista)' }, ...found];
        } else res = [r];
      } else res = await Music.searchSongs(q);
      draft.results = res;
      box.innerHTML = res.length ? res.map((r, i) => `<button type="button" class="result" data-act="song-pick" data-i="${i}">
        ${r.cover ? `<img src="${esc(r.cover)}" alt="">` : '<div class="ph"></div>'}
        <div><div class="t">${esc(r.title)}</div><div class="s">${[r.artist, r.album].filter(Boolean).map(esc).join(' · ')}</div></div></button>`).join('')
        : '<div class="hint center">Sin resultados. Puedes escribirla a mano abajo.</div>';
    } catch (err) { box.innerHTML = `<div class="hint center">${esc(err.message && err.message.length > 4 && isNaN(err.message) ? err.message : 'No pude buscar (¿sin conexión?).')} Puedes escribirla a mano abajo.</div>`; }
  },
  'song-pick': el => {
    const r = draft.results[+el.dataset.i], f = $('form[data-form=item]');
    Object.assign(draft, { cover: r.cover, links: r.links });
    f.title.value = r.title; f.artist.value = r.artist;
    $('#preview').innerHTML = previewHTML(); $('#results').innerHTML = '';
  },
  'place-search': async () => {
    const q = $('#pq').value.trim(), box = $('#presults'); if (!q) return;
    box.innerHTML = '<div class="hint center"><span class="spin">⏳</span> Buscando…</div>';
    try {
      const res = await Geo.searchPlaces(q); draft.results = res;
      box.innerHTML = res.length ? res.map((r, i) => `<button type="button" class="result" data-act="place-pick" data-i="${i}"><div class="ph" style="display:grid;place-items:center">📍</div>
        <div><div class="t">${esc(r.name)}</div><div class="s">${esc(r.address.slice(0, 80))}</div></div></button>`).join('')
        : '<div class="hint center">Sin resultados. Prueba con otra dirección.</div>';
    } catch { box.innerHTML = '<div class="hint center">No pude buscar (¿sin conexión?).</div>'; }
  },
  'place-pick': el => {
    draft.place = draft.results[+el.dataset.i];
    $('#presults').innerHTML = ''; $('#pchip').innerHTML = placeChipHTML();
    const f = $('form[data-form=item]'); if (!f.title.value.trim()) f.title.value = draft.place.name;
  },
  'place-clear': () => { draft.place = null; $('#pchip').innerHTML = ''; },
  surprise: el => { ui.sList = el.dataset.list || null; ui.sTag = ''; ui.pick = null; openSheet(surpriseHTML, true); },
  'surprise-again': () => { ui.pick = null; paintSheet(); },
  stag: el => { ui.sTag = el.dataset.v; ui.pick = null; paintSheet(); },
  'surprise-go': el => {
    const it = S.state.items[el.dataset.id], t = T(listById(it.list));
    S.saveItem({ id: it.id, status: t.statuses[1] || it.status }); closeSheet(); toast('¡A planearlo! 🎉');
  },
  'note-read': () => { if (!S.state.notes[S.other()]?.text) toast('Aún no te ha dejado nada'); },
  'note-edit': () => openSheet(noteFormHTML),
  'note-clear': () => { S.setNote(S.me(), { text: '', color: NOTE_COLORS[1] }); closeSheet(); },
  'new-list': () => openSheet(newListHTML),
  'export-json': () => { S.download(`cuaderno-${new Date().toISOString().slice(0, 10)}.json`, S.exportJSON(), 'application/json'); toast('Respaldo descargado'); },
  'export-csv': el => { const { name, csv } = S.exportCSV(el.dataset.list); S.download(name, csv, 'text/csv;charset=utf-8'); toast('CSV descargado'); }
};

document.addEventListener('click', e => {
  if (e.target.classList?.contains('overlay')) return closeSheet();
  const el = e.target.closest('[data-act]');
  if (el && acts[el.dataset.act]) { e.preventDefault(); acts[el.dataset.act](el, e); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && sheet) closeSheet();
  if (e.key === 'Enter' && e.target.dataset?.enter) { e.preventDefault(); acts[e.target.dataset.enter](e.target); }
});

document.addEventListener('change', async e => {
  const el = e.target, k = el.dataset?.change; if (!k) return;
  if (k === 'date') S.saveItem({ id: el.dataset.id, date: el.value });
  if (k === 'import') {
    try {
      const data = JSON.parse(await el.files[0].text());
      if (!data.v) throw 0;
      S.mergeRemote(data); toast('Respaldo importado ✓');
    } catch { toast('Ese archivo no es un respaldo válido'); }
  }
});

/* ============ formularios ============ */
const forms = {
  setup: f => {
    const d = Object.fromEntries(new FormData(f));
    S.setProfiles({ a: { name: d.na.trim(), color: d.ca }, b: { name: d.nb.trim(), color: d.cb } });
    S.setMe('a');
  },
  profiles: f => {
    const d = Object.fromEntries(new FormData(f));
    S.setProfiles({ a: { name: d.na.trim(), color: d.ca }, b: { name: d.nb.trim(), color: d.cb } });
    toast('Guardado ✓');
  },
  note: f => {
    const d = Object.fromEntries(new FormData(f));
    S.setNote(S.me(), { text: d.text.trim(), color: d.color }); closeSheet(); toast('Nota pegada 📌');
  },
  newlist: f => {
    const d = Object.fromEntries(new FormData(f));
    const l = S.addList({ name: d.name.trim(), icon: d.icon, template: 'generic' });
    closeSheet(); ui.tab = l.id; render(); toast('Lista creada');
  },
  item: async f => {
    const d = Object.fromEntries(new FormData(f));
    const listId = f.dataset.list, id = f.dataset.id || null, t = T(listById(listId));
    const btn = f.querySelector('[type=submit]'); btn.disabled = true;
    const base = { title: d.title.trim(), notes: (d.notes || '').trim(), tags: parseTags(d.tags) };
    if (t.song) {
      let { cover, links } = draft;
      Object.assign(base, { artist: (d.artist || '').trim() });
      if (!cover) {
        btn.textContent = 'Buscando portada…';
        const c = await Music.findCover(base.title, base.artist);
        if (c) { cover = c.cover; links = { ...links, apple: links.apple || c.apple }; }
      }
      Object.assign(base, { cover, links });
    }
    if (t.place) base.place = draft.place || null;
    if (t.date) base.date = d.date || '';
    if (t.link) base.link = (d.link || '').trim();
    const it = id ? S.saveItem({ id, ...base }) : S.newItem(listId, { ...base, status: t.statuses[0] });
    closeSheet(); toast('Guardado ✓');
  }
};
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault(); forms[f.dataset.form]?.(f);
});

/* ============ versión de pruebas ============ */
async function applyTestEnv() {
  if (!S.IS_TEST) return;
  document.title = 'Our List · pruebas';
  document.body.classList.add('is-test');
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'OL pruebas');
  const abs = p => new URL(p, location.href).href;
  document.querySelector('link[rel=icon]')?.setAttribute('href', abs('icons/test-192.png'));
  document.querySelector('link[rel=apple-touch-icon]')?.setAttribute('href', abs('icons/test-apple.png'));
  try {
    const m = await (await fetch('manifest.webmanifest')).json();
    Object.assign(m, { name: 'Our List (pruebas)', short_name: 'OL pruebas', start_url: abs('./'), scope: abs('./'), theme_color: '#3D5A80',
      icons: [{ src: abs('icons/test-192.png'), sizes: '192x192', type: 'image/png' }, { src: abs('icons/test-512.png'), sizes: '512x512', type: 'image/png' }] });
    document.querySelector('link[rel=manifest]').href = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' }));
  } catch {}
}

/* ============ arranque ============ */
S.subscribe(() => {
  render();
  if (sheet?.live) paintSheet();
});
window.addEventListener('offline', () => toast('Sin conexión: todo se guarda en tu teléfono'));
window.addEventListener('online', () => toast('De vuelta en línea'));
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
applyTestEnv();
render();
