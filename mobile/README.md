# HymnFlow Remote for Android

A [Capacitor](https://capacitorjs.com/) wrapper around the phone remote. It connects straight to OBS (obs-websocket, port 4455), so `start-remote` is not needed. Background: [doc/MOBILE_REMOTE_APP.md](../doc/MOBILE_REMOTE_APP.md).

Not published anywhere. Preparing for Google Play: [store/RELEASE.md](store/RELEASE.md) covers the open decisions, signing and the Play Console steps. No iOS.

## What the app adds to the browser remote

| Feature | How |
|---|---|
| **Scan OBS QR code** | Reads OBS's **Show Connect Info** code and fills in the address, port and password, then connects. It uses Google's code scanner, so the app asks for no camera permission, but the phone needs Google Play services |
| Screen stays on | While connected only; **Disconnect** lets the screen sleep again |
| Password storage | Encrypted with a key held in the Android Keystore. A password saved by the first build is moved there automatically |
| Button buzz | The app has the `VIBRATE` permission |
| **Try the demo** | Sample content in `public/remote/demo.js`, for trying the app (or reviewing it) without OBS. It connects to nothing |

These live in `android/app/src/main/java/ng/com/ebena/hymnflow/remote/HymnFlowNativePlugin.java`. `public/remote/remote.js` uses them only when that plugin exists, so the browser remote is unchanged by them.

Songs, saved services and Bible verse stepping are part of the remote itself. They need the **dock from the same version**: update the dock files OBS loads, then reload the dock.

## One source for the web files

`public/remote` and `public/i18n` are the only source. `scripts/copy-web.js` copies `remote/` and the `.js` files of `i18n/` into `mobile/www/` without changing them, and adds a small `www/index.html` that redirects to `remote/index.html`. `www/` is generated and not committed. Never edit it, or the copy under `android/app/src/main/assets/public`. The script stops the build if the remote page starts loading a file that was not copied.

## What you need

| Tool | Version used for this proof |
|---|---|
| Node.js | 24 (Capacitor 8 needs 22 or newer) |
| JDK | 21. `JAVA_HOME` must point to it |
| Android SDK | Platform 36 and its build tools. `ANDROID_HOME` must point to the SDK |

The first build needs internet access. npm fetches Capacitor 8.6.3, and Gradle fetches Gradle 8.14.3, the Android Gradle plugin 8.13.0, the AndroidX libraries and Google's code scanner (`play-services-code-scanner` 16.1.0).

## Build the debug APK

Run these in PowerShell, starting at the repository root. Change the JDK path to match your PC. The `JAVA_HOME` line affects only the current window.

```powershell
cd mobile
```

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
```

```powershell
npm ci
```

```powershell
npm run apk
```

`npm run apk` copies the web files, runs `cap sync android`, then runs `gradlew assembleDebug`. The APK is written to `mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Run it again after any change in `public/remote` or `public/i18n`.

## Version and release builds

The version comes from `version` in `package.json` (1.0.0 becomes version code 10000). `scripts/release-bundle.ps1` builds the signed bundle; see [store/RELEASE.md](store/RELEASE.md).

## Icon, splash screen and store graphics

A music note over two lines of lyrics. The same script draws the store icon and feature graphic in `store/graphics/`. The shapes are defined in `scripts/make-icons.js`; after changing them, run this from `mobile/` (it needs Chrome or Edge), then build again:

```powershell
node scripts/make-icons.js
```

Android 12 and newer show the app icon on a dark background while starting; older versions show the generated `splash.png` files.

## Network settings, and why

| Setting | Where | Reason |
|---|---|---|
| `android:usesCleartextTraffic="true"` | `android/app/src/main/AndroidManifest.xml` | Android blocks unencrypted traffic by default, and OBS only offers `ws://`. A network security config cannot be limited to LAN address ranges, so this applies to the whole app. |
| `server.androidScheme: "http"` | `capacitor.config.json` | The app's page is then `http://localhost`, so `ws://` is not mixed content. The default `https` scheme would also need `android.allowMixedContent`. Android still treats `http://localhost` as a secure page. |
| `android:allowBackup="false"` | Manifest | The remembered OBS password stays out of device backups. |
| `loggingBehavior: "none"` | `capacitor.config.json` | Capacitor would otherwise write what the page passes to native code, including the password, to the Android log in debug builds. |

The Content-Security-Policy in `public/remote/index.html` still applies: the page loads only its own files and may connect only over `ws:` / `wss:`.

**Choose the scheme before giving the app to anyone.** Changing it changes the page's origin, so phones lose the saved address and password.

## Test results

### Release preparation (27 November 2026)

`gradlew --offline bundleRelease assembleRelease` succeeded. With Android's standard debug key standing in for an upload key, the bundle passed `jarsigner -verify`; the release APK was not debuggable, targeted API 36, asked for no camera permission and ran in the Android 16 emulator, where **Try the demo** opened. Those test-signed files were deleted. Auto-zoom is now off in the QR scanner, and **QR scanning has not been repeated on a real phone since**.

### App features and new remote buttons (27 November 2026)

In the Android 16 emulator against the fake OBS: the address box starts empty; the app connects with the password and reconnects by itself after a restart; the password is not in web storage, is not saved as plain text and does not appear in the Android log; a password saved by the first build is moved and still works; turning **Remember** off removes it; the screen is held on only while connected; **Scan OBS QR code** opens Google's scanner screen. An attached WebView debugger holds the screen on by itself, so the screen checks were made with it detached.

**Scanning a real QR code has not been tested** (the emulator has no code to point at); the parsing of the code's text has unit tests. Bible verse stepping and saved services are covered by the browser tests in `tests/e2e/remote.e2e.test.js`. 
On the real phone and OBS, the user then reported that **QR scanning**, **song search** and **Bible verse buttons** work. The last two first failed because OBS had loaded the dock 39 seconds before the new dock files were written; they worked after OBS was restarted. Saved services, the screen staying on and the new password storage have not been reported on from the real phone.

### First proof

Run on 26 November 2026 in an Android 16 emulator (WebView 133), against the fake OBS server in `tests/e2e/mock-obs.js` with password authentication, at the emulator's address for the host PC (`10.0.2.2`).

| Build | Result |
|---|---|
| **As committed** (`http` scheme, cleartext allowed) | Connected. Showed the broadcast state, delivered `sync` and `next_verse`, and was connected again after being sent to the background with its socket dropped. No console messages |
| `https` scheme, cleartext allowed | Blocked: `Mixed Content ... this endpoint must be available over WSS` |
| `https` scheme, cleartext allowed, `allowMixedContent` | Connected, with deprecation warnings |
| `http` scheme, cleartext **not** allowed | Blocked: `net::ERR_CLEARTEXT_NOT_PERMITTED` |

### Real phone and real OBS

On 27 November 2026 the app on a V2318 phone (Android 16) connected to OBS 33.0.3 on a Windows 11 PC; the user reported the success, and the PC showed an established connection to port 4455 from another device. It connected after the PC's current address was used and the Windows Firewall rule in step 4 below was added; which of the two had been blocking it was not isolated.

The user also reported that the app reconnects and that its buttons change what OBS shows.

Those results were with a running OBS that did not require a password. After authentication was turned on, the user reported that the app asked for the password, and a check showed that OBS now required one. The user then reported that, with the password entered, the app showed **Connected**.

**Not yet confirmed:** the wrong-password message with a real OBS, the other items in the checklist below (phone lock, network off and on, screen staying on, Back button), and Android versions other than 16 (the build allows Android 7 and newer).

## Test with a real phone and a real OBS

1. On the PC, open OBS → **Tools → WebSocket Server Settings**. Enable the server and authentication. **Show Connect Info** shows the PC's address, the port and the password. Do not show that window on stream.
2. Set up HymnFlow's dock in OBS as usual and load a hymn.
3. Put the phone on the same network as the PC. Guest Wi-Fi often stops devices from reaching each other.
4. Windows Firewall may block the phone without asking. With authentication on, you can allow the port by running this in PowerShell as Administrator. It applies to networks marked Private and to devices on the local subnet:

```powershell
New-NetFirewallRule -DisplayName 'OBS WebSocket (HymnFlow)' -Direction Inbound -Protocol TCP -LocalPort 4455 -Action Allow -Profile Private -RemoteAddress LocalSubnet
```

   To check the route, open `http://<PC address>:4455` in the phone's browser: a quick reply, even an error, means the phone can probably reach OBS. The PC's address can change when it rejoins a network.
5. Install the APK. Either copy it to the phone, open it and allow installing from that source, or turn on USB debugging and run this from the `mobile` folder:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
```

6. Open **HymnFlow Remote**. Tap **Scan OBS QR code** and point the phone at **Show Connect Info**, or type the address and password and tap **Connect**. If OBS shows an address the phone cannot reach (a PC can have several), choose the right one in that window or type it.

Check and note:

- [ ] The status shows **Connected**
- [ ] The current hymn appears, and the verse, line, Display and Clear buttons change what OBS shows
- [ ] A wrong password gives the wrong-password message
- [ ] After closing and reopening the app, it connects by itself
- [ ] After locking the phone for a few minutes, it reconnects
- [ ] After turning Wi-Fi off and on, it reconnects
- [ ] The screen stays on while connected, and sleeps normally after **Disconnect**
- [ ] **Scan OBS QR code** fills in the details and connects
- [ ] **Songs**: a search finds a song and tapping it loads it
- [ ] **Service**: a saved service loads, and tapping an item shows it
- [ ] **Bible**: after **Show on screen**, **Verse ▶** carries on past the last verse shown
- [ ] **Scripture overlay**: with the separate overlay in use, **Hide scripture** and **Show scripture** leave the hymn alone
- [ ] The phone's Back button does nothing surprising

Note the phone model and Android version too.

## Not done yet

- Anything in Play Console, and the decisions listed in [store/RELEASE.md](store/RELEASE.md).
