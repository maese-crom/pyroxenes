# Chats — recreación de conversaciones de WhatsApp

[English](README.md) · **Español**

Vuelve a leer una conversación de WhatsApp que te importa, con el aspecto que tenía en el
móvil, sin más que el export del propio WhatsApp.

**[▶ Demo](https://pyroxenes.bokerontech.com/#/demo)**: abre un chat de ejemplo inventado.
Sin instalar nada y sin subir nada.

<p align="center">
  <img src="docs/screenshots/android-es.png" alt="Chat de ejemplo con el aspecto de Android" width="250">
  &nbsp;
  <img src="docs/screenshots/iphone-es.png" alt="El mismo chat con el aspecto de iPhone, tema oscuro" width="250">
</p>
<p align="center">
  <img src="docs/screenshots/web-es.png" alt="El mismo chat con el aspecto de WhatsApp Web" width="820">
</p>

## Qué hace

Web que carga el `.zip` de la función oficial **Exportar chat** de WhatsApp y muestra la
conversación con el aspecto de WhatsApp: **Android** o **iPhone** en el móvil y
**WhatsApp Web** en pantallas anchas (≥ 900 px).

Todo se procesa en el navegador: el chat, las fotos y los audios se guardan en el propio
dispositivo (IndexedDB) y no se suben a ningún servidor. Se puede instalar como app
(PWA) y funciona sin conexión.

La interfaz está en **español** e **inglés**. En automático usa el idioma del navegador; se
puede cambiar en «Ajustes de la recreación» o, antes de cargar ningún chat, con el enlace de
arriba a la derecha. Los mensajes se muestran tal y como vienen en el export, y el parser
entiende exports hechos con WhatsApp en varios idiomas (fechas de EE. UU. con AM/PM incluidas).
Los textos de cada pantalla están junto a su código, en `l10n({ es, en })` (`src/core/i18n.ts`).

## Uso

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # genera dist/ (estático, se puede servir desde cualquier hosting)
```

Para desarrollar con un export de prueba sin elegir el archivo cada vez:

```bash
DEV_EXPORT="/ruta/al/Chat de WhatsApp con X.zip" npm run dev
```

y en la pantalla de importación aparece «Cargar export de prueba (desarrollo)».

## El chat de ejemplo

`/#/demo` carga y abre un chat de ejemplo. Está inventado de principio a fin, en español e
inglés: las fotos y la foto de perfil están dibujadas con código, las notas de voz usan las
voces sintéticas de macOS y el PDF de la receta también está dibujado. Para volver a
generarlo (macOS, con ffmpeg y Pillow) y rehacer las capturas con la web en marcha:

```bash
python3 scripts/demo/make_demo.py               # public/demo/{es,en}.zip
node scripts/demo/screenshots.mjs http://localhost:5173   # docs/screenshots/
```

## Cargar desde un enlace de Google Drive

Además de elegir el `.zip`, se puede pegar el enlace de un archivo de Drive compartido como
«Cualquier persona con el enlace». La pantalla genera también un **enlace directo**
(`…/#/importar?drive=<id>`) que abre la web con un único botón, «Cargar conversación». Si esa
conversación ya está cargada en el dispositivo, la abre directamente.

Drive no deja que otra web lea sus descargas normales (CORS), así que se usa la API de Drive
con una clave. La descarga va de Google al navegador, sin servidor propio. Sin clave, la
opción no aparece.

Crear la clave (gratis, no hace falta tarjeta):

1. En <https://console.cloud.google.com/projectcreate> crea un proyecto (p. ej. `pyroxenes`).
2. Con ese proyecto elegido, abre
   <https://console.cloud.google.com/apis/library/drive.googleapis.com> y pulsa **Habilitar**.
3. En <https://console.cloud.google.com/apis/credentials>: **Crear credenciales › Clave de API**.
   Si ofrece vincularla a una cuenta de servicio, déjalo sin marcar.
4. Edita la clave:
   - **Restricciones de aplicaciones › Sitios web**, añade `https://pyroxenes.bokerontech.com/*`
     y, para probar en local, `http://127.0.0.1:5199/*` y `http://localhost:5173/*`.
   - **Restricciones de API › Restringir clave** y marca solo **Google Drive API**.
5. Copia `.env.example` como `.env.local` y pon la clave en `VITE_GDRIVE_API_KEY`.
   La clave acaba dentro del JavaScript publicado (es lo normal en claves de navegador): lo
   que la protege son las restricciones del paso 4.

Privacidad: mientras el enlace esté compartido, cualquiera que lo tenga puede descargar el
chat. Cuando la conversación esté cargada en el móvil, deja de compartir el archivo o bórralo.

## Comprobaciones

`npm run typecheck`, `npm run lint`, `npm test`
(`REAL_EXPORT_TXT=/ruta/chat.txt npm test` prueba además el parser con un `.txt` real).

## Qué entiende del export

- Formatos Android (`6/3/21, 10:15 - Autor: …`) e iPhone (`[6/3/21, 10:15:22] Autor: …`),
  orden día/mes o mes/día detectado, 24 h o a. m./p. m., textos en es/en/pt/fr/de/it.
- Texto con formato (`*negrita*`, `_cursiva_`, `~tachado~`, código, citas, listas), enlaces,
  emails y teléfonos; emojis grandes.
- Fotos (álbum con 4+ seguidas), vídeos, GIF, stickers, notas de voz (forma de onda real,
  velocidad, reproducción encadenada), audios, documentos (nº de páginas de PDF), contactos
  (.vcf), ubicaciones, ubicación en tiempo real, encuestas, llamadas perdidas y el registro
  de llamadas de iPhone, mensajes eliminados y editados, visualización única, avisos del
  sistema y multimedia omitida.

## Lo que el export oficial no incluye

Respuestas citadas, reacciones, estado de lectura real y previsualizaciones de enlaces no
vienen en el `.txt`, así que no se pueden recrear. Los mensajes con cuerpo vacío se ocultan.

## Estructura

- `src/core/` — parser, importador del zip, IndexedDB, audio, fechas, rutas, preferencias.
- `src/ui/` — componentes (burbujas, conversación, lista, paneles, visor).
- `src/styles/` — `tokens.css` (colores por aspecto y tema), `chat.css`, `screens.css`,
  `web.css`, `ios.css`.
- `scripts/demo/` — generador del chat de ejemplo y de las capturas.

## Aviso

Este proyecto no está afiliado a WhatsApp ni a Meta, ni cuenta con su respaldo o patrocinio.
WhatsApp es una marca de su propietario y aquí sólo se nombra para describir el export que
lee la web. La web no usa el logotipo de WhatsApp.
