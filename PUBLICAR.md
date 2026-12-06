# Cómo publicar El Marcador gratis e instalarla en tu celular

**El Marcador** funciona de dos formas:
1. **En tu PC al instante**: haz doble clic en `index.html`.
2. **En tu celular como app instalable (PWA)**: súbela gratis a internet en menos de un minuto con cualquiera de estas dos opciones.

---

## Opción 1 (la más rápida — 30 segundos): Netlify Drop
1. Entra a https://app.netlify.com/drop desde tu navegador.
2. Arrastra la carpeta completa `Pagina futbol` dentro de la zona punteada.
3. En unos segundos te dará un enlace `https://...netlify.app` gratis.

## Opción 2 (permanente con tu cuenta): GitHub Pages
1. Crea un repositorio público en https://github.com/new (por ejemplo `el-marcador`).
2. Sube todos los archivos de esta carpeta (`index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `icons/`).
3. Ve a **Settings → Pages → Source: Deploy from a branch** (`main` / `/root`) y guarda.
4. En ~1 minuto quedará disponible en `https://TU-USUARIO.github.io/el-marcador/`.

---

## Cómo instalarla como app en el teléfono
- **Android (Chrome / Edge)**: abre tu enlace HTTPS y pulsa el botón **Instalar app** que aparece arriba en la página (o menú `⋮` → *Instalar aplicación*).
- **iPhone / iPad (Safari)**: abre tu enlace HTTPS, toca el botón **Compartir** y elige **Agregar a pantalla de inicio**.

Al abrirla por HTTPS también podrás activar las **notificaciones nativas del navegador** desde el botón **Personalizar** para recibir avisos de gol e inicio de partido de tus equipos seguidos.
