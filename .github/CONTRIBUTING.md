# Contributing to HymnFlow

Thank you for your interest in contributing to HymnFlow! This document provides guidelines and instructions.

## Code of Conduct

Be respectful, inclusive, and professional. We're a community focused on enabling better worship experiences.

## Getting Started

### Development Setup

1. Clone the repository:
```bash
git clone https://github.com/ebena107/HymnFlow.git
cd HymnFlow
```

2. Run locally (no build step needed):
```bash
cd public
python -m http.server 8000
```

3. Open in browser:
- Dock: http://localhost:8000/obs-dock/
- Overlay: http://localhost:8000/obs-overlay/

### Reporting Bugs

1. Check [existing issues](https://github.com/ebena107/HymnFlow/issues)
2. Create a new issue with:
   - **Title**: Clear, descriptive summary
   - **Description**: What happened vs. what you expected
   - **Steps to reproduce**: Detailed steps
   - **Environment**: OBS version, browser, OS
   - **Screenshots/Videos**: If applicable

### Suggesting Features

1. Check [open issues](https://github.com/ebena107/HymnFlow/issues?q=label%3Afeature)
2. Create a new issue with:
   - **Title**: "Feature: [brief description]"
   - **Use case**: Why is this needed?
   - **Proposal**: How should it work?
   - **Examples**: Reference implementations or mockups

## Development Workflow

### Project Structure

```
public/
├── obs-dock/        ← Control panel (vanilla JS)
├── obs-overlay/     ← Display overlay (vanilla JS)
├── data/            ← Default hymn data
└── parsers/         ← File format parsers
```

### Key Technologies

- **Vanilla JavaScript** (no frameworks)
- **localStorage API** (no server/database)
- **CSS3** (animations, gradients)
- **OBS Browser API** (custom docks)

### Code Style

- Use ES6+ JavaScript
- Add comments for complex logic
- Keep functions small and focused
- Run `npm test`, then try the change in OBS before submitting
- No external dependencies

### Making Changes

1. Create a branch:
```bash
git checkout -b feature/your-feature-name
```

2. Make your changes:
   - Keep commits small and logical
   - Write descriptive commit messages
   - Test thoroughly (dock and overlay)

3. Test your changes:
   - Verify in OBS with file:// URLs
   - Test keyboard shortcuts
   - Check console for errors (F12)
   - Test with multiple hymns

4. Commit and push:
```bash
git add .
git commit -m "description of changes"
git push origin feature/your-feature-name
```

5. Create a Pull Request:
   - Clear title and description
   - Link related issues
   - Include test results
   - Request review if needed

## Automated Tests

`npm test` needs [Node.js](https://nodejs.org) 22 or newer and nothing else (no `npm install`). It runs every `tests/*.test.js`, then the browser tests in `tests/e2e`.

| Where | What it checks |
|---|---|
| `tests/*.test.js` | parsers, Bible import, translations, documentation links, security rules (CSP, no inline handlers), the SHA-256 used by the remote, and the QR code (needs PowerShell, otherwise skipped) |
| `tests/e2e/dock.e2e.test.js` | the dock in a real headless browser |
| `tests/e2e/remote.e2e.test.js` | dock, phone remote and stage view in three separate browsers, talking through the mock OBS |

**Browser.** The browser tests use an installed Chrome, Chromium or Edge. Without one they are skipped. Set `HYMNFLOW_BROWSER` to the program's path if it is somewhere unusual, and `HYMNFLOW_REQUIRE_BROWSER=1` (as CI does) to fail instead of skipping. Run a single file with `node tests/e2e/remote.e2e.test.js`.

**Harness** (`tests/e2e/harness.js`). It serves `public/` and drives the browser through the DevTools protocol. A page offers `goto`, `eval`, `waitFor` and `sleep`, and collects `errors` and `violations` (Content-Security-Policy). Assert that both are empty for new pages. Wait for a condition with `waitFor`; use `sleep` only to show that something does **not** happen.

**Mock OBS** (`tests/e2e/mock-obs.js`). A small stand-in for OBS's WebSocket server: the password handshake, custom events, and the scene and source requests behind the built-in hotkeys.

- `startMockObs({ password })` returns the port to put in the dock's settings.
- `obs.broadcast({ source: 'hymnflow', action })` sends an action as the remote or the Python script would.
- `obs.pressHotkey('HymnFlow: Next Verse')` imitates the OBS hotkey.
- `obs.requests` and `obs.scenes` show what the dock asked for.

If the dock starts using another OBS request, add it to the mock. The mock follows our understanding of OBS, so a passing test is not proof that real OBS agrees: also try such changes in OBS itself.

**Remote protocol.** The remote sends `{ source: 'hymnflow', action, ...data }` as an OBS custom event. The dock replies with `hymnflow-state` (what is on screen, the service list, the stage message and timer) and `hymnflow-reply` (Bible look-ups). Everything in a request comes from the network, so the dock must check each value, and pages must show received text with `textContent`.

## Areas for Contribution

### High Priority

- 🐛 Bug fixes (see [open issues](https://github.com/ebena107/HymnFlow/issues))
- 📚 Documentation improvements
- 🎨 UI/UX enhancements
- ⌨️ Keyboard shortcut additions

### Medium Priority

- 📥 New file format parsers (XML, MIDI, etc.)
- 🌍 Localization (translations)
- 📊 Sample hymn libraries
- 🧪 Test automation

### Lower Priority

- 🔌 OBS API integration (future)
- 🌐 Remote hymn libraries (future)
- 🎵 Music playback (future)

## Pull Request Process

1. **Update documentation** if behavior changes
2. **Test thoroughly**:
   - In OBS (both Windows and other OS if possible)
   - All keyboard shortcuts
   - Import/export if modified
3. **Follow code style** (see examples in public/)
4. **Keep commits clean** - one feature per branch
5. **Request review** - we'll provide feedback
6. **Address feedback** - respond to review comments
7. **Merge** - maintainers will merge when approved

## Documentation

When contributing code, also update:

- `README.md` - If feature is user-facing
- `.github/copilot-instructions.md` - If architecture changes
- `doc/TROUBLESHOOTING.md` - If users might encounter issues
- Code comments - For complex logic
- `doc/CHANGELOG.md` - Keep top section for unreleased changes

## Testing Checklist

Before submitting a PR:

- [ ] `npm test` passes

- [ ] Feature works in OBS dock
- [ ] Feature works in OBS overlay
- [ ] No console errors (F12)
- [ ] Keyboard shortcuts functional (if applicable)
- [ ] Works with existing hymns
- [ ] Works with imported hymns
- [ ] Works with small/large hymn counts
- [ ] localStorage usage reasonable
- [ ] Tested on Windows (minimum)

## Release Process

Releases are managed by maintainers. When your PR is merged:

1. Changes are added to `CHANGELOG.md` (unreleased section)
2. Periodically, a new version is released
3. Follow `.github/release-checklist.md`
4. GitHub Actions automatically creates release assets

## Questions?

Open an [issue](https://github.com/ebena107/HymnFlow/issues).

## License

By contributing, you agree that your contributions will be licensed under GPL-3.0-or-later with the additional permission in `NOTICE.md`, the same as the project (see `LICENSE`).

---

**Thank you for making HymnFlow better!** 🎵
