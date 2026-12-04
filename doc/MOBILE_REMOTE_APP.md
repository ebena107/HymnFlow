# HymnFlow Remote as a lightweight mobile app

**Status:** assessment only. Nothing here is built. Written November 2026.

## Verdict

It is feasible and small. **Recommended: wrap the existing phone remote with [Capacitor](https://capacitorjs.com/), Android first.** Test the connection on a real phone before committing to the rest.

The app is worth building only for what the web page cannot do:

| Today (web page) | With an app |
|---|---|
| `start-remote` must be running on the PC to serve the page | Not needed: the pages ship inside the app, which connects straight to OBS (port 4455) |
| Type the address (or scan our QR code), then type the password | Scan **OBS's own** connect QR code once: address, port and password together |
| A browser tab that is easy to lose | A home-screen app that opens connected |
| Screen can sleep (the browser wake lock needs a secure page, so it does not work over plain `http://`) | A keep-awake plugin can hold the screen on |
| Password kept in browser storage | Password can go in the phone's secure storage |

If none of these hurt in a real service, keep the web page: it works on every phone today with nothing to install or maintain.

## What can be reused

`remote/` and `remote/hfws.js` plus `i18n/` are plain HTML, CSS and JavaScript with no dependencies. They already hold the OBS handshake, reconnecting, nine languages, the service list and Bible look-up. The dock needs **no change**: the app speaks the same messages as the web remote. Keep `public/remote` as the only copy and have the app build copy it in, so the two cannot drift apart.

Compatibility: a newer app with an older dock still works for the basic buttons (the dock ignores actions it does not know; the service list stays hidden and a Bible look-up reports no answer).

## The QR code from OBS

OBS's WebSocket settings have **Show Connect Info**, which displays a QR code. In the [obs-websocket source](https://github.com/obsproject/obs-websocket/blob/master/src/forms/ConnectInfo.cpp) its content is:

```
obsws://<ip>:<port>/<password>      (no "/<password>" when authentication is off)
```

The password is not escaped, so split at the first `/` after the port and take everything after it. OBS now ships the WebSocket server inside OBS Studio, so check the format against a current OBS during the first test.

This QR code contains the password. Treat it like the password: do not show it on stream. (The code printed by `start-remote` holds only the page address.)

## Options considered

| Option | Verdict |
|---|---|
| **Keep the web page**, add an icon for "Add to home screen" | Cheapest. Still needs `start-remote` and typing the password |
| **Installable web app (PWA)** | Poor fit. Service workers need a secure page, which a LAN `http://` address is not. A page hosted on `https://` runs into browser blocking of insecure `ws://` connections |
| **Capacitor wrapper** | **Recommended.** Reuses the code; native plugins for QR scanning, keep-awake and secure storage |
| **Native or Flutter rewrite** | Means maintaining the protocol, interface and translations twice. Only worth it for an app that does much more than the remote |

## Technical points to prove first

1. **Plain `ws://` on the local network.** OBS does not offer `wss://`.
   - Android blocks unencrypted traffic by default from Android 9, so the app must allow it. A Capacitor web view may also treat `ws://` as mixed content, depending on the scheme it serves the app from.
   - iOS needs a local-network usage description (`NSLocalNetworkUsageDescription`) and very likely the `NSAllowsLocalNetworking` transport exception.
   - Neither has been tested for HymnFlow. This is the main technical risk.
2. **Password handshake.** Already covered: `hfws.js` has its own SHA-256 for pages without the browser's crypto.
3. **Reconnecting** after the phone sleeps or changes network. The client retries, but check how it behaves when the app returns from the background.

## Publishing: costs and hurdles

- **Google Play:** a developer account has a one-time fee (check the current amount at sign-up). Personal accounts created after 13 November 2023 must first run a [closed test with at least 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465) before production access. Church volunteers could be the testers. You can also share an APK file directly while testing.
- **Apple:** the [Developer Program](https://developer.apple.com/support/enrollment/) costs US$99 a year, with fee waivers for eligible nonprofits. Building needs a Mac with Xcode, or a hosted macOS build service.
- **App review (iOS):** Apple can reject apps that are little more than a web page, and a reviewer will not have OBS. Plan a **demo mode** with sample data. QR scanning and offline pages help.
- **Licence, decide before publishing on iOS:** HymnFlow is GPL-3.0-or-later, and the GPL is widely considered incompatible with App Store terms. As copyright holder you can grant an App Store exception or license the app separately, but that needs agreement from everyone whose code is in it. This is not legal advice. Google Play and direct APK downloads do not raise the same problem.
- **Privacy:** both stores ask for a privacy statement. The app would collect nothing and talk only to your own OBS.

## Suggested plan

Effort figures are rough estimates for one developer, not commitments.

| Step | Work | Estimate |
|---|---|---|
| 0. Proof | Android build of the current remote in a `mobile/` folder; connect to a real OBS from a real phone | about 1 day |
| 1. Android app | Scan the OBS QR code, keep screen on, secure password storage, icon and splash screen, demo mode | 3 to 5 days |
| 2. Release | Closed test, store listing, privacy statement | 2 weeks or more of calendar time |
| 3. iOS | Only after the licence decision and with a Mac available | 2 to 4 days plus review |

**Go or no-go after step 0.** If the connection works cleanly, continue. If it needs fragile workarounds, stay with the web page and add a home-screen icon.

## Out of scope for the first version

Editing hymns or services, importing files, the stage view, controlling other parts of OBS, and any internet or cloud relay. The remote stays a remote on the local network.
