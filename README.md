<p align="center">
  <img src="src/assets/logo.svg" width="128" alt="WaveGram logo" />
</p>

<h1 align="center">WaveGram</h1>

<p align="center">
  Turn audio into shareable videos in minutes.<br />
  Audiogram generator for YouTube, Shorts, Reels and TikTok.
</p>

<p align="center">
  <a href="https://github.com/heltonss/wavegram-app/releases/latest"><strong>Download WaveGram</strong></a>
  ·
  <a href="#quick-start">Quick start</a>
  ·
  <a href="CONTRIBUTING.md">For developers</a>
</p>

<p align="center">
  <img src="docs/demo.gif" width="900" alt="WaveGram demo: audio, cover image, title, logo and animated visualizer with a progress bar" />
</p>

<p align="center">
  <sub>Live preview: 16:9 audiogram with animated visualizer, title, logo and progress bar.</sub>
</p>

---

## What is an audiogram?

An audiogram is a video made from an audio clip: a background image, a title,
and a visualizer that moves with the sound. WaveGram gives you a live preview
and exports a ready-to-upload MP4 — no video editor required.

It is a desktop app for **Windows, macOS and Linux**. FFmpeg is bundled, so
there is nothing else to install.

## Download & install

Get the latest installer from the
[**releases page**](https://github.com/heltonss/wavegram-app/releases/latest).
Each release also includes a `SHA256SUMS.txt` file so you can verify your
download.

| Platform | File | Notes |
|---|---|---|
| Windows (x64) | `WaveGram-<version>-win-x64.exe` | NSIS installer. The app is not code-signed, so SmartScreen may show a warning: click **More info → Run anyway**. |
| macOS (Apple Silicon) | `WaveGram-<version>-macos-arm64.dmg` | Apple Silicon only (M1 or newer). Intel Macs are not supported in this release. The app is not notarized; see the troubleshooting section if macOS blocks it. |
| Linux (x64) | `WaveGram-<version>-linux-x64.AppImage` | Portable. Make it executable with `chmod +x` and run. |
| Linux (x64) | `WaveGram-<version>-linux-x64.deb` | Debian/Ubuntu and derivatives: `sudo apt install ./WaveGram-<version>-linux-x64.deb`. |
| Linux (x64) | `WaveGram-<version>-linux-x64.rpm` | Fedora/RHEL and derivatives: `sudo dnf install ./WaveGram-<version>-linux-x64.rpm`. |

> **Updates are manual.** WaveGram does not auto-update yet. To update, download
> the installer for the new version and install it over the current one.

### Verify your download (optional)

<details>
<summary>Show checksum commands</summary>

**Linux**

```bash
sha256sum -c SHA256SUMS.txt
```

**macOS**

```bash
shasum -a 256 WaveGram-<version>-macos-arm64.dmg
```

**Windows (PowerShell)**

```powershell
Get-FileHash .\WaveGram-<version>-win-x64.exe -Algorithm SHA256
```

Compare the output with the matching line in `SHA256SUMS.txt`.

</details>

## Quick start

1. **Open WaveGram.** The interface follows your system language (English or
   Portuguese). You can change it with the language selector in the sidebar.
2. **Add your audio.** In **1 · Audio & Trim**, choose an audio file and use
   **Start** / **End** to select the excerpt. The **Current** buttons use the
   player position, and you can preview with **Play**.
3. **Add a background and logo.** In **2 · Image & Logo**, choose an image and
   pick how it fits the frame: **cover**, **contain**, or **blur + contain**.
   A logo/watermark is optional.
4. **Add text and a progress bar.** In **3 · Text & Progress**, set the episode
   title and subtitle, then enable a progress bar if you want one.
5. **Pick a format and visualizer.** In **5 · Animation**, choose **16:9** for
   YouTube, **9:16** for Shorts/Reels/TikTok, or **1:1**. Then choose the
   visualizer style and adjust color, sensitivity, size, and position.
6. **Add subtitles (optional).** In **4 · Subtitles**, import an `.srt` file or
   generate subtitles with Whisper.
7. **Export.** In **6 · Export & Batch**, click **Export MP4**, choose where to
   save, and wait for the progress bar. You can cancel at any time.
8. **Batch export (optional).** Configure a video, click **+ Queue**, change the
   audio/settings, and repeat. Then click **Export queue** to render all jobs
   one after another.

Output is always **30 fps**:

| Format | Resolution | Best for |
|---|---|---|
| 16:9 | 1920 × 1080 | YouTube, podcasts, full episodes |
| 9:16 | 1080 × 1920 | Shorts, Reels, TikTok |
| 1:1 | 1080 × 1080 | Instagram feed, square thumbnails |

## Features

- **Five animated visualizers:** bars, wave, circle, line and dots.
- **Live preview** with the same layout used in the final render.
- **Three output formats:** 16:9, 9:16 and 1:1.
- **Background fitting:** cover, contain, or blurred background.
- **Branding:** title, subtitle, logo/watermark and progress bar.
- **Subtitles:** import `.srt`, use a Whisper-compatible API, or run Whisper
  locally.
- **Fast exports:** H.264 + AAC MP4 with automatic GPU encoder detection
  (NVIDIA NVENC, Apple VideoToolbox, Intel Quick Sync, AMD AMF) and a
  software fallback.
- **Reusable presets** for your favorite layouts.
- **Project files** (`.wavegram.json`) and a **batch export queue**.
- **English and Portuguese UI** with system-language detection.
- **Local-first:** audio, images and projects stay on your computer.

## Subtitles

### Import an `.srt` file

Click **Import .srt** and choose a subtitle file. Timestamps must match the
original audio timeline; WaveGram applies the trim offset automatically.
Subtitles are enabled as soon as they are imported.

### Whisper API

Choose **API (OpenAI / Groq)**, enter the API URL, key, model and language, then
click **Generate subtitles for trim**.

- The default URL is OpenAI's transcription endpoint. Any compatible endpoint
  that accepts `multipart/form-data` can be used.
- Audio is extracted as mono 16 kHz MP3 and split into 30-minute chunks before
  being sent to the API.
- The API key is kept in memory for the current session and is **not** written
  to project files.

### Local Whisper (CLI)

Choose **Local Whisper (CLI)** and point WaveGram to a Whisper executable.

- For OpenAI Whisper (Python), install it with `pip install -U openai-whisper`
  and use `whisper` as the binary. The model can be a name such as `base`,
  `small`, or `medium`.
- For `whisper.cpp`, use `whisper-cli` (or the full path to the binary) and
  provide the path to a `.bin` model file.
- The binary must be installed on your system; it is not bundled with WaveGram.

## Projects, presets and batch export

- **Save/open projects:** use **Save** and **Open** at the top of the sidebar.
  Projects store your settings, subtitles and absolute paths to the audio,
  background image and logo. If you move those files, WaveGram cannot find them
  when reopening the project — choose the files again or move them back.
- **Presets:** built-in presets cover YouTube, Shorts and square formats. Save
  your own layout with a name; custom presets are stored locally and can be
  deleted at any time. Presets do not overwrite the title/subtitle text.
- **Batch queue:** each queued item stores a snapshot of the current audio,
  settings and output path. Jobs run sequentially; **Cancel export** stops the
  current job and the rest of the queue.

## System requirements

- **Windows 10 or 11** (x64).
- **macOS on Apple Silicon** (M1 or newer).
- **Linux x64** with AppImage, Debian/Ubuntu (`.deb`), or Fedora/RHEL (`.rpm`)
  support. The AppImage may require FUSE 2 (`libfuse2` on Ubuntu 22.04+).
- Disk space for the output video. Long or 1080p exports can take several
  minutes depending on your CPU/GPU.
- No separate FFmpeg install is needed. An internet connection is only required
  when using the Whisper API.

## Troubleshooting

| Problem | What to do |
|---|---|
| Windows shows "Windows protected your PC" | Click **More info → Run anyway**. The installer is not code-signed. |
| macOS says the app is damaged or from an unidentified developer | Open **System Settings → Privacy & Security** and allow the app, or run `xattr -cr /Applications/WaveGram.app` in Terminal, then open it again. |
| The Linux AppImage does not start | Run `chmod +x WaveGram-<version>-linux-x64.AppImage`, then execute it. If it still fails, install FUSE 2 (`libfuse2` on Ubuntu 22.04+). |
| Export fails or is very slow | Set **Encoder** to **CPU (libx264)** in **6 · Export & Batch**. Hardware encoders depend on drivers and GPU support; CPU is the most compatible option. |
| No GPU encoder appears | WaveGram only lists encoders that actually initialize on your machine. Update your GPU drivers, or keep **Automatic** / **CPU (libx264)**. |
| "Audio not found" when opening a project | The project stores absolute paths. Move the audio back to its original location or choose the audio file again. |
| Local Whisper is not found | Make sure the binary is on your `PATH` (or provide its full path). For `whisper.cpp`, provide the `.bin` model path too. |
| Whisper API returns 401/429 | Check the API key, endpoint and quota. Long files are sent in 30-minute chunks and may consume significant quota. |
| Subtitles are out of sync after trimming | `.srt` timestamps must refer to the original audio. WaveGram offsets them automatically when exporting a trimmed clip. |
| Export progress seems stuck near the end | FFmpeg is still finishing the file. Wait for the finalizing step; if needed, cancel and try the CPU encoder. |

## Privacy

WaveGram processes audio, images and project data on your computer. It does not
include telemetry or analytics.

The only network request is made when you use **Whisper API**: the selected
audio segment is sent to the endpoint you configure. Your API key stays in
memory for the session and is not saved into project files or sent anywhere
else.

## For developers

Requirements: **Node.js 22+**.

```bash
git clone git@github.com:heltonss/wavegram-app.git
cd wavegram-app
npm install
npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the project architecture, IPC
reference, export pipeline, extension guides, packaging and release process.

## License

WaveGram is released under the [MIT License](LICENSE). You are free to use,
modify and distribute it, provided the copyright and permission notice are
included.
