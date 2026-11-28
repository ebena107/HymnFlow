# HymnFlow Remote: privacy policy (DRAFT, not published)

> Before publishing: fill in the parts in [brackets], check the facts against the version you ship and against Google's [current ML Kit disclosure](https://developers.google.com/ml-kit/android-data-disclosure), and host it at a public web address. This draft is not legal advice.

**Effective date:** [date]
**Developer:** [name]
**Contact:** [contact address for privacy questions]

HymnFlow Remote is a remote control for the HymnFlow plugin running in OBS Studio on your own computer. It has no account, no advertising and no server run by the developer. The developer does not receive your data.

## What stays on your phone

| Data | Why | Where |
|---|---|---|
| The computer's address and port | To connect again | The app's storage, only if **Remember on this device** is ticked (the port is kept either way) |
| The OBS WebSocket password | To connect again | Encrypted with a key held in the Android Keystore, only if **Remember on this device** is ticked |
| Your language choice, if you set one | To show the app in that language | The app's storage |

The app is excluded from Android backups. To delete this data, untick **Remember on this device** and connect once, clear the app's storage in Android settings, or uninstall the app.

## What the app sends to your computer

It talks to OBS on the address you enter or scan: button presses, search words and Bible references. It receives what HymnFlow is showing, and the matching songs, services and verses. The password itself is not sent; OBS's sign-in sends a value calculated from it.

**This connection is not encrypted**, because OBS's WebSocket server does not offer encryption. Other people on the same network may be able to see what passes over it. Use a network you trust and a strong OBS password, and do not make OBS's port reachable from the internet.

## The QR code scanner

**Scan OBS QR code** uses Google's code scanner, part of Google Play services. HymnFlow Remote does not request camera permission and receives only the text of the code you scan. That text contains your OBS password.

The scanner is a Google ML Kit component. Google states that ML Kit collects the following for diagnostics and usage analytics, encrypts it in transit and does not transfer it to third parties:

- device information, such as manufacturer, model and operating system version
- application information, such as the app's package name and version
- device or other identifiers, including per-installation identifiers
- performance measurements, API settings, input and output size, feature version, event types and error codes

See [Google's ML Kit disclosure](https://developers.google.com/ml-kit/android-data-disclosure) and [Google's privacy policy](https://policies.google.com/privacy). The app does not turn on the scanner's auto-zoom option. If you do not use the scanner, you can type the address and password instead. Google Play services may fetch the scanner component when the app is installed.

## Demo mode

The demo uses sample content built into the app. It connects to nothing.

## Changes

Changes to this policy will be published at this address with a new effective date.
