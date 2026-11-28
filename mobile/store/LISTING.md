# Google Play listing and declarations (DRAFT, nothing submitted)

## Store listing

**App name** (30 characters at most): `HymnFlow Remote`

**Short description** (80 at most):

> Control hymns, services and Bible verses in OBS with HymnFlow from your phone.

**Full description:**

> HymnFlow Remote is the phone remote for HymnFlow, a free hymn and lyrics plugin for OBS Studio.
>
> YOU NEED a computer running OBS Studio with the HymnFlow dock, in a version that supports the remote, and OBS's WebSocket server switched on. Phone and computer must be on the same local network. To look around first, tap "Try the demo".
>
> • Move by verse, line and service item
> • Turn the display on or off, blank, restore, or clear in an emergency
> • Search your song library and load a song
> • Load a saved service and jump to any item
> • Look up a Bible reference, show it, and step verse by verse
> • Connect by scanning OBS's "Show Connect Info" QR code, or type the details
> • The screen stays on while you are connected
>
> Songs and Bible translations come from your own HymnFlow library; the app contains only demo samples.
>
> The connection to OBS is not encrypted. Use a network you trust and a strong OBS password.
>
> HymnFlow is not affiliated with or endorsed by the OBS Project.

State the minimum dock version in the description once that version is released.

## Graphics (in `graphics/`)

| Play Console field | File |
|---|---|
| App icon | `store-icon-512.png` |
| Feature graphic | `feature-graphic-1024x500.jpg` |
| Phone screenshots (1080 × 1920) | `phone-1-controls.jpg` to `phone-4-bible.jpg` |

The screenshots show demo mode in an Android emulator, in English. Retake them if the screens change.

## App access (instructions for the reviewer)

> No account or sign-in is needed. The app is a remote control for a plugin running on the user's own computer, so it includes a demo that works without one: on the first screen, tap **Try the demo (no OBS needed)**. All controls, song search, saved services and the Bible panel work with built-in sample content. In the demo, the Bible contains only Psalm 117. **Disconnect**, at the bottom, leaves the demo.

## Data safety form: proposed answers

Check each against the [current ML Kit disclosure](https://developers.google.com/ml-kit/android-data-disclosure) and the form's own definitions. **You are responsible for what is declared.**

| Question | Proposal | Basis |
|---|---|---|
| Does the app collect or share user data? | Yes, it collects (through the QR scanner) | ML Kit collects diagnostics and usage data |
| Data types | **App info and performance** (diagnostics); **Device or other IDs** | ML Kit's list. Check whether its feature events must also be declared as **App activity** |
| Purpose | Analytics, plus whatever the form calls diagnostics | ML Kit: "diagnostics and usage analytics" |
| Shared with third parties? | No | ML Kit says it does not transfer this data to third parties |
| Encrypted in transit? | **Confirm before answering** | ML Kit uses HTTPS. The OBS connection is unencrypted but goes only to the user's own computer; check how the form treats that |
| Can users ask for deletion? | **Your decision** | The developer holds no data |
| OBS password, address, searches | Not collected by the developer | Kept on the phone, or sent only to the user's own computer |

## Other declarations

| Item | Proposed answer |
|---|---|
| Ads | No |
| In-app purchases | No |
| Category | Tools, or Video players and editors (your choice) |
| Target audience | Adults and teenagers; not designed for children (your decision) |
| Content rating | Answer the questionnaire. The app has no user-generated or sensitive content of its own |
| Government, financial or health features | No |
| Permissions | Internet, vibrate, network state. No camera, location or storage |
| Privacy policy | The hosted copy of [PRIVACY.md](PRIVACY.md) |
