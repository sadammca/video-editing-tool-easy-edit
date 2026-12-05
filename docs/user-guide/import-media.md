# Import media

Open the **Media Library** tool and choose the import button (it accepts several files at once).

## Supported files

| Type | Extensions | Maximum size |
|------|------------|--------------|
| Images | jpg, jpeg, png, webp, gif, bmp | 200 MB |
| Video | mp4, mov, webm, mkv, avi, m4v | 20 GB |
| Audio | mp3, wav, aac, m4a, ogg, flac | 2 GB |

Each file is checked by extension, reported type and file signature before it is accepted. A file that fails is reported with a reason and is not imported. Importing the same file again is detected as a duplicate.

## What happens to your files

In the browser build, imported files are copied into the project's workspace (browser storage or your chosen folder). The original file on your disk is not changed or deleted. Removing an item from a project removes only the reference.

## Metadata

Dimensions and duration are shown where the browser can read them. Anything that cannot be determined is shown as "Not available" rather than guessed.

Playability depends on your browser: a file that the browser cannot decode will not preview.
