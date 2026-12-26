# Spec

The source of truth for behaviour. PRODUCT.md says why, DESIGN.md says how it looks.

## The first rough version

Something a child can write a whole script in and print. Build it in this order, so that stopping early still leaves something usable:

1. Reading a script
2. Writing
3. Keeping it safe
4. The PDF
5. The cast page
6. Working offline

"Rough" means fewer features and unpolished edges. It doesn't mean losing work, blocking typing or printing a broken page.

## 1. Reading a script

The document is always [Fountain](https://fountain.io/syntax) text, and the editor, scene list and PDF all read it through one parser.

- Covers title page, scene headings, action, character, dialogue, parentheticals, transitions, side-by-side dialogue (`^`), notes (`[[ ]]`), comments (`/* */`), forced elements (`.` `!` `@` `>`), centred text, page breaks, emphasis, and scene numbers (`#2A#`).
- Copes with how children type. `src/fixtures/the-last-biscuit.fountain` is a model of it: `INT.KITCHEN.DAY` and `INT. HALLWAY. DAY` are scene headings, `ROBOT  2` and `ROBOT 2 ` are the same character as `ROBOT 2`, and names can contain numbers.
- A line holding only one space counts as blank, and extra blank lines are fine. `ALL laugh` is action, because it isn't all capitals.
- `The cat runs off`, typed straight under a speech, is dialogue, as in every Fountain app. The layout is what shows her that, and the Action button fixes it in one press.
- Opening a file and saving it untouched gives back exactly the same text.

## 2. Writing

One page that lays itself out as she types. There is no separate preview.

**Pressing Enter does the expected thing:**

| After | Enter gives |
|---|---|
| Scene heading | Action |
| Action | A new action line, ready to become anything |
| Character | Dialogue |
| Direction | Dialogue |
| Dialogue | A new line, ready to become anything |

Shift+Enter keeps going in the same block. The blank lines Fountain needs are put in for her. Tab on an empty line starts a character name.

**Buttons**, which also work on the line she's already on:

| Button | Explained as | Does |
|---|---|---|
| Scene | Where are we? | Asks inside or outside, where, and when; writes `INT. KITCHEN - DAY` |
| Action | What happens? | Plain action line |
| Character | Who's talking? | Name in capitals as she types, with names already in the script offered |
| Direction | How do they say it? | `(whispering)` under the name |
| Together | Both at once | Puts two speeches side by side |
| Cut to | Jump to a new scene | `CUT TO:` at the right |

- Character also offers *Voice-over: heard over the scene* (V.O.) and *Off screen: nearby, but we can't see them* (O.S.).
- Typing works without the buttons: `int.` at the start of a line becomes a heading, a known name on its own line is offered as a character.
- Marks that only matter to the file (`^`, `@`, `#2A#`) are hidden or shown as what they mean.
- `(CONT'D)` appears by itself when a character carries on after an action. It is worked out for display and print, never written into the file, and never doubled if a file already has it.
- Scenes are listed down the side, numbered, and clicking one goes there.
- Undo and redo cover everything, buttons included.
- The browser's spellchecker is on in British English. The app itself never changes a word.

**Suggested approach:** CodeMirror 6, with the Fountain text as its document and layout done by decorations. It copes with long scripts and gives undo and name suggestions. It adds a `<style>` tag, which the security policy allows, and turns spellcheck off unless told otherwise.

## 3. Keeping it safe

- Every change is kept in IndexedDB within a second, before any file exists.
- **Save** opens the Chromebook's own save window (`showSaveFilePicker`), suggesting the title as the file name. She picks her Google Drive folder there, so the app needs no Google login. After that, changes save to the same file by themselves.
- The status is always visible and true: *Saved on this computer* or *Saved to your file*. If saving to the file fails (permission not given, file moved, Drive unavailable), it says so plainly, her work stays safe on the computer, and one button tries again.
- If the file has changed since it was last opened here, ask before replacing it.
- The home screen lists recent scripts, with **New script** and **Open a script**. Removing one from the list asks first, and says whether a file still exists elsewhere.
- Where the browser has no save window, Save downloads the file and Open uses an ordinary file chooser.

## 4. The PDF

One button makes a file. No print window, no options screen.

- **Page:** A4, Courier Prime 12pt, 10 characters and 6 lines to the inch.

| Element | From the left edge | Longest line |
|---|---|---|
| Action and scene headings | 1.5in | 57 characters |
| Dialogue | 2.5in | 35 |
| Direction | 3.1in | 25 |
| Character | 3.7in | 38 |
| Transition | Right-aligned, 1in from the right edge | |

- 1in top and bottom. Page numbers top right with a full stop, starting from 2 on the second page of script. Title and cast pages have no number.
- Scenes are numbered in both margins, following any numbers already in the file.
- **Page breaks:** a scene heading, character name or direction is never the last thing on a page. Dialogue splits only between sentences, leaving at least two lines on each side, with `(MORE)` below and `NAME (CONT'D)` above the rest.
- Title page: title and author. Notes and comments are left out.
- **Emoji and `♪` must print**, since she uses both. Courier Prime has neither, and a PDF library will usually throw on them. Suggested approach: draw any character the font lacks to a canvas with the computer's own fonts and place it as an image.
- Curly quotes, dashes and accents come out as typed.

**Suggested approach:** `pdf-lib` with `@pdf-lib/fontkit`, loaded only when the button is pressed, and page breaks worked out in a pure function that returns positioned lines, so tests can check it without opening a PDF. The page needs the WOFF2 (`@fontsource/courier-prime`), but embedding needs the TrueType files: `ofl/courierprime/` in `google/fonts` on GitHub, with the licence text.

## 5. The cast page

Her friends act in these, so the script says who plays whom.

- A **Cast** view lists every character in the script automatically, with two boxes each: *Who are they?* and *Played by*.
- In the PDF it comes after the title page as a three-column table. It is left out if nothing is filled in.
- It is stored in the `.fountain` file as a comment (`/* */`), which other Fountain apps leave out, so it travels with the script. Renaming or removing a character never silently deletes what was typed.

## 6. Working offline

- Installable from Chrome, and after one visit it opens and does everything without wifi. That needs 192px and 512px PNG icons as well as the SVG.
- Installed, it opens `.fountain` files double-clicked in the Files app (`file_handlers` in the manifest).
- A new version is picked up next time the app opens, never in the middle of writing.

## Acceptance

Automated, against the built app under its live security policy:

- The sample script parses as listed above, and every fixture survives open and save unchanged.
- Typing a short scene using only the keyboard, letters and Enter gives correct Fountain. So does making it with only the buttons.
- Reloading in the middle of a sentence brings back every character typed more than a second earlier.
- A failed save shows the failure and keeps the text.
- The PDF of the sample has the expected pages, contains the emoji and `♪`, and no page ends on a heading or a name. A long generated script exercises dialogue splits.
- With the network off after a first visit, the app opens, edits and makes a PDF.
- No request leaves the app's own address.

By hand, on the real Chromebook, because nothing else can prove it:

- [ ] The save window offers Google Drive, and saving there works.
- [ ] Later changes reach the same Drive file without another window.
- [ ] After a restart, reopening from the home screen still saves to that file.
- [ ] It installs under a supervised child account.
- [ ] The PDF opens and prints.

If saving to Drive fails that test, the fallback is the Google Drive API with the `drive.file` scope, which needs a Google Cloud project and a parent's permission. Don't build it before then.

## Next, not now

Opening `.highland` files directly (each is a zip with `text.fountain` inside), earlier versions of a script, a choice of bench colours, sides for one actor, moving scenes by dragging.
