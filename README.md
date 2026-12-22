# Kendrix PDF

Open a PDF, click words that are already in it, change them, and get a file where the old words are really gone. There are simple tools for whole PDFs too.

It comes in two versions, made from the same code:

- **Personal:** runs on your PC and keeps your PDFs, with every earlier version, in a library.
- **Public:** a website without a server. The visitor's own browser does all the work, and no file is uploaded or kept.

## Start the personal version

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

The tools for whole PDFs work on files you choose, outside the library:

- **Merge** PDFs and pictures, or turn **pictures into a PDF**.
- **Split:** take out some pages, or save each page on its own. Nothing of the other pages stays in the file.
- **Arrange pages:** move, turn or remove them.
- **Compress** by making large pictures smaller.
- Save each page as a **picture**.
- **Add or remove a password.** Removing one needs the password.

It tells you when a letter is missing from the PDF's own font, when changing a line would also change something else on the page, when part of the new text can't be seen, and where else the old text still appears. Click something that isn't text, and it says what it is.

## What it can't do

- Re-wrap a paragraph. Editing works one line at a time.
- Edit a scanned page. It is a picture, so there is no text in it. You can still add things on top.
- Fill in PDF form fields. Merging turns fields that are filled in into normal text.
- Keep bookmarks when merging.

## Where your files are

In `C:\Users\<you>\KendrixPDF`: the PDFs, and `library.sqlite`, which lists them. To back everything up, stop the app and copy that folder. To use another folder, set `KENDRIX_DATA_DIR` before starting.

Older versions still contain the old text. Deleting a document removes all of its versions.

There is no login. The personal version only answers this PC, so don't put it on a network or a public address. The public version is made for that.

## Publish the public version

```
npm run build:public
```

This fills `frontend/dist-public` with plain files that any web host can serve from the top of a domain. No PHP, database or settings are needed. To try it while developing, use `npm run dev:public`.

The pages tell the browser to refuse background connections to any other site. Opened files live in the tab, and closing or reloading it forgets them.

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

## Licence

[AGPL-3.0-or-later](LICENSE), the same as MuPDF, which does the work on the PDFs. Anyone who offers this app to others, also as a website, has to offer them its source code. The public version links to it at the bottom of the home page; change `SOURCE_CODE` in `frontend/src/mode.ts` if you publish a changed version.
