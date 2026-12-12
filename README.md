# Chats — WhatsApp conversation recreation

**English** · [Español](README.es.md)

Read a WhatsApp conversation that matters to you again, looking just like it did on the phone,
from nothing more than WhatsApp's own export.

**[▶ Live demo](https://pyroxenes.bokerontech.com/#/demo)**: opens an invented example chat.
Nothing to install, nothing uploaded.

<p align="center">
  <img src="docs/screenshots/android.png" alt="Example chat with the Android look" width="250">
  &nbsp;
  <img src="docs/screenshots/iphone.png" alt="The same chat with the iPhone look, dark theme" width="250">
</p>
<p align="center">
  <img src="docs/screenshots/web.png" alt="The same chat in the WhatsApp Web layout" width="820">
</p>

## What it does

A web app that loads the `.zip` from WhatsApp's official **Export chat** feature and shows the
conversation looking like WhatsApp: **Android** or **iPhone** on mobile and **WhatsApp Web**
on wide screens (≥ 900 px).

Everything is processed in the browser: the chat, photos and voice messages are stored on the
device itself (IndexedDB) and never uploaded to any server. It can be installed as an app
(PWA) and works offline.

The interface is available in **English** and **Spanish**. On automatic it follows the
browser's language; it can be changed in "Recreation settings" or, before any chat is loaded,
with the link at the top right. Messages are shown exactly as they come in the export, and the
parser understands exports made with WhatsApp in several languages (including US dates with
AM/PM). Each screen's strings live next to its code, in `l10n({ es, en })` (`src/core/i18n.ts`).

## Usage

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # builds dist/ (static, can be served from any hosting)
```

To develop with a test export without picking the file every time:

```bash
DEV_EXPORT="/path/to/WhatsApp Chat with X.zip" npm run dev
```

and the import screen shows "Load test export (development)".

## The example chat

`/#/demo` loads and opens an example chat. It's invented from start to finish, in English and
Spanish: the photos and the profile picture are drawn with code, the voice messages use
macOS's synthetic voices and the recipe PDF is drawn too. To regenerate it (macOS, needs
ffmpeg and Pillow) and redo the screenshots with the site running:

```bash
python3 scripts/demo/make_demo.py               # public/demo/{es,en}.zip
node scripts/demo/screenshots.mjs http://localhost:5173   # docs/screenshots/
```

## Loading from a Google Drive link

Besides choosing the `.zip`, you can paste the link to a Drive file shared as "Anyone with the
link". The screen also generates a **direct link** (`…/#/importar?drive=<id>`) that opens the
site with a single "Load conversation" button. If that conversation is already loaded on the
device, it opens it straight away.

Drive doesn't let other sites read its normal downloads (CORS), so the Drive API is used with
a key. The download goes from Google to the browser, with no server of our own. Without a key,
the option doesn't appear.

Creating the key (free, no card needed):

1. At <https://console.cloud.google.com/projectcreate> create a project (e.g. `pyroxenes`).
2. With that project selected, open
   <https://console.cloud.google.com/apis/library/drive.googleapis.com> and click **Enable**.
3. At <https://console.cloud.google.com/apis/credentials>: **Create credentials › API key**.
   If it offers to bind it to a service account, leave that unchecked.
4. Edit the key:
   - **Application restrictions › Websites**: add `https://pyroxenes.bokerontech.com/*`
     and, for local testing, `http://127.0.0.1:5199/*` and `http://localhost:5173/*`.
   - **API restrictions › Restrict key**: tick only **Google Drive API**.
5. Copy `.env.example` to `.env.local` and put the key in `VITE_GDRIVE_API_KEY`.
   The key ends up inside the published JavaScript (that's normal for browser keys): what
   protects it are the restrictions from step 4.

Privacy: while the link is shared, anyone who has it can download the chat. Once the
conversation is loaded on the phone, stop sharing the file or delete it.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`
(`REAL_EXPORT_TXT=/path/chat.txt npm test` also runs the parser against a real `.txt`).

## What it understands from the export

- Android (`6/3/21, 10:15 - Author: …`) and iPhone (`[6/3/21, 10:15:22] Author: …`) formats,
  day/month or month/day order detected, 24 h or AM/PM, system texts in es/en/pt/fr/de/it.
- Formatted text (`*bold*`, `_italic_`, `~strikethrough~`, code, quotes, lists), links,
  emails and phone numbers; large emoji.
- Photos (album for 4+ in a row), videos, GIFs, stickers, voice messages (real waveform,
  speed, chained playback), audio files, documents (PDF page count), contacts (.vcf),
  locations, live location, polls, missed calls and the iPhone call log, deleted and edited
  messages, view once, system notices and omitted media.

## What the official export doesn't include

Quoted replies, reactions, real read status and link previews aren't in the `.txt`, so they
can't be recreated. Messages with an empty body are hidden.

## Structure

- `src/core/` — parser, zip importer, IndexedDB, audio, dates, routes, preferences, i18n.
- `src/ui/` — components (bubbles, conversation, list, panels, viewer).
- `src/styles/` — `tokens.css` (colours per look and theme), `chat.css`, `screens.css`,
  `web.css`, `ios.css`.
- `scripts/demo/` — example chat generator and screenshots.

## Disclaimer

Not affiliated with, endorsed or sponsored by WhatsApp or Meta. WhatsApp is a trademark of
its owner and is named here only to describe the export this app reads. The app doesn't use
WhatsApp's logo.
