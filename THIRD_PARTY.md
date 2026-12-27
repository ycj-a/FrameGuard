# Local build components

This build is for local evaluation. The source repository excludes third-party binaries and portable builds. No project license has been selected.

- Electron 43.3.0 for Windows x64 came from the existing Electron cache on this PC. The original runtime license is in `LICENSE` next to the executable. Chromium notices are in `LICENSES.chromium.html`.
- FFmpeg 7.1 essentials build and FFprobe 4.0.2 were copied from the existing tools on this PC. Their own license messages are saved in `resources/app/bin/ffmpeg-LICENSE.txt` and `resources/app/bin/ffprobe-LICENSE.txt`. Both identify themselves as GPL v3 or later. The application runs them as separate local processes.
- The sample film and test signal were generated for this project. The sample generator uses NumPy, Pillow and OpenCV during development. UI tests use Playwright.
- Before any public release, select a project license and review dependencies, security updates, binary provenance, media codec rights and redistribution requirements. The local ZIP does not include corresponding upstream source archives.
