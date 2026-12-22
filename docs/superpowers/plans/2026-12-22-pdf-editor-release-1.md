# PDF Editor, Release 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open a PDF from a local library, click a line of text, change it for real, add text, images, signatures and highlights, and save each result as a new version.

**Architecture:** MuPDF (WASM) runs in a Web Worker and does all viewing, finding, editing and saving. A framework-free `engine/` module edits the page's own drawing instructions. After every edit the worker keeps a snapshot of the whole document; undo, redo and export start from a snapshot. Laravel stores documents and versions and never edits a PDF.

**Tech Stack:** React 19, TypeScript, Vite 7, Tailwind 4, zustand, mupdf 1.28.x, Vitest, Playwright (installed Chrome); Laravel 12, PHP 8.2, SQLite, PHPUnit.

**Spec:** `docs/superpowers/specs/2026-12-22-pdf-editor-design.md`

## Global Constraints

- Laravel 12, not 13: PHP is 8.2.7. Node is 20.19.
- Do not edit the system `php.ini`. Project settings come from `backend/php/kendrix.ini` through `PHP_INI_SCAN_DIR`.
- No CDN and no outside requests. Everything works with the network off.
- API listens on `127.0.0.1` only. App opens at `http://localhost:5173`.
- Upload limit 100 MB. PDFs are accepted by content, not by file name.
- Files and database live in `KENDRIX_DATA_DIR`, by default `C:\Users\qendr\KendrixPDF`. Tests always use a temporary folder.
- Saved PDFs are a full rewrite: `saveToBuffer("garbage=4,compress")`. Never incremental.
- An earlier version file is never overwritten.
- The real invoice is never copied into the project. Tests use made-up documents.
- `.env` files are not read or committed. Commit messages describe the change only, with no AI attribution.
- Superseded code is moved (`backend-old/`, `frontend-old/`), not deleted.

## Facts found by testing (2026-12-22, copy of the real invoice)

- The order of glyphs MuPDF draws equals the order of character codes in the content streams: 39,075 of 39,075 matched over five pages. This is how a clicked letter is tied to its bytes. If the counts differ on a page, method A must decline.
- The form layer is a nested form (`TPL1`) that **every page lists but only page 1 draws**. Copying it before editing would leave the old text in the file. Copy a stream only if it is *drawn* more than once in the document; otherwise edit in place.
- Editing a label inside that form in place: 0 pixels changed elsewhere, 0 streams still holding the old label.
- A letter missing from a cut-down font is drawn with glyph 0. That is the missing-letter test.
- MuPDF's journal undo restores wrong content if the document was saved in between. **Do not use the journal.** Reopen a snapshot instead; that takes about 25 ms.

## Review Focus

1. **PDFs that store spaces as gaps, not characters** (LaTeX, InDesign). Typing a space works, words don't merge, and the font isn't swapped only because of the space. → Task 4
2. **Rotated pages and pages whose visible area doesn't start at 0,0.** Edited text and added items land where the owner put them. → Tasks 4 and 7
3. **Page content split over several streams, or leaving its coordinate system changed.** The right piece is edited, and added items aren't shifted or scaled. → Tasks 3 and 7
4. **Tagged PDFs that repeat the words in hidden "actual text".** The old words are removed there too. → Task 4
5. **Saving fails** (API stopped, disk full). The owner is told, edits stay in the editor, and Save can be tried again. → Task 9

## File Structure

```
package.json                    dev / setup / test for both parts
scripts/php.mjs                 runs php with the project's own ini
scripts/api.mjs                 prepares the data folder and database, then serves the API
backend/                        Laravel 12
  php/kendrix.ini               sqlite extensions, upload limits
  config/kendrix.php            data_dir, max_upload_kb, allowed hosts
  app/Models/{Document,Version}.php
  app/Services/VersionStore.php        writes version files, never overwrites
  app/Http/Middleware/LocalOnly.php    rejects other hosts and other sites
  app/Http/Controllers/{Document,Version}Controller.php
frontend/src/engine/            no React in here
  types.ts                      plain data shared with the UI
  contentStream.ts              bytes -> operations with byte offsets
  glyphs.ts                     operations + MuPDF glyphs -> matched glyphs
  fonts.ts                      what a font can encode, widths, closest standard font
  lines.ts                      clickable lines tied to matched glyphs
  editText.ts                   method A
  redrawText.ts                 method B
  compare.ts                    before/after check
  elsewhere.ts                  other places the old words appear
  addItems.ts                   draws added items into the page
  session.ts                    PdfSession: open, lines, edit, undo, redo, export
  worker.ts, client.ts          the same calls from the main thread
  testing/pdfs.ts               builds made-up test PDFs
frontend/src/library/           LibraryPage.tsx, api.ts
frontend/src/editor/            EditorPage, PageView, LineEditor, ItemLayer, Toolbar, store.ts
frontend/e2e/                   Playwright tests against temporary data
backend-old/, frontend-old/     superseded code
```

---

### Task 1: Repository and old code

**Files:** Create `.git`, branch `release-1-editor`; move `backend/` to `backend-old/`.

- [ ] **Step 1:** `git init -b main`. Stage everything, then `git add -f backend/dist`. Run `git status --short` and confirm that `backend/dist/**` is staged and that no `.env` and no `.claude/` file is.
- [ ] **Step 2:** Commit `Save the January 2026 version`.
- [ ] **Step 3:** `git switch -c release-1-editor`, then `git mv backend backend-old`; move the untracked `backend/.env` along with it unread. Add `!backend-old/dist/` to `.gitignore`.
- [ ] **Step 4:** Verify `git ls-files backend-old/dist` lists the same number of files as in the first commit. Commit `Move the old Node backend to backend-old`.

### Task 2: Laravel storage API

**Files:** Create everything under `backend/` above, `scripts/php.mjs`, `scripts/api.mjs`; modify `package.json`. Test: `backend/tests/Feature/{DocumentApiTest,LocalOnlyTest}.php`.

**Interfaces:** Produces, all under `/api`:

| Call | Body | Answer |
|---|---|---|
| `GET /documents` | | `[{id, name, createdAt, updatedAt, latest: Version}]`, newest first |
| `POST /uploads` | | 201, `{id}` |
| `POST /uploads/{id}?offset=N` | up to 2 MB of raw bytes | 204; 409 if `offset` isn't the size so far |
| `POST /documents` | `uploadId`, `name`, `pageCount?` | 201, one document |
| `PATCH /documents/{id}` | `name` | the document |
| `DELETE /documents/{id}` | | 204, removes every version file |
| `GET /documents/{id}/versions` | | `[Version]`, newest first |
| `POST /documents/{id}/versions` | `uploadId`, `pageCount?` | 201, `Version` |
| `GET /documents/{id}/versions/{number}/file` | | the bytes, `application/pdf` |

`Version = {number, pageCount: int|null, size, sha256, createdAt}`. `pageCount` comes from the browser and is null while a password is unknown.

- [ ] **Step 1:** Create the project with `composer create-project laravel/laravel backend "12.*" --no-scripts`, with `PHP_INI_SCAN_DIR` pointing to a folder holding `kendrix.ini` (`extension=pdo_sqlite`, `extension=sqlite3`, `upload_max_filesize=100M`, `post_max_size=105M`). Verify `node scripts/php.mjs -m` lists `pdo_sqlite`.
- [ ] **Step 2:** Write the failing tests: upload gives version 1 with the right size and sha256; a second version gives number 2 and leaves v1's bytes identical; download returns the exact bytes; a text file named `x.pdf` gives 422 and stores nothing; over 100 MB gives 422; rename; a blank name gives 422; delete removes the rows and the folder; an unknown id gives 404; `Host: evil.test` gives 403; `Origin: https://evil.test` gives 403; a request with `Host: localhost:5173` works.
- [ ] **Step 3:** Run `npm run test:api`; expect failures for missing routes.
- [ ] **Step 4:** Implement. `VersionStore::add(Document $d, UploadedFile $f, ?int $pages): Version` writes `documents/{id}/v{n}.pdf` through a temporary file and refuses if the target exists; if the database write fails, the new file is removed. `(document_id, number)` is unique.
- [ ] **Step 5:** `scripts/api.mjs` creates the data folder and `library.sqlite`, runs migrations, then serves `127.0.0.1:8000`. Check with a real 30 MB upload that the ini limits apply.
- [ ] **Step 6:** Tests pass; commit `Add the Laravel document library API`.

### Task 3: Read a page's instructions and match its glyphs

**Files:** Create `engine/{types,contentStream,glyphs}.ts`, `engine/testing/pdfs.ts`; add `mupdf`, `vitest`. Move the old editor files to `frontend-old/`.

**Interfaces:**
```ts
// contentStream.ts
interface Operation { op: string; args: Arg[]; start: number; end: number }   // byte offsets
function parseOperations(bytes: Uint8Array): Operation[]
// glyphs.ts
interface Container { stream: PDFObject; resources: PDFObject; parent: Container | null; via: Operation | null }
interface Show { container: Container; op: Operation; font: PDFObject; size: number; charSpace: number; wordSpace: number; mode: number; actualText: Operation[] }
interface Glyph { show: Show; index: number; code: number; unicode: number; gid: number; matrix: Matrix }
function readGlyphs(doc: PDFDocument, page: number): { glyphs: Glyph[]; matched: boolean }
```

- [ ] **Step 1:** `testing/pdfs.ts` builds: `twoLayer()` (values in Helvetica over a form drawn on page 1 but listed on every page, repeated placeholder on pages 1 and 2, right-aligned amount, outlined bold text), `sharedForm()` (the same form drawn on two pages), `splitContents()`, `rotated(90)`, `offsetCropBox()`, `gapSpaces()`, `tagged()`, `scan()`, `locked(password)`, `noEditPermission()`.
- [ ] **Step 2:** Failing parser tests: nested and escaped brackets, octal, hex strings with an odd digit, comments, dictionaries as arguments, inline images containing `EI` bytes, and `bytes.slice(start, end)` returning each operation's exact source.
- [ ] **Step 3:** Failing glyph tests: on every made-up PDF `matched` is true and the unicode string equals the known text; text with fill and outline is counted once; a page whose glyph counts differ gives `matched: false`.
- [ ] **Step 4:** Implement both; tests pass; commit `Match drawn letters to page instructions`.

### Task 4: Change a line exactly (method A)

**Files:** Create `engine/{fonts,lines,editText}.ts` and tests.

**Interfaces:**
```ts
type Keep = 'left' | 'center' | 'right'
interface TextLine { id: number; text: string; bbox: Rect; origin: Point; angle: number; size: number; font: string; bold: boolean; italic: boolean; serif: boolean; mono: boolean; color: string }
interface EditRequest { page: number; line: number; text: string; keep: Keep }
interface EditPreview { missing: string[]; replacementFont: string | null; impossible: string[]; offPage: boolean }
function readLines(doc: PDFDocument, page: number): LineWithGlyphs[]
function previewEdit(doc: PDFDocument, req: EditRequest): EditPreview
function editText(doc: PDFDocument, req: EditRequest): { ok: true; area: Rect } | { ok: false; reason: string }
```

Position rule, which the tests don't fully determine: treat every touched instruction as a list of codes with **target positions** along the baseline, taken from MuPDF's own glyph origins. Letters before the change shift by `-delta` (keep right), `-delta/2` (centre) or `0`; letters after it shift by `0`, `+delta/2` or `+delta`; letters outside the line shift by 0. Write a `TJ` array whose numbers move the pen to each target, and end with a number that puts the pen where it used to end. One glyph-matrix length equals 1000 `TJ` units.

- [ ] **Step 1:** Failing tests, each also asserting that no pixel outside the old and new line changes: replace a whole value; change one word in the middle; append; delete the line; `Ë ë Ç ç`; keep left, right and centre (the right edge moves less than 0.05 pt when keeping right); text that continues after the edited string stays put; a line drawn in several instructions; a label in the form that only page 1 draws (old text in 0 decompressed streams after export); a form drawn on two pages (page 2 unchanged); a letter missing from a cut-down font puts the whole line in the closest standard font and `previewEdit` reports it first; a character no standard font has is reported as `impossible`; `offPage`; editing the same line twice.
- [ ] **Step 2:** Failing tests for Review Focus: `gapSpaces()`, `rotated(90)`, `offsetCropBox()`, `tagged()`.
- [ ] **Step 3:** Implement; tests pass; commit `Change existing text in place`.

### Task 5: Check, fallback, and session

**Files:** Create `engine/{redrawText,compare,elsewhere,session}.ts` and tests.

**Interfaces:**
```ts
type OpenResult = { status: 'open'; session: PdfSession } | { status: 'password'; wrong: boolean } | { status: 'invalid' }
type Place = { where: 'page'; page: number } | { where: 'properties' } | { where: 'bookmarks' }
type EditResult =
  | { status: 'done'; method: 'exact' | 'redrawn'; font: string | null; elsewhere: Place[] }
  | { status: 'confirm'; before: Picture; after: Picture }
  | { status: 'failed'; reason: string }
class PdfSession {
  static open(bytes: Uint8Array, password?: string): OpenResult
  info(): { pages: { width: number; height: number; hasText: boolean }[]; canEdit: boolean; signed: boolean }
  render(page: number, scale: number): Picture                       // { width, height, pixels }
  lines(page: number): TextLine[]
  preview(req: EditRequest): EditPreview
  edit(req: EditRequest, acceptOtherChanges?: boolean): EditResult
  undo(): number | null                                              // page that changed
  redo(): number | null
  export(items: AddedItem[]): Uint8Array
}
```

- [ ] **Step 1:** Failing tests: `compare` reports a change outside the area and ignores one inside; when A declines, B is used; when B changes other parts, `edit` returns `confirm` and the document is untouched until accepted; when both fail the document is untouched; `elsewhere` finds the placeholder on page 2 and in the title and ignores capitals and spacing; undo then redo gives pixel-identical pages, also with an `export` in between; edits on two pages both reach the exported file; the source bytes are never changed; `locked()` asks for a password and rejects a wrong one; `noEditPermission()` gives `canEdit: false`; `scan()` gives `hasText: false`.
- [ ] **Step 2:** Implement. Undo reopens the snapshot before the edit. Snapshots are capped at 400 MB in total, dropping the oldest. Undoing the 20th edit must take under 1 second.
- [ ] **Step 3:** Tests pass; commit `Check every edit and fall back safely`.

### Task 6: Prove it in a real browser

**Files:** Create `engine/{worker,client}.ts`, `frontend/playwright.config.ts`, `frontend/e2e/engine.spec.ts`; modify `vite.config.ts` (`optimizeDeps.exclude: ['mupdf']`, ES worker, `/api` proxy to `127.0.0.1:8000`).

**Interfaces:** `openPdf(bytes, password?)` returns the `PdfSession` calls as promises.

- [ ] **Step 1:** Playwright test in installed Chrome with every non-localhost request blocked: open `twoLayer()`, change a value and a form label, export, and reopen the result.
- [ ] **Step 2:** By hand, on the temporary copy of the invoice in Chrome: address, date, right-aligned amount and a form label with method A, and one edit with method B. **If A can't edit the form layer, stop and tell the owner.**
- [ ] **Step 3:** Commit `Run the PDF engine in a web worker`.

### Task 7: Added items

**Files:** Create `engine/addItems.ts` and tests.

**Interfaces:** Coordinates are points on the displayed page, from its top-left corner.
```ts
type AddedItem = { id: string; page: number; x: number; y: number; width: number; height: number } & (
  | { kind: 'text'; text: string; size: number; color: string; font: 'Helvetica' | 'Times-Roman' | 'Courier' }
  | { kind: 'image'; data: Uint8Array }          // PNG or JPEG; signatures are transparent PNGs
  | { kind: 'highlight'; color: string })
function addItems(doc: PDFDocument, items: AddedItem[]): void
```

- [ ] **Step 1:** Failing tests: each kind lands inside its box and changes nothing outside; text can be found by search and has working `Ë`; words under a highlight stay readable; a transparent signature shows what is under it; the same on `rotated(90)`, `offsetCropBox()` and content that leaves its coordinate system changed.
- [ ] **Step 2:** Implement by wrapping existing contents in `q`/`Q` and appending a stream; tests pass; commit `Draw added text, images and highlights`.

### Task 8: Library screen

**Files:** Create `library/{LibraryPage.tsx,api.ts}`; modify `App.tsx`, `Header.tsx`. Routes: `/` library, `/documents/:id` editor, `/merge` and `/split` unchanged; Convert is removed.

- [ ] **Step 1:** Failing Playwright test: dropping a PDF opens the editor; the library lists its name, pages, version and date; Rename, Versions, Download (byte-identical original) and Delete with confirmation work; a file that isn't a PDF shows a message and adds nothing; when the API is off the screen says so.
- [ ] **Step 2:** Implement within the existing look; tests pass; commit `Add the document library screen`.

### Task 9: Editor screen

**Files:** Create `editor/*`.

**Interfaces:** `store.ts` holds `items` and one history list whose entries are `{ kind: 'text' }` or `{ kind: 'items', before, after }`, so Undo and Redo cover both in order.

- [ ] **Step 1:** Failing store tests: mixed text and item history undoes in reverse order; a new change clears redo; saving clears history.
- [ ] **Step 2:** Failing Playwright tests: click a line, type, Enter applies and Esc cancels; keep-right on an amount; missing-letter note before applying; before/after dialog; "Also on page 2" jumps there; add, move, resize and delete each item kind; edits on two pages at different zoom levels survive Save and reopening; Download is named `<name> (edited).pdf` and includes unsaved changes; Undo and Redo buttons and Ctrl+Z / Ctrl+Y; leaving with unsaved changes asks first; password prompt; view-only message; scan message; **a failed Save shows a message, keeps the edits, and works when tried again**.
- [ ] **Step 3:** Implement; tests pass; commit `Add the editor screen`.

### Task 10: Finish

- [ ] **Step 1:** Run every line of "Done means" in the spec, on the temporary copy of the invoice in Chrome, with the network off.
- [ ] **Step 2:** Full test run, type check, lint and production build all clean.
- [ ] **Step 3:** Write `README.md`: how to start it, where files are kept, what it can't do, the MuPDF licence note.
- [ ] **Step 4:** Commit, then one independent review of the whole branch; fix what it finds.

## Self-review

- Every row of the spec's "What the owner is told" table maps to Task 4, 5 or 9; saving maps to Tasks 2, 5 and 9; "Done means" to Task 10.
- The before/after pictures come from Task 5 and are shown in Task 9.
- The certificate-signature warning uses `info().signed` (Task 5) and is shown in Task 9's Save flow.
