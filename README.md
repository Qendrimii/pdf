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
- **Split:** take out some pages, or save each page on its own.
- **Arrange pages:** move, turn or remove them.
- **Compress** by making large pictures smaller.
- Save each page as a **picture**.
- **Add or remove a password.** Removing one needs the password, and also lifts the other limits it came with.

When pages are taken out, what is on them is deleted from the new file, with their notes, form fields and bookmarks. Form fields on the pages that stay keep working. Files attached to the PDF and its tags for screen readers are left out, because they can hold words from the other pages. The PDF's own title and author stay.

While you edit, it tells you when a letter is missing from the PDF's own font, when changing a line would also change something else on the page, when part of the new text can't be seen, and where else the old text still appears. Click something that isn't text, and it says what it is.

## What it can't do

- Re-wrap a paragraph. Editing works one line at a time.
- Edit a scanned page. It is a picture, so there is no text in it. You can still add things on top.
- Fill in PDF form fields. Merging turns fields that are filled in into normal text.
- Keep bookmarks or attached files when merging.
- Keep a digital signature valid. Any change to a signed PDF breaks it.
- Change a PDF that opens without a password but doesn't allow changes. It can still be saved as pictures.

## Where your files are

In `C:\Users\<you>\KendrixPDF`: the PDFs, and `library.sqlite`, which lists them. To back everything up, stop the app and copy that folder. To use another folder, set `KENDRIX_DATA_DIR` before starting.

Older versions still contain the old text. Deleting a document removes all of its versions.

There is no login. The personal version only answers this PC, so don't put it on a network or a public address. The public version is made for that.

## Publish the public version

```
git push origin main
```

A push to `main` checks the app, builds the public version and puts it on [pdf.kendrix.org](https://pdf.kendrix.org) over SSH. The steps are in `.github/workflows/deploy.yml`. The repository needs the secrets `SSH_HOST`, `SSH_PORT`, `SSH_USER` and `SSH_PRIVATE_KEY`.

For another host, run `npm run build:public`. This fills `frontend/dist-public` with plain files that any web host can serve from the top of a domain. No PHP, database or settings are needed. To try it while developing, use `npm run dev:public`.

Files are opened and changed inside the tab, and no part of the app sends them anywhere. As a second lock, the pages tell the browser to refuse connections to other sites. That covers the pages themselves, but not the background worker that runs MuPDF. The build adds an `.htaccess` that sends the same `Content-Security-Policy` with every file and so covers the worker too, on hosts that run Apache or LiteSpeed. On other hosts, set that header yourself.

Closing or reloading the tab forgets the opened file. The host should answer unknown addresses with `404.html`; the `.htaccess` takes care of that as well. Otherwise, someone who reloads while editing sees the host's own error page.

## For development

| | |
|---|---|
| `npm test` | API and PDF engine tests |
| `npm run test:e2e` | Tests in the installed Chrome, with an empty library of their own |
| `npm run lint` | Lint and formatting, for both parts |
| `npm run format` | Formats both parts |
| `npm --prefix frontend run typecheck` | Type check |

```
frontend/          The app: React and TypeScript, built with Vite
  src/engine/      Reads and changes PDFs, with MuPDF in a web worker. Knows nothing of the screens.
  src/editor/      The editor
  src/tools/       The tools for whole PDFs, and the public home page
  src/library/     The library of the personal version, and opening files
  src/components/  Shared by the screens
  build/           Turns the public version into plain files for any web host
  e2e/             Tests in a real browser
backend/           A small Laravel API that stores documents and versions. It never changes a PDF.
scripts/           Start PHP with this project's own settings
```

A line of text is changed in three steps:

1. `editText.ts` changes the instruction that draws the line, and nothing else.
2. If the page draws it in a way that can't be followed, `redrawText.ts` lets [MuPDF](https://mupdf.com) remove the line and draws the new one in its place.
3. `session.ts` compares the page before and after. If anything else looks different, you see both and decide.

## Licence

[AGPL-3.0-or-later](LICENSE), the same as MuPDF, which does the work on the PDFs. Anyone who offers this app to others, also as a website, has to offer them its source code. The public version links to it at the bottom of the home page; change `SOURCE_CODE` in `frontend/src/mode.ts` if you publish a changed version.
