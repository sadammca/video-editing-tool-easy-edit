# Troubleshooting

| Problem | What to do |
|---------|------------|
| "Workspace unavailable" | Choose another folder in Settings, or allow browser storage |
| Import rejected | Check the reason shown; confirm the file type and size against [import-media.md](import-media.md) |
| Export button disabled | Read the export dialog: missing media, an empty timeline, or an unsupported format |
| WebM is greyed out | WebM export is not available in the browser; use MP4 or MOV |
| Export fails with an error | The last lines of the renderer output are shown; check the media is still available. Very large or 4K projects may run out of memory: try 720p or a shorter timeline |
| Export seems stuck | In-browser rendering is single-threaded and slow for long projects. Keep the tab open |
| A video exports without sound | The source video may have no audio track, or the clip is muted or its audio stream is disabled |
| Projects vanished | Browser storage was cleared. Restore from a backup or a folder workspace |
| "Missing media" | See [missing-media-relinking.md](missing-media-relinking.md) |
| Text looks different after export | Browser export uses the bundled Inter font |
