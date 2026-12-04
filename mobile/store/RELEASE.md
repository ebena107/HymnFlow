# Releasing HymnFlow Remote on Google Play

Nothing here has been submitted. Related drafts: [privacy policy](PRIVACY.md), [listing and declarations](LISTING.md), [tester notes](TESTERS.md).

## Decide first

1. **Licence (decided 4 December 2026).** HymnFlow is GPL-3.0-or-later, which is compatible with the Apache-2.0 AndroidX libraries, with an [additional permission](../../NOTICE.md) to combine it with Google's code scanner. 2.12.0 and earlier were GPL-2.0. This is the owner's decision, not legal advice. **Still to do before distributing:** give users of the app the licence text, the notice and a link to the source, for example in the Play listing and on an in-app screen.
2. **App ID.** `ng.com.ebena.hymnflow.remote` (chosen 4 December 2026). It cannot be changed after the first upload.
3. **Dock release.** Much of the app needs a dock newer than 2.11.1; 2.12.0 is released. **Show / Hide scripture** needs the release after 2.12.0.

## Create the upload key (once)

You do this yourself: it asks for a password. Keep the file **outside the repository**, back it up, and store the password in a password manager. Enrol in Play App Signing when you create the app, so that Google can reset a lost upload key.

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore C:\keys\hymnflow-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

The folder `C:\keys` must exist first.

An upload key you already use for another app works too: pass its file with `-Keystore` and its alias with `-Alias`. If the key's password differs from the keystore's, set `HYMNFLOW_KEY_PASSWORD` in that window as well, and remove it afterwards.

## Build the bundle

Set `version` in `mobile/package.json` (1.2.3 becomes version code 10203; every upload needs a higher one), then run from the repository root:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-21'
```

```powershell
.\mobile\scripts\release-bundle.ps1 -Keystore C:\keys\hymnflow-upload.jks
```

The script asks for the password, does not write it to disk, checks that the result is signed and prints its path: `mobile/android/app/build/outputs/bundle/release/app-release.aab`.

The release build has been tried with Android's standard debug key, not with an upload key, and the script itself has only been syntax-checked.

**A phone that has the debug build must uninstall it before installing a release build**, because the signatures differ. That removes the saved connection details.

## In Play Console (you)

- [ ] Developer account, identity checks and the agreements
- [ ] Create the app; enrol in Play App Signing
- [ ] Host the privacy policy and enter its address
- [ ] Listing, graphics, app access instructions, data safety and the other declarations
- [ ] Upload the bundle to internal testing first, install it from Play, and check QR scanning (release signing and delivery differ from the debug build)
- [ ] Closed test. Personal accounts created after 13 November 2023 need [at least 12 testers opted in for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465) before applying for production access
- [ ] Check the [target API requirement](https://developer.android.com/google/play/requirements/target-sdk) (the app targets Android 16, API 36)

## Still open

- [ ] Real-phone checks in [TESTERS.md](TESTERS.md) that have not been reported
- [ ] A phone with an older Android (the app allows Android 7); only Android 16 has been tried
- [ ] QR scanning again on a real phone: auto-zoom was turned off after the last successful scan
- [ ] Native-speaker review of the new phrases (see `doc/translation-review/`)
