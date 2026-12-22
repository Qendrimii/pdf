# Kendrix PDF

A PDF editor for one person, running on this PC. Open a PDF, click words that are already in it, change them, and save a file where the old words are really gone.

## Start it

First time only (needs Node 20.19+, PHP 8.2+ and Composer):

```
npm run setup
```

Every time:

```
npm run dev
```

Then open <http://localhost:5173>. Close the window or press Ctrl+C to stop.

## What it does

- **Change text:** click a line, type, press Enter. The font, size, colour and position stay the same.
- **Keep the right edge** for amounts in a column, or the centre.
- **Add** text, pictures, a signature and highlights.
- **Save** adds a new version. The original and every earlier version stay, under *Versions* in the library.
- **Download** gives you the file as it is on screen, including changes you haven't saved.
- **Merge** and **Split** work on files you choose, outside the library.

It tells you when a letter is missing from the PDF's own font, when changing a line would also change something else on the page, when part of the new text can't be seen, and where else the old text still appears. Click something that isn't text, and it says what it is.

## What it can't do

- Re-wrap a paragraph. Editing works one line at a time.
- Edit a scanned page. It is a picture, so there is no text in it. You can still add things on top.
- Fill in PDF form fields.

## Where your files are

In `C:\Users\<you>\KendrixPDF`: the PDFs, and `library.sqlite`, which lists them. To back everything up, stop the app and copy that folder. To use another folder, set `KENDRIX_DATA_DIR` before starting.

Older versions still contain the old text. Deleting a document removes all of its versions.

There is no login. The app only answers this PC, so don't put it on a network or a public address as it is.

## For development

| | |
|---|---|
| `npm test` | API and PDF engine tests |
| `npm run test:e2e` | Tests in the installed Chrome, with an empty library of their own |
| `npm --prefix frontend run typecheck` | Type check |
| `npm --prefix frontend run lint` | Lint |

- `frontend/src/engine` edits the PDFs, with [MuPDF](https://mupdf.com) in a web worker. `editText.ts` changes the instruction that draws a line; `redrawText.ts` is the fallback; `session.ts` checks every edit by comparing the page before and after.
- `backend` is a small Laravel API that stores documents and versions. It never changes a PDF.
- `backend-old` and `frontend-old` are the parts of the January 2026 version that this one replaced.
- The design is in `docs/superpowers/specs`.

## Licence of MuPDF

MuPDF is free under the AGPL. That is fine for your own use. If other people use this app over a network, you have to offer them its source code or buy a licence from Artifex.
