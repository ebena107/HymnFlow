# Real-OBS trial before v2.12.0

The automated tests use a mock OBS. Run this once in real OBS, with a phone, outside a service. It takes about 20 minutes.

**First:** in the current dock, use **Style → Data & Backup** to save a backup. A copy of the new build may share the dock's stored data with your current one.

| # | Check | Expected | Pass? |
|---|---|---|---|
| 1 | Point the OBS dock and the overlay source at the new build, then reload both | Your hymns, services, settings and Bibles are there | ✅ |
| 2 | Style → OBS Connection → enter the password → Connect | Connected | ✅ |
| 3 | **Set up hotkeys**, then bind a key to *Show HymnFlow: Next Verse* in OBS Settings → Hotkeys | The hidden scene appears and the key list has the entry | ✅ |
| 4 | With another window focused, press the key three times | Three steps forward | ✅ |
| 5 | Restart OBS and press the key again | Still works | ✅ |
| 6 | Press **Remove** | The hidden scene and its sources are gone | ✅ |
| 7 | Run `scripts\start-remote.bat`; scan the QR code with the phone | The remote opens and connects | ✅ |
| 8 | Remote: verse buttons, Display, Blank, Restore | Stream output follows | ✅ |
| 8a | **Songs:** search by number and by title, then tap a result | That song loads; with Display on it goes live | ✅ |
| 9 | Load a service; tap an item under **Service items** | That item goes live | ✅ |
| 10 | **Bible:** Look up, then Show on screen, then page | Preview stays on the phone until Show; pages follow | ✅ |
| 11 | With display on, show a scripture from a hymn, then switch dock tabs and change a style | The scripture stays on screen | ✅ |
| 12 | Open the stage view; send a message and start a countdown from Live → Stage view | Both appear on the stage view only | ✅ |
| 13 | Lock the phone for a minute, then unlock | The remote reconnects | ✅ |
| 14 | In the OBS dock, drag a hymn file onto it and try an **Open** link under Library → Bible | The file imports; the link behaves sensibly | ✅ |

Note the OBS version, phone and any failures.

## Result

**All checks passed**, as reported by the maintainer on 29 November 2026, using the uncommitted v2.12.0 build. OBS 33.0.3 (version noted on 26 November). No failures reported.
