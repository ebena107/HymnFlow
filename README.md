# 🎵 HymnFlow — OBS Studio Hymn & Scripture Display Plugin

**Latest: [see Releases](https://github.com/ebena107/HymnFlow/releases/latest)** · [Changelog](doc/CHANGELOG.md) · [Setup Guide](doc/SETUP.md) · [Full Docs](doc/OBS_DOCK_README.md) · [Releases](https://github.com/ebena107/HymnFlow/releases)

HymnFlow is a browser-based OBS Studio plugin for displaying hymns and scripture during worship services. It runs entirely in the browser — no server, no Node.js, no installation. A custom dock controls the presentation; a browser source overlays text on your stream.

## ✨ Features

- 🗂️ **Tabbed Dock** — Library, Service, Live, and Style tabs keep controls organized
- 📅 **Full Service Planning** — Build and save service orders with Hymns, Scripture, Announcements, and Dividers; drag-and-drop reorder, duplicate services, notes/cues per item
- 📖 **Multi-Translation Bible Lookup** — Plug-and-play: KJV auto-loads on first run; drop in any Bible you have the right to use; Quick Scripture panel for live verse lookup (flexible references: `John 3:16`, `Rom 8:28-30`, `Rom 8 28 30`, `Juan 3:16`); persistent via IndexedDB
- 📜 **Scripture Display Styling** — Dedicated serif look for scripture with reference header + translation badge, all customizable: font, italics, header/badge visibility, independent size
- 🪧 **Separate Scripture Overlay** — Optional second browser source for Bible verses, independent of hymns, with four templates (classic, full width, compact, split) and an optional logo or picture
- ⌨️ **Keyboard Navigation** — Arrow keys for verse/line navigation; `[` / `]` for service items; configurable global hotkeys via OBS (11 actions incl. Blank, Clear, Chorus, Restore)
- 🎛️ **Global OBS Hotkeys** — Control HymnFlow from any OBS window via obs-websocket + included Python script; hotkeys registered natively in OBS Settings → Hotkeys
- 🎨 **Customizable Styling** — Fonts, colors, text effects, backgrounds, animations, position
- 📥 **Drop anywhere** — Drop a hymn file, service schedule, Bible (.zip, .json or USFM text) or backup anywhere on the dock; HymnFlow works out what it is, unzips and converts it, and names it for you. Hymn formats: .txt, .csv, .json, plain lyrics (SongSelect/Hymnary), ChordPro and CCLI .usr
- ©️ **Copyright & CCLI** — Copyright and CCLI number per hymn, a usage log of what went on screen, and a one-click CSV usage report for CCLI reporting; a Licensing & credits panel with the livestream-licensing note and translation credits
- 🧭 **Get another translation** — A guide in Library → Bible lists recommended sources by language with their license and plain steps
- 🔄 **Auto-Advance** — Last verse auto-advances to next service item; line navigation wraps between verses
- 💾 **Persistent Storage** — Hymns in localStorage; Bible translations in IndexedDB (no size limit)
- 🌍 **9 UI Languages** — EN, ES, FR, PT, SW, TL, YO, ZH, KO. Every label, tooltip and message is translated, and the dock starts in your browser's language ([how to help translate](doc/TRANSLATING.md))

## 🚀 Quick Start

### Prerequisites

- OBS Studio v28 or higher (v27 works without global hotkeys)
- Web browser

### Step 1: Add Custom Dock in OBS

Extract the release zip to a permanent folder such as `C:\HymnFlow\` (it contains `obs-dock`, `obs-overlay`, `obs-setup.html`, …).

> **Easiest:** open `obs-setup.html` from the extracted folder. It shows the exact dock and overlay URLs for your computer, so you can copy them.
> (In a source checkout the app folders sit inside `public/`, e.g. `public/obs-dock/index.html`.)


```text
Docks → Custom Browser Docks…      (OBS 28–29: View → Docks → Custom Browser Docks…)
Dock Name : HymnFlow Control
URL       : file:///C:/HymnFlow/obs-dock/index.html
```

### Step 2: Add Browser Source in OBS

```text
Add Source → Browser Source
Name   : Hymn Lower-Third
URL    : file:///C:/HymnFlow/obs-overlay/index.html
Width  : 1920   Height : 1080
✅ Shutdown source when not visible
✅ Refresh browser when scene becomes active
```

Optional: for Bible verses that stay up independently of hymns, add a second Browser Source for `obs-overlay/scripture.html` and choose *Style → Scripture Display → Show scripture on → Separate scripture overlay*.

### Step 3: Import Hymns

HymnFlow ships with a few public-domain sample hymns and **no hymn collections** (many hymnals contain copyrighted songs, and the provenance of community hymnals could not be verified). Get hymns from the sources listed under *Where to get more hymns* in the setup page and import them via Library → Import. See [doc/CONTENT_LICENSING.md](doc/CONTENT_LICENSING.md).

### Step 4 (Optional): Enable Global Hotkeys

1. OBS → **Tools → WebSocket Server Settings** (older OBS: *obs-websocket Settings*) → Enable WebSocket server (set a password)
2. HymnFlow dock → **Style** tab → **OBS Connection** → enter the password → **Connect**
3. Press **Set up hotkeys** (no Python needed). OBS gets a hidden scene with one source per action.
4. OBS → **Settings → Hotkeys** → search "HymnFlow" → give each **Show HymnFlow: …** a key

Prefer the old way? `scripts/hymnflow-obs-hotkeys.py` still works and can be used instead.

### Phone remote and stage view (optional)

Run `scripts\start-remote.bat` (Windows) and open the printed address on a phone on the same Wi-Fi:

- `/remote/` — a phone remote: next/previous verse, display on/off, blank, restore, with the current verse shown. It can also search your songs and load one, jump to any service item, and look up and show a Bible passage.
- `/stage/` — a read-only big-text view for the worship team, with the lines on screen highlighted, the next verse and a clock, plus a message and a countdown or service timer sent from the dock (**Live → Stage view**).

The server window also prints a QR code that opens the remote.

Both connect to OBS's WebSocket server with its password; nothing leaves your network. See [doc/SETUP.md](doc/SETUP.md#-phone-remote-and-stage-view).

Open `obs-setup.html` from your extracted folder (`public/obs-setup.html` in a source checkout) for the full interactive guide.

## ⌨️ Keyboard Shortcuts

| Key | Action |
|---|---|
| `→` | Next verse |
| `←` | Previous verse |
| `↓` | Next line window (long verses) |
| `↑` | Previous line window |
| `Space` | Toggle display on/off |
| `]` or `PageDown` | Next service item |
| `[` or `PageUp` | Previous service item |
| `1`–`9` | Jump straight to that verse |
| `C` | Show the chorus |
| `B` | Blank the screen (keeps your place) |
| `X` | Emergency Clear |
| `Z` | Restore what was on screen before Blank / Clear |
| `?` | Show the shortcut cheat sheet |

On the last verse, the first `→` only arms the advance; a second press moves to the next service item (turn off in Style → Settings).

> Shortcuts work when the dock panel has keyboard focus. For global hotkeys (any window), use the obs-websocket integration above.

## 📖 Bible Lookup

**Works out of the box** — on first launch the dock auto-loads the bundled KJV, so scripture lookup needs no setup.

**Curated translations (included in the `-full` and `-data` release bundles):** six translations that passed a systematic accuracy audit — five public domain (**KJV 1769**, **Revised Version 1885**, **Geneva Bible 1599**, **Douay-Rheims**¹, **JPS 1917 Tanakh** (OT only)) and the **Literal Standard Version**, which is copyrighted by Covenant Press and released under an open license (keep its attribution; see [doc/CONTENT_LICENSING.md](doc/CONTENT_LICENSING.md)). Drop them onto the Bible card (Library tab), or use **Import JSON**.

¹ *Douay-Rheims uses Vulgate Psalm numbering (Psalm N ≈ Hebrew Psalm N+1).*

**BibliaTodo translations (free license, import the official JSON directly):** [NTBT](https://www.bibliatodo.org/es/ntbt/materials) (Spanish), [BTNT](https://www.bibliatodo.org/en/btnt/materials) (English) and NTB-BR (Portuguese) from BibliaTodo Bible Society. Download the `*-json.zip` and **drop it onto Library → Bible** (HymnFlow unzips and names it for you). Not bundled with HymnFlow; see the [license](https://www.bibliatodo.org/en/license). Credit once in your documentation or app info (not beside every verse): *Santa Biblia, Nueva Traducción BibliaTodo (NTBT). Publicada por BibliaTodo Bible Society. Uso, reproducción y distribución autorizados gratuitamente conforme a la Licencia NTBT.* — link “BibliaTodo Bible Society” to <https://www.bibliatodo.org/es/ntbt/> and keep a link to the license (version 1.9).

**Other translations available at:**

| Repository | Translations | Languages |
|---|---|---|
| [thiagobodruk/bible](https://github.com/thiagobodruk/bible) | KJV, ASV, RVR, Almeida, Segond, Tagalog | EN, ES, PT, FR, TL |
| [scrollmapper/bible_databases](https://github.com/scrollmapper/bible_databases) | KJV, ASV | EN |
| [seven1m/open-bibles](https://github.com/seven1m/open-bibles) | WEB, YLT, Darby, and others | EN |
| [eBible.org](https://ebible.org/find/) | 500+ translations | Yoruba, Swahili, Hausa, Korean, and many more |

**Easiest way in:** download the file and drop it onto the dock. `.zip` files are unzipped, JSON and USFM text are converted, and the translation is named for you. Library → Bible → *Get another translation* lists sources by language with their licenses.

*Advanced:* plain-text Bibles that are not USFM can still be converted with `python scripts/convert_bible_txt.py "path/to/bible.txt" --name KJV`.

## 📅 Service Planning

1. **Service tab** → `+ New Service` → name it (e.g., "Sunday Morning 22 Jun")
2. Add items: `+ Hymn`, `+ Scripture`, `+ Announcement`, `+ Divider`
3. Drag-and-drop to reorder; add internal notes/cues per item
4. Click **Load** to run the service — a banner shows current + coming-next item
5. Press `]` or the banner arrows to advance; the last verse of a hymn auto-advances

## 🎨 Customization

Style tab controls:

| Option | Range |
|---|---|
| Font family | Inter, Segoe UI, Roboto, Georgia, Montserrat |
| Font size | 24 – 96 px (auto-fit for overflow) |
| Effects | Bold, italic, shadow, glow, outline + color/width |
| Background | Transparent, solid, or gradient |
| Animation | Fade, slide, or none |
| Position | Bottom-third, middle, or top |
| Scripture Display | Serif/system font, italics, reference header, translation badge, independent size |

The **OBS Connection** and **Scripture Display** sections are collapsible panels — their open/closed state is remembered.

## 🌍 Internationalization

9 UI languages: English · Spanish · French · Portuguese · Swahili · Tagalog · Yoruba · Mandarin · Korean

The dock starts in your browser's language when it is supported. Change it any time in Style tab → Settings → Interface Language. Native-speaker corrections are welcome — see [doc/TRANSLATING.md](doc/TRANSLATING.md).

## 📁 Project Structure

```text
public/                 # in a release zip these folders are at the top level
├── obs-dock/           # Control panel (OBS custom dock)
├── obs-overlay/        # Lower-third overlay (OBS browser source)
├── data/               # Bible lookup + bundled/generated Bibles
├── i18n/               # 9-language UI translations
├── parsers/            # Hymn file parsers + Bible .zip/USFM readers
├── validation.js
└── obs-setup.html      # Interactive setup wizard

scripts/
├── hymnflow-obs-hotkeys.py   # OBS Script — global hotkey bridge (optional)
├── start-remote.ps1 / .bat   # serves the phone remote + stage view (prints a QR code)
├── release.py                # Release automation (bump, build, tag, publish)
├── convert_bible_txt.py      # Plain-text Bible converter (advanced)
├── convert_yoruba_bible.py   # Yoruba Bible converter
├── bundle_bible_kjv.py       # KJV downloader / converter
└── scrape_bible_api.py       # Multi-translation scraper (audited, curated output)

tests/                  # Node tests (`npm test`)
doc/                    # Documentation (doc/archive = historical)
hymn-bundle/            # local-only hymn collections (git-ignored; not distributed)
```

## 🔧 How It Works

```
Control Dock  ──localStorage event──▶  Overlay display
Control Dock  ──WebSocket (obs-ws)──▶  OBS Python Script  ──hotkey▶  HymnFlow
```

Hymn and service data → `localStorage`. Bible translations → `IndexedDB`. Real-time overlay communication → `localStorage storage` events. Global hotkeys → obs-websocket custom events.

## 📚 Documentation

| File | Contents |
|---|---|
| [public/obs-setup.html](public/obs-setup.html) | Interactive setup wizard with download links |
| [doc/SETUP.md](doc/SETUP.md) | 5-minute quick-start guide |
| [doc/OBS_DOCK_README.md](doc/OBS_DOCK_README.md) | Complete user guide |
| [doc/TROUBLESHOOTING.md](doc/TROUBLESHOOTING.md) | Common issues & solutions |
| [doc/CONTENT_LICENSING.md](doc/CONTENT_LICENSING.md) | Copyright of hymns and Bibles, livestream licensing |
| [doc/SECURITY.md](doc/SECURITY.md) | Security policy |
| [doc/TRANSLATING.md](doc/TRANSLATING.md) | Add or improve a language |
| [doc/CHANGELOG.md](doc/CHANGELOG.md) | Full version history |

## 🤝 Contributing

Vanilla JavaScript project, no build step required. Run the tests with `npm test` (Node 18+); they cover the parsers, imports, translations and security checks.

1. **Report bugs**: [Open an issue](https://github.com/ebena107/HymnFlow/issues)
2. **Suggest features**: [Discussions](https://github.com/ebena107/HymnFlow/discussions)
3. **Share on OBS Forums**: [Resources & Plugins](https://obsproject.com/forum/resources/)

## 📄 License

GPL-2.0 — Same as OBS Studio. Free to use and modify. Hymn lyrics and Bible text have their own copyright — see [doc/CONTENT_LICENSING.md](doc/CONTENT_LICENSING.md).

## 🙏 Acknowledgments

Built with love for worship teams everywhere. By the **Gloryland Baptist Church, Owode-Ede** `@gbcowode` Media Team. May your services be blessed!

---
**Ready for live streaming! 🎵🎬**
