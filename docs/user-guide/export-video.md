# Export video

Open **Export** (toolbar or tool list).

1. Choose **Format**: **MP4 (H.264)** or **MOV**. **WebM is listed as not available** in the browser (the in-browser VP9 encoder crashes).
2. Choose **Resolution** (720p, 1080p, 1440p, 4K), **Aspect ratio**, **Frame rate** and **Quality** (or a custom bitrate).
3. The dialog validates the project and lists any blocking problems (for example missing media or an empty timeline).
4. Choose **Start export**. A progress bar and estimate are shown. **Cancel export** stops it and discards partial output.
5. When finished, the file downloads automatically once and a **Download** button remains. A copy is also saved to the project's Exports folder in browser storage on a best-effort basis.

## In-browser rendering

The browser renders with ffmpeg.wasm on a single thread. Keep the tab open. Measured on an Apple Silicon Mac in Chrome for a 40-second project (images, audio, text): 720p MP4 about 14 s, 1080p MP4 about 40 s, 720p MOV about 18 s. Longer timelines, higher resolutions and 4K take longer or may run out of memory; the dialog warns for 4K, over 5 minutes or very large renders.

Exports have been checked for correct duration and playback in Chrome. QuickTime Player itself has not been tested.

## Desktop

The desktop app (not yet available) would render with FFmpeg installed on your computer.
