# HymnFlow v2.12.0 — Phone Remote, Stage View and Scripture Overlay

**Release date**: 2026-12-04

Control HymnFlow from a phone, give the worship team their own screen, keep a Bible verse up on its own layer, and set up global hotkeys without installing Python. Your hymns, services, settings and Bibles are untouched.

---

## 📱 Phone remote

Run `scripts\start-remote.bat` and scan the **QR code** with your phone. You get:

- verse, line and service-item buttons, display on/off, blank, chorus, restore and emergency clear;
- the verse now on screen;
- **song search**: find a song by title, number or author and tap it to load it;
- **saved services**: load one from the phone without changing the screen;
- the **service list**: tap any item to jump to it;
- **Bible look-up**: read a passage on the phone first, then show it and page through it. The **Verse** buttons carry on to the neighbouring verses.

## 🎤 Stage view

A big-text page for the singers, with the lines on screen highlighted, the next verse and a clock. From **Live → Stage view** in the dock you can send them a **message** and run a **countdown** or **service timer**. These never appear on the stream.

## 📖 Separate scripture overlay (optional)

Bible verses can now have their own Browser source, so they stay up independently of hymns, text slides and announcements.

- Add a second Browser Source (1920×1080) for `obs-overlay/scripture.html`, then choose **Style → Scripture Display → Show scripture on → Separate scripture overlay**.
- **Show** and **Hide** buttons under Quick Scripture. **Blank Screen** and **Emergency Clear** still take everything down.
- Four templates: classic, full width, compact (verse only) and split; left-aligned or centred; bottom, middle or top.
- Put your church **logo or a picture** beside the verse, on either side.

If you do nothing, scripture stays on the main overlay as before.

---

## ⌨️ Hotkeys without Python

**Style → OBS Connection → Set up hotkeys** adds a hidden scene to OBS. Bind keys to **Show HymnFlow: …** in OBS Settings → Hotkeys. The Python script still works.

## 📋 Service template

**Services → Template** downloads a blank, commented schedule to fill in and import.

## 🔧 Fixes

- With the display on, a setting change or tab switch could put the hymn back over a scripture or text slide.
- The remote and stage view could show a cleared hymn as still on screen.
- The stage view no longer cuts off lyrics on narrow screens.

---

## 🔒 Before you use the remote

Anyone on your network who knows the OBS WebSocket password can control OBS. Always set a password and use a network you trust, not public Wi-Fi. The helper server shares only the `remote`, `stage` and `i18n` folders.

## ⬆️ Upgrade

Replace the whole HymnFlow folder, then reload the dock and the overlay source in OBS. Full details: [CHANGELOG](https://github.com/ebena107/HymnFlow/blob/master/doc/CHANGELOG.md).
