# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-13

First installable release of **WaveGram** — an audiogram generator
(audio + image + animation) for YouTube and TikTok, available for Windows,
macOS (Apple Silicon) and Linux.

### Added

- Real-time preview with five visualizer styles: bars, wave, circle, line and
  dots.
- Output formats 16:9, 9:16 and 1:1, with cover, contain or blurred
  background fitting.
- Configurable title, subtitle, background image and logo/watermark.
- Audio trimming, style presets and an optional progress bar.
- MP4 export through bundled FFmpeg, with hardware acceleration when available
  (NVENC/AMF/Quick Sync/VideoToolbox) and a software fallback.
- Subtitles from `.srt` files, a Whisper-compatible API, or a local Whisper CLI
  (`whisper`/`whisper-cli`).
- Project files (`.wavegram.json`) with save/open support, including
  rehydration of background images and logos.
- Batch export queue for multiple videos.
- English and Portuguese UI with automatic system-language detection and a
  language selector.
- Documentation in English (README, contributing guide and changelog).
- Released under the MIT License.

### Changed

- Removed the default Electron application menu for a cleaner window.

### Install

- **Windows (x64):** `WaveGram-0.1.0-win-x64.exe` — NSIS installer.
  The app is not code-signed, so SmartScreen may warn; choose
  **More info → Run anyway**.
- **macOS (Apple Silicon/arm64):** `WaveGram-0.1.0-macos-arm64.dmg` —
  Apple Silicon only (M1 or newer). Intel Macs are not supported in this
  release. The app is not notarized; if macOS reports that it is damaged, run
  `xattr -cr /Applications/WaveGram.app` in Terminal and open it again.
- **Linux (x64):** `WaveGram-0.1.0-linux-x64.AppImage` (portable; make it
  executable), `WaveGram-0.1.0-linux-x64.deb` (Debian/Ubuntu and derivatives)
  or `WaveGram-0.1.0-linux-x64.rpm` (Fedora/RHEL and derivatives).

### Notes

- There is no auto-update in this version; update manually by downloading the
  installer for the new release.
- Local subtitle transcription requires the Whisper CLI to be installed on
  your system. Without it, use `.srt` import or the API mode.
- SHA-256 checksums for all installers are available in `SHA256SUMS.txt` on the
  release page.

[Unreleased]: https://github.com/heltonss/wavegram-app/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/heltonss/wavegram-app/releases/tag/v0.1.0
