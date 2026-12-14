# Contributing to WaveGram

Thanks for your interest in improving WaveGram. This guide covers local setup,
the architecture, the export pipeline, extension points and the release
process.

By contributing, you agree that your changes are licensed under the
[MIT License](LICENSE).

## Requirements

- **Node.js 22+** and npm.
- Git.
- Optional: Python Whisper (`openai-whisper`) or `whisper.cpp` if you want to
  test local transcription.
- Optional: a GPU with a supported encoder (NVIDIA NVENC, Apple VideoToolbox,
  Intel Quick Sync, AMD AMF) to test hardware acceleration.

FFmpeg is provided by `ffmpeg-static`; you do not need to install it
separately. Packaging for a given platform is best done on that platform
(Windows NSIS, macOS DMG, Linux AppImage/DEB/RPM).

## Getting started

```bash
git clone git@github.com:heltonss/wavegram-app.git
cd wavegram-app
npm ci
npm run dev
```

`npm run dev` starts Vite on port **5173** and launches Electron with `--dev`
once the dev server is ready. Vite uses `strictPort`, so free port 5173 before
starting.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Starts Vite + Electron in development mode. |
| `npm run build` | Runs `tsc --noEmit` and builds the renderer into `dist/`. |
| `npm start` | Builds the renderer and opens the production build in Electron. |
| `npm run dist` | Builds and packages the app for the current platform. |
| `npm run dist:win` | Builds the Windows NSIS installer. |
| `npm run dist:mac` | Builds the macOS DMG (arm64). |
| `npm run dist:linux` | Builds AppImage, DEB and RPM packages. |

Packaged artifacts are written to `release/`. The Vite build output goes to
`dist/`; neither directory is committed.

## Project structure

```text
electron/                  Main process (CommonJS)
  main.cjs                 Window creation, IPC handlers, custom media protocol
  preload.cjs              contextBridge allowlist exposed as window.electronAPI
  exporter.cjs             FFmpeg process, frame writes, export lifecycle
  audioStream.cjs          Streaming PCM decode + per-frame audio analysis
  fft.cjs                  Spectrum extractor
  encoders.cjs             Hardware encoder detection and FFmpeg codec args
  subtitles.cjs            SRT parser, Whisper API and local CLI transcription
  errors.cjs               Coded errors and IPC error serialization
  strings.cjs              English/Portuguese strings for native dialogs

src/
  App.tsx                  Application state and sidebar controls
  Preview.tsx              Live canvas preview
  types.ts                 Settings types, defaults, aspect definitions
  electron.d.ts            TypeScript contract for window.electronAPI
  render/
    frame.ts               Static layers + visualizer/progress/subtitle drawing
    exportVideo.ts         Export orchestration (background, frames, IPC)
  visualizers/             bars, wave, circle, line, dots renderers
  store/presets.ts         Built-in presets + localStorage persistence
  i18n/                    UI dictionaries, locale detection, error mapping
  styles.css               Application styles

build/                     App icons for electron-builder
public/                    Static assets served by Vite
.github/workflows/         CI release workflow
```

## How it works

### Preview

`App.tsx` owns the audio element and settings. The first time playback starts,
it lazily creates an `AudioContext` with an `AnalyserNode` and connects the
audio element to it. `Preview.tsx` renders at the output resolution (for
example, 1920×1080) on every animation frame:

1. The static background (image + logo + title/subtitle) is cached in an
   offscreen canvas and only rebuilt when those inputs change.
2. Frequency data (or time-domain data for the **wave** style) is normalized
   into visualizer values.
3. `drawVisualizer`, `drawProgressBar` and `drawSubtitle` draw the dynamic
   layers on top.
4. The progress bar and subtitles use the current playback position, clamped to
   the trim range.

The preview canvas has the same pixel dimensions as the exported video, so
layout and font sizing match the final output.

### Export pipeline

1. `exportWaveGramMp4` in `src/render/exportVideo.ts` computes the animated
   region (`computeAnimatedBox`) and rasterizes the static background to PNG.
2. `export:start` writes that PNG to a temp file and spawns FFmpeg with three
   inputs: the looped background image, raw RGBA frames from stdin, and the
   source audio.
3. The main process decodes the audio to mono `f32le` PCM at 44.1 kHz in a
   streaming fashion. `audioStream.cjs` produces one analysis frame per video
   frame, with backpressure so long files (1 hour+) do not fill memory.
4. The renderer draws the visualizer, progress bar and active subtitle for each
   frame, reads the RGBA pixels and sends them to the main process.
5. `export:finish` closes FFmpeg's stdin and waits for the MP4 to be finalized.
   `export:cancel` kills the decoder/encoder and removes the partial output.
6. Output is H.264 + AAC at 30 fps with `+faststart`.

Audio can be processed in two modes:

- **Spectrum** (default): the main process computes FFT magnitudes and the
  renderer maps them to bars/points/etc.
- **Wave**: raw PCM windows are sent to the renderer and converted to a
  waveform with `pcmToWave`.

`encoders.cjs` lists an H.264 encoder only if FFmpeg can initialize it with a
small test encode, so the UI never offers a broken hardware encoder. `auto`
picks the first available hardware encoder; otherwise it falls back to
`libx264`.

### IPC surface

The preload script exposes a narrow API through `contextBridge`. To add a new
capability, add an `ipcMain.handle` in `electron/main.cjs`, expose a method in
`electron/preload.cjs`, and update `src/electron.d.ts`.

| Channel | Purpose |
|---|---|
| `export:get-encoders` | Detect available H.264 encoders. |
| `export:choose-save-path` | Native save dialog for an MP4. |
| `export:choose-folder` | Native folder picker (available for batch workflows). |
| `export:start` | Start an export and return frame count/duration/encoder. |
| `export:next-batch` | Fetch the next batch of analyzed audio frames. |
| `export:write-frame` | Write one RGBA frame to FFmpeg. |
| `export:finish` | Close the input and finish the MP4. |
| `export:cancel` | Abort the export and remove partial files. |
| `project:save` | Save `.wavegram.json` (or choose a path). |
| `project:open` | Open a project, check audio, hydrate image/logo bytes. |
| `subtitles:import-srt` | Parse an SRT file into cues. |
| `subtitles:transcribe-api` | Transcribe through a Whisper-compatible API. |
| `subtitles:transcribe-local` | Transcribe through a local Whisper CLI. |

Projects store absolute media paths. The `wavegram-media://local?path=...`
custom protocol streams local audio back into the renderer when a project is
reopened.

## Project files and persistence

A `.wavegram.json` project has `version: 1` and stores:

- audio/image/logo paths and display names;
- aspect, fit, visualizer, text, progress bar, watermark and subtitle settings;
- subtitle cues;
- trim range and preferred encoder.

API keys are not included. Image and logo paths are read when the project is
opened, so missing files are tolerated (the app reports a warning for missing
audio). There is no migration system yet; new fields should be optional and
defaulted when loading older projects.

Presets:

- Built-in presets live in `src/store/presets.ts`.
- Custom presets are stored in `localStorage` under `wavegram.presets.v1`.
- Presets intentionally do not save the title/subtitle text.

Localization:

- `src/i18n/locales/en.ts` is the source of truth for message keys.
- Add the same key to `pt-BR.ts`; the dictionaries are typed against English.
- Use `useTranslation().t('key')` in components.
- Native dialog strings live in `electron/strings.cjs`.
- Errors are codes: add the code to `electron/errors.cjs` (`KNOWN_CODES` and
  `codedError` call sites) and map it to a message key in
  `src/i18n/errors.ts`.
- The selected locale is stored under `wavegram.locale.v1`.

## Development recipes

### Add a visualizer style

1. Add the style to the `VisualizerStyle` union in `src/types.ts`.
2. Create a renderer in `src/visualizers/` with a `draw<Name>` function.
3. Register it in the `VISUALIZERS` map in `src/render/frame.ts`.
4. Add the label key to both locales and an `<option>` in the **Animation**
   section of `src/App.tsx`.
5. If the style needs time-domain data, mirror the `wave` branches in
   `src/Preview.tsx` (preview) and `src/render/exportVideo.ts` (export).
6. Verify preview and a short export.

### Add a setting

1. Extend the relevant settings interface and default in `src/types.ts`.
2. Add a control in `src/App.tsx` (usually a `Slider` or select).
3. Apply it in the preview (`Preview.tsx`/`frame.ts`) and in the export path.
4. Persist it in projects (`onSaveProject`/`onOpenProject` in `App.tsx`).
5. Include it in batch job snapshots (`BatchQueueItem` and `addToQueue`).
6. Decide whether it belongs in presets (`WaveGramPreset`/`saveCustomPreset`).

### Add an IPC method

1. Add a handler in `electron/main.cjs` and wrap it with `handleIpc` so coded
   errors survive IPC.
2. Expose a minimal wrapper in `electron/preload.cjs` — never expose raw
   `ipcRenderer`.
3. Update `src/electron.d.ts`.
4. Keep the payload structured-clone-friendly (no functions, no DOM nodes).
5. Update the IPC table above.

### Add an error message

1. Throw `codedError('myCode', detail)` in the main process (or
   `makeCodedError` in the renderer).
2. Add `myCode` to `KNOWN_CODES` in `electron/errors.cjs` if it crosses IPC.
3. Map it in `ERROR_KEY_BY_CODE` in `src/i18n/errors.ts`.
4. Add the English key to `src/i18n/locales/en.ts` and the Portuguese
   translation to `pt-BR.ts`.

## Packaging and release

The electron-builder configuration lives in `package.json`:

- Windows: NSIS, x64.
- macOS: DMG, arm64 only.
- Linux: AppImage, DEB and RPM, x64.
- `ffmpeg-static` is unpacked from the ASAR archive so the binary can execute.

Local packaging:

```bash
npm run dist:linux    # run on Linux
npm run dist:win      # run on Windows (or Wine)
npm run dist:mac      # run on macOS
```

### Automated release

`.github/workflows/release.yml` runs when a tag matching `v*.*.*` is pushed
(and can also be started manually for builds only):

1. Builds installers on Windows, macOS and Linux.
2. Generates `SHA256SUMS.txt`.
3. Extracts the matching `## [x.y.z]` section from `CHANGELOG.md` for the
   release notes.
4. Creates a **draft** GitHub release with all assets.

Release checklist:

1. Update `version` in `package.json`.
2. Add a `## [x.y.z] - YYYY-MM-DD` section to `CHANGELOG.md` (English).
3. Commit as `chore(release): vX.Y.Z`.
4. Create an annotated tag and push it:

   ```bash
   git tag -a vX.Y.Z -m "Release X.Y.Z"
   git push origin vX.Y.Z
   ```

5. Wait for CI, review the draft assets and notes, then publish.

If you need to rebuild an **unpublished** tag after adding commits, delete the
draft release, delete the tag locally and remotely, then recreate it at the new
HEAD:

```bash
gh release delete vX.Y.Z --yes
git tag -d vX.Y.Z
git push origin :refs/tags/vX.Y.Z
git tag -a vX.Y.Z -m "Release X.Y.Z"
git push origin vX.Y.Z
```

Do not move a tag that already has a published release; publish a new patch
version instead.

## Conventions

- The renderer is TypeScript/React; the main process is CommonJS.
- TypeScript is `strict`, with `noUnusedLocals` and `noUnusedParameters`.
  `npm run build` is the required gate.
- Keep the React state in `App.tsx` and pass typed props down; avoid duplicating
  settings.
- Components and drawing functions should stay functional and side-effect free
  where possible.
- Use the existing typed IPC API rather than adding generic IPC calls.
- Keep user-facing documentation and README/CONTRIBUTING text in English.
  The app UI itself is localized in English and Portuguese.
- Commit messages use conventional prefixes (`feat:`, `fix:`, `docs:`,
  `chore(release):`).
- There is no automated test suite or linter configured yet; run the build and
  the manual checklist below.

### Commit messages

**All commit messages must be written in English.** Use the Conventional
Commits format:

```text
feat: add vertical video presets
fix(ui): keep trim inputs inside the sidebar
docs: document the export pipeline
chore(release): v0.1.0
```

Keep the subject in the imperative mood and under ~72 characters. Add a body
when the change needs context.

## Manual test checklist

Before opening a PR that touches rendering or export:

- [ ] Load MP3, WAV and M4A files; play, pause, seek and trim.
- [ ] Preview all five visualizer styles in 16:9, 9:16 and 1:1.
- [ ] Test cover, contain and blur background fitting.
- [ ] Change title, subtitle, logo, progress bar, colors and positions.
- [ ] Import an SRT and confirm subtitle sync after trimming.
- [ ] Export with the CPU encoder and with a hardware encoder if available.
- [ ] Cancel an export and confirm no partial MP4 remains.
- [ ] Save and reopen a project; test with a missing audio file.
- [ ] Queue two or more exports and run the batch.
- [ ] Switch between English and Portuguese UI.

## Security notes

- Keep `contextIsolation: true` and `nodeIntegration: false`.
- Expose only the methods listed in `preload.cjs`; do not expose
  `ipcRenderer` or Node APIs to the renderer.
- Validate paths and payloads in the main process.
- FFmpeg is invoked with argument arrays (never a shell string), which avoids
  shell injection.
- Do not log API keys. They are kept in renderer state only and sent to the
  main process for the transcription request.

## Questions

Open an issue on
[GitHub](https://github.com/heltonss/wavegram-app/issues) or start a discussion
with the maintainer.
