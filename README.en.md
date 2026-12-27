# FrameGuard

Offline video quality checks for Windows x64 · v0.1.0

[简体中文](README.md) · [Example CSV](docs/Example.csv) · [Validation notes](docs/验证.md)

[**Download portable Windows x64**](https://github.com/ycj-a/FrameGuard/releases/download/v0.1.0/FrameGuard-0.1.0-win-x64.zip) · [MIT license](LICENSE)

Extract into a writable folder and open **FrameGuard.exe**. No Node.js installation is required. If FFmpeg and FFprobe are missing, the first launch offers to download and verify the 114 MiB FFmpeg 9.1 Essentials build from GitHub or import the same ZIP locally. Extraction uses Windows 10/11 tar.exe. Scanning works offline. This portable build is unsigned.

Developers can run `pwsh -File tools/portable.ps1` to build the public ZIP.

![FrameGuard running an offline scan](docs/studio-en.png)

## Start from the GitHub source

Install Node.js 24 and put ffmpeg.exe and ffprobe.exe on PATH. Run these commands in the project folder.

```powershell
npm install
npm start
```

To build a portable folder locally, run `pwsh -File tools/build.ps1`. The executable and shortcut below are created by the build script.

## Quick start

1. Extract the whole local ZIP, then open **FrameGuard.exe**. In the project folder, use **Start.cmd** or open `dist\FrameGuard\FrameGuard.exe`. Keep the files next to the executable in place. Switch between English and Chinese with the language button.
2. Try the 16-second demo. Select a finding to seek to its start, use the small play button for one second of pre-roll, then check it off when reviewed. The demo contains low-level test noise.
3. Drop local files or folders, or use **Add videos** and the folder button. Your first import replaces the demo. Nested folders are scanned. Duplicate paths are skipped and files are analyzed sequentially.
4. Change **Scan settings** to match the delivery spec. **Save and rescan** updates existing results. Saving alone affects new imports. **File info** shows the criteria used for the selected file.
5. **Export** saves the entire queue as printable HTML or UTF-8 CSV, including passes, failures and stopped files. Filtering only changes the view. Export before closing, clearing or rescanning to preserve review marks. Language and settings persist. The queue is session-only.

## How to read the flags

| Check | Default | Review tip |
| --- | --- | --- |
| Black | 98% of pixels near black, even for one frame | Increase the minimum duration to ignore quick transitions |
| Freeze | FFmpeg freezedetect at −60 dB for at least 1.2 s | Titles and stills may be intentional. Black intervals suppress redundant freeze flags |
| Silence | −45 dB for at least 0.6 s | A missing track is a separate finding |
| Integrated loudness | −26 to −12 LUFS | Adjust the screening range to your delivery spec |
| True peak | At least −1 dBTP | Marks a window of about 100 ms near the highest peak. A warning does not prove clipping |
| Format | Require audio, allow any size, average fps and codec | Choose explicit targets to flag mismatches |

The demo flags black at 3.000–3.375 s, freeze at 7.375–9.000 s and silence at 11.500–13.000 s. The repeated source frames start at 7 s. Compression moved the detected start by roughly 0.38 s. Measured levels are −22.4 LUFS and −4.1 dBTP. The example report marks the freeze as reviewed.

Space toggles playback. Use left/right to step approximately one frame and Shift + left/right to jump between flags. F or double-click toggles fullscreen. M toggles mute.

## Limits

Only the first non-cover video stream and first audio stream are scanned. Variable frame rate, timestamp issues and encoder delay affect seeking and event boundaries. Confirm flags manually. Unsupported playback formats use temporary H.264 previews up to 12 seconds long. Select a different position to load another section. Analysis always uses the original file. Temporary previews and thumbnails are removed on normal exit.

The app works locally without an account, external API or media upload. It does not modify the originals. Each import accepts up to 500 new local videos and visits up to 2,500 directories. Corrupt files are marked as failed. Resume restarts the interrupted file. The unsigned local build uses an older FFprobe that may fail on newer formats. Use trusted media. Recommended workspace is at least 1050 × 670 logical pixels.

## Development

Use Windows x64, Node.js 24, Electron 43.3.0 and standalone FFmpeg / FFprobe. Use the local runtime in `vendor/electron` or install the development dependencies and run `npm start`. For FFmpeg, the search order is the application bin folder, FRAMEGUARD_FFMPEG_DIR and PATH.

```powershell
node --test tests/core.test.cjs
pwsh -File tools/build.ps1
node tests/ui.cjs --dist
node tests/drop.cjs
```

The UI tests use Playwright. The build script accepts `-Runtime` and `-Bin` to select a local Electron directory and a standalone pair of media tools. Pass `-Archive` to create a local ZIP. Existing archives are preserved. See [third-party components](THIRD_PARTY.md).

The demo can be regenerated with Python, NumPy, OpenCV, Pillow and FFmpeg using `tools/demo.py`. The icon is drawn with `tools/mark.ps1`. Neither script is needed to run the desktop app.
