<p align="center">
  <img src="public/logo.svg" width="104" height="104" alt="TakTak logo" />
</p>

<h1 align="center">TakTak</h1>

<p align="center">
  <strong>Open-source, privacy-first mechanical keyboard sound simulator for Windows, macOS & Linux.</strong>
</p>

<p align="center">
  <a href="https://onursercanyilmaz.github.io/taktak/"><strong>Website & Downloads</strong></a> ·
  <a href="https://github.com/onursercanyilmaz/taktak/releases/latest"><strong>Releases</strong></a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <span>English</span>
</p>

<p align="center">
  <a href="https://github.com/onursercanyilmaz/taktak/actions/workflows/ci.yml"><img src="https://github.com/onursercanyilmaz/taktak/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-amber.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-2ea44f" alt="Platforms" />
</p>

<p align="center">
  <img src="public/preview.png" width="440" alt="TakTak desktop application preview" />
</p>

---

## Why We Built TakTak

Popular mechanical keyboard sound apps like Klack are beautifully crafted — but they are **paid** and **macOS-only**. Existing cross-platform alternatives are often bloated, outdated, or rely on artificial synthetic beeps.

**TakTak** brings crisp, real studio-recorded mechanical switch acoustics to **Windows, macOS, and Linux**:

- **Free & MIT Open Source** — no subscriptions, no accounts, no paywalls.
- **Native & Lightweight** — built with **Tauri v2 + Rust (`rodio` + `rdev`) + React**.
- **Privacy-First** — never logs, stores, or transmits what you type.
- **Works Everywhere** — runs quietly in the system tray and sounds in every app (VS Code, browsers, terminals, Discord, Notes, etc.).

## Download & Install

Grab the latest prebuilt installer from the **[Landing Page](https://onursercanyilmaz.github.io/taktak/)** or **[GitHub Releases](https://github.com/onursercanyilmaz/taktak/releases/latest)**:

| Platform | Package |
| --- | --- |
| **Windows** | `.exe` (NSIS Setup) / `.msi` |
| **macOS** | `.dmg` |
| **Linux** | `.AppImage` / `.deb` |

### Platform Notes
- **Windows:** Unsigned community build — if SmartScreen displays *"Windows protected your PC"*, click **More info → Run anyway**.
- **macOS:** Grant *Accessibility* permission in **System Settings → Privacy & Security → Accessibility** so global keystrokes can trigger sounds.
- **Linux:** X11 works out of the box (`libasound2`, `libxtst`, `libxdo`, `libxi`). On Wayland, compositor restrictions may block global key listeners outside the focused window.

## Built-in Real Switch Profiles

Every built-in pack contains **104 distinct physical key recordings** (`624` real studio-recorded keystrokes total), sliced directly from in-memory decoded PCM buffers:

| Profile | Type | Keycaps | Character |
| --- | --- | --- | --- |
| **EG Oreo** | Thocky | PBT | Deep, creamy tactile thock *(default)* |
| **Cherry MX Blue** | Clicky | PBT | Crisp click-jacket snap |
| **Cherry MX Brown** | Tactile | PBT | Balanced everyday tactile bump |
| **Cherry MX Red** | Linear | PBT | Smooth, clean linear clack |
| **Cherry MX Black** | Linear | PBT | Heavy, muted bottom-out |
| **Crystal Purple** | Tactile | PBT | Punchy, bright tactile acoustics |

## Technical Architecture

```
┌──────────────────────────────────────────────────────────┐
│                 TakTak Desktop (Tauri v2)                │
│                                                          │
│  ┌────────────────────┐      ┌────────────────────────┐  │
│  │  React 19 + TS UI  │◄────►│  Tauri IPC Commands    │  │
│  │  Switch Selector   │      │  & System Tray Menu    │  │
│  │  Live Test Arena   │      └───────────┬────────────┘  │
│  └────────────────────┘                  │               │
│                                          ▼               │
│  ┌────────────────────┐      ┌────────────────────────┐  │
│  │  rdev Global Hook  │─────►│  Rust SoundEngine      │  │
│  │  (Key Name Only)   │ mpsc │  • Parallel Preloading │  │
│  │  • Auto-repeat fix │      │  • Zero-copy PCM Slice │  │
│  │  • 600ms stale exp │      │  • Device Hot-Reconnect│  │
│  └────────────────────┘      └───────────┬────────────┘  │
│                                          ▼               │
│                              rodio::play_raw (2ms fade)  │
└──────────────────────────────────────────────────────────┘
```

### Key Engineering Details
- **Zero-Copy PCM Sprite Engine (`src-tauri/src/engine.rs`)**: Each `sound.ogg` sprite sheet is decoded once into `Arc<Vec<f32>>` in memory. Individual keystrokes play via a custom `SliceSource` (`rodio::Source`) with 2 ms edge fades directly through `OutputStreamHandle::play_raw` — avoiding per-keystroke `Sink` allocation overhead.
- **Parallel Background Preloading**: All 6 switch packs decode asynchronously on startup threads and arrive via `AudioMsg::CachePack`, so switching profiles never blocks the audio thread (0 ms switch latency).
- **Audio Device Hot-Reconnect**: Monitors the OS default output device via `cpal`. If headphones disconnect, Bluetooth sleeps, or the default speaker changes, TakTak automatically reopens `OutputStream::try_default()` instead of going silently dead.
- **Reliable Global Key Listener (`src-tauri/src/listener.rs`)**: Uses a timestamped `HashMap<Key, Instant>` (`600 ms` expiration) instead of a permanent `HashSet<Key>`, so if Windows/macOS swallows a `KeyRelease` event during `Alt+Tab` or focus loss, keys never remain muted.
- **System Tray Persistence (`src-tauri/src/lib.rs`)**: Closing the window hides TakTak to the tray with a branded icon and quick `Toggle Sound` / `Open TakTak` / `Quit` menu.

## Privacy Guarantee

TakTak **is not a keylogger**:
- No typed text, passwords, or clipboard contents are ever logged, saved to disk, or sent over the network.
- Key events are strictly mapped to an acoustic sprite key name (e.g., `KeyF`, `Space`, `Return`) solely to look up an audio slice offset.
- Zero telemetry, zero analytics, zero backend servers.

## Local Development

### Prerequisites
- Node.js `20+`
- Rust `stable`
- **Linux only:** `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libasound2-dev libxtst-dev libxdo-dev libxi-dev`

```bash
# Install frontend dependencies
npm install

# Run unit tests
npm test

# Build frontend bundle
npm run build

# Run browser preview mode (UI + Web Audio test arena)
npm run dev

# Run native cross-platform desktop app (system-wide sound)
npx tauri dev

# Build release installer for your OS
npx tauri build
```

## Sound Asset Attribution

The real mechanical keyboard recordings in `public/sounds/real/` are distributed under the MIT License from [Muneer320/klicky](https://github.com/Muneer320/klicky) (`Copyright (c) 2026 Muneer Alam and Sauhard Gupta`). See [public/sounds/real/LICENSE.md](public/sounds/real/LICENSE.md).

## License

MIT — see [LICENSE](LICENSE).
