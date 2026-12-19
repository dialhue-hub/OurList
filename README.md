# Our List

Cuaderno compartido para dos personas: **Planes** (lugares, mapa, estados, etiquetas, fecha tentativa, "Sorpréndeme") y **Música** (búsqueda por nombre/artista o enlace, portada automática, recuerdo, reacciones), más un **post-it** editable para la otra persona.

PWA estática, sin dependencias ni paso de compilación: se instala desde el navegador en iOS y Android.

## Probar en local
```
cd Cuaderno
python -m http.server 8765
```
Abrir http://localhost:8765 (el service worker solo funciona en localhost o HTTPS).

## Estructura
- `js/store.js` estado + localStorage, exportar JSON/CSV, fusión de datos (`mergeRemote`, punto de enganche para Drive)
- `js/templates.js` plantillas de lista (`places`, `songs`, `generic`). Nueva lista = plantilla `generic` desde Ajustes
- `js/music.js` iTunes Search (búsqueda + portada), oEmbed de Spotify/YouTube, enlaces de reproducción
- `js/places.js` búsqueda de lugares con Nominatim (OpenStreetMap)
- `js/app.js` interfaz
- `sw.js` modo sin conexión

## Hecho (v0.1)
Perfiles de dos personas con color · post-it · planes con mapa/estado/etiquetas/fecha/sorpréndeme · música con portada, recuerdo y reacciones · offline · exportar JSON/CSV · importar respaldo.

## Pendiente
1. Sincronización con Google Drive (necesita ID de cliente OAuth; un archivo por elemento para evitar conflictos)
2. Publicar (GitHub Pages / Cloudflare Pages)
3. Enlaces exactos de Spotify/YouTube al agregar por nombre (hoy abre una búsqueda 🔎). Opción: YouTube Data API con el mismo proyecto de Google Cloud
4. Modo match, preguntas semanales, línea de tiempo, resumen mensual

## Notas técnicas
- Odesli/song.link ya no ofrece API pública (401 `PUBLIC_API_ACCESS_DEPRECATED`); no se usa.
- "Reproducir pendientes en YouTube" usa `youtube.com/watch_videos?video_ids=…` y solo aparece si hay enlaces de YouTube exactos.

## Flujo de trabajo: pruebas → real
- `origin` = https://github.com/dialhue-hub/OurList (la que usan ellos dos) → https://dialhue-hub.github.io/OurList/
- `test` = https://github.com/dialhue-hub/OurListTest (solo pruebas) → https://dialhue-hub.github.io/OurListTest/
- Se trabaja en la rama `dev` y se sube a `test` (`git push test dev:main`). Cuando se aprueba: `git checkout main && git merge dev && git push origin main`.
- La versión de pruebas se detecta por la ruta (contiene "test") o por localhost: usa otras claves de datos, otro caché, ícono azul, nombre "Our List (pruebas)" y franja de aviso. Todas las páginas de `*.github.io` comparten el almacenamiento del navegador, por eso la separación va en el código.

## v0.2
- **Identidad:** cada persona se registra sola en su teléfono y recibe un ID único que no cambia (sin selector de usuario). Un cuaderno admite dos personas; una tercera no puede registrarse. Si se cambia de teléfono, se recupera la identidad desde la pantalla "ya tiene dos personas".
- **Post-it:** cada quien ve solo la nota de la otra persona; la suya se edita desde el botón de Inicio.
- **Lugares:** con clave de Google Maps, búsqueda con Places API (New) y fotos. Sin clave, OpenStreetMap (Nominatim + Photon), enlaces largos de Google Maps o coordenadas, o solo el nombre.
- **Clave de Google Maps:** va en `js/config.js` (`GOOGLE_API_KEY`). Es pública por diseño; se protege en Google Cloud con restricción por dominio (`https://dialhue-hub.github.io/*`) y limitada a Places API (New). Para pruebas locales también se lee de `localStorage['ourlist.gkey']`.
- Las fotos no se guardan: se guarda el `place.id` y los nombres de foto se cachean 24 h (política de Google).
