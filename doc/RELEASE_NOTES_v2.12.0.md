# HymnFlow v2.12.0 — Remote, Stage View and Easier Hotkeys

**Release date**: _draft, not released_

> **Draft.** Before releasing: try the hotkeys, phone remote and stage view in a real OBS, set the release date, and move the CHANGELOG's *Unreleased* entries under `## [2.12.0]`.

Control HymnFlow from a phone, give the worship team their own screen, and set up global hotkeys without installing Python. Your hymns, services, settings and Bibles are untouched.

---

## 📱 Phone remote

Run `scripts\start-remote.bat` and scan the **QR code** with your phone. You get:

- verse, line and service-item buttons, display on/off, blank, chorus, restore and emergency clear;
- the verse now on screen;
- the **service list**: tap any item to jump to it;
- **Bible look-up**: read a passage on the phone first, then show it and page through it.

## 🎤 Stage view

A big-text page for the singers, with the lines on screen highlighted, the next verse and a clock. From **Live → Stage view** in the dock you can send them a **message** and run a **countdown** or **service timer**. These never appear on the stream.

## ⌨️ Hotkeys without Python

**Style → OBS Connection → Set up hotkeys** adds a hidden scene to OBS. Bind keys to **Show HymnFlow: …** in OBS Settings → Hotkeys. The Python script still works.

## 🔧 Fixes

- With the display on, a setting change or tab switch could put the hymn back over a scripture or text slide.
- The remote and stage view could show a cleared hymn as still on screen.
- The stage view no longer cuts off lyrics on narrow screens.

---

## 🔒 Before you use the remote

Anyone on your network who knows the OBS WebSocket password can control OBS. Always set a password and use a network you trust, not public Wi-Fi. The helper server shares only the `remote`, `stage` and `i18n` folders.

## ⬆️ Upgrade

Replace the whole HymnFlow folder, then reload the dock and the overlay source in OBS. Full details: [CHANGELOG](https://github.com/ebena107/HymnFlow/blob/master/doc/CHANGELOG.md).
