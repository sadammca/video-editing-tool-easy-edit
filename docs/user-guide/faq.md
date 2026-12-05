# FAQ

**Does Video Studio upload my files?** No. There are no accounts, cloud features or uploads in the application code.

**Where are my projects?** In browser storage (OPFS) or a folder you choose in the browser build. See [project-management.md](project-management.md).

**Can I use it offline?** Once the page and its assets are loaded, editing and export run locally. This has not been tested as an offline install.

**Which browsers work?** Tested only on Chrome on macOS. Others are untested.

**Why is there no WebM export?** The in-browser VP9 encoder crashes. MP4 and MOV work.

**Is there a desktop app?** The source exists but has not been built or tested; there is no installer.

**Why does a video with no sound export fine in the browser?** The renderer checks each video for an audio track before exporting.

**Who owns the copyright and which licence applies?** Not yet specified by the project owner; see Settings -> About and `docs/release/third-party-licenses.md`.
