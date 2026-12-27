# FrameGuard dependencies

FrameGuard code, artwork, original demo and documentation are provided under the [MIT license](LICENSE). Third-party components retain their own licenses.

- The Windows portable release includes Electron 43.3.0 x64. See LICENSE.electron.txt and LICENSES.chromium.html in the ZIP. [Electron source](https://github.com/electron/electron/tree/v43.3.0).
- The public ZIP excludes standalone FFmpeg and FFprobe. FrameGuard launches them as separate local processes. If absent, the user may obtain [Gyan's FFmpeg 9.1 Essentials build](https://github.com/GyanD/codexffmpeg/releases/tag/9.1) from the upstream project or supply its ZIP locally. See the upstream license and notices in that archive. SHA-256 for ffmpeg-9.1-essentials_build.zip is b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd.
- The local tools/build.ps1 script copies your existing FFmpeg tools for personal use. For the public portable build use tools/portable.ps1.
- Playwright is used for testing. Python, Pillow, NumPy and OpenCV are used to regenerate the sample. These development dependencies are not bundled.
