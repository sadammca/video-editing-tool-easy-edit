# Video trimming

Import a video, add it to the timeline and open **Trim & Duration** (the Properties panel shows the video inspector).

Controls for the selected video clip:

- **Start time (source in)** and **End time (source out)** with exact timecode fields and one-frame step buttons
- **Selected duration** and **Original duration**
- **Playback speed**
- **Split** the clip at the playhead; **remove** or **keep** a section (**Section start / Section end**)
- **Volume**, **Mute clip**, **Audio stream enabled**, **Visible**
- **Scale**, **Position X / Y**, **Rotation**, **Fit mode**

Trimming is non-destructive: the source file is never modified, and the trim is saved with the project.

Limits

- Videos without an audio track export correctly in the browser (the renderer detects this). The desktop renderer does not handle this yet (see known limitations).
- Frame rate and codec details may show "Not available" in the browser.
