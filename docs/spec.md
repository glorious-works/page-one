# Spec

The source of truth for behaviour. PRODUCT.md says why, DESIGN.md says how it looks.

## The first rough version

Something a child can write a whole script in and print. Build it in this order, so that stopping early still leaves something usable:

1. Reading a script
2. Writing
3. Keeping it safe
4. The PDF
5. The cast and locations pages
6. Working offline

"Rough" means fewer features and unpolished edges. It doesn't mean losing work, blocking typing or printing a broken page.

## 1. Reading a script

The document is always [Fountain](https://fountain.io/syntax) text, and the editor, scene list and PDF all read it through one parser.

- Covers title page, scene headings, action, character, dialogue, parentheticals, transitions, side-by-side dialogue (`^`), notes (`[[ ]]`), comments (`/* */`), forced elements (`.` `!` `@` `>`), centred text, page breaks, emphasis, and scene numbers (`#2A#`).
- Copes with how children type. `src/fixtures/the-last-biscuit.fountain` is a model of it: `INT.KITCHEN.DAY` and `INT. HALLWAY. DAY` are scene headings, `ROBOT  2` and `ROBOT 2 ` are the same character as `ROBOT 2`, and names can contain numbers.
- A line holding only one space counts as blank, and extra blank lines are fine. `ALL laugh` is action, because it isn't all capitals.
- A heading comes apart into inside or outside, where, and when, however it's written: `INT KITCHEN NIGHT`, `EXT BEACH AT NIGHT` and `INT. KITCHEN (NIGHT)` all have a time. `EXT. THE LONG NIGHT` doesn't, because that's a place.
- `The cat runs off`, typed straight under a speech, is dialogue, as in every Fountain app. The layout is what shows her that, and the Action button fixes it in one press.
- Anything that isn't clearly one of Fountain's marks is left alone: `!!!`, `>:(`, `#1 fan` and a `/*` or `[[` that is never closed all stay on the page and print. A title page needs a key other apps use (Title, Credit, Author, Source, Draft date, Contact, Copyright, Revision), so a script can begin "Suddenly: a bang".
- Fountain's sections (`# `), synopses (`= `), notes and comments show on the page in a quieter colour and aren't printed. A single `!` straight before a word is Fountain's mark for action, so `!wow` prints as `wow`. Lyrics (`~`) print in italics.
- Opening a file and saving it untouched gives back exactly the same text, including its line endings.

## 2. Writing

One page that lays itself out as she types. There is no separate preview. Boxes for the title and her name are at the top of the page, as on a real script, and are kept in Fountain's title page. The title page and the lists of cast and locations never show as raw text.

**Pressing Enter does the expected thing:**

| After | Enter gives |
|---|---|
| Scene heading | Action |
| Action | A new action line, ready to become anything |
| Character | Dialogue |
| Direction | Dialogue |
| Dialogue | A new line, ready to become anything |

Shift+Enter keeps going in the same block. The blank lines Fountain needs are put in for her.

- Enter on a line in capitals that reads like a name, or on a name already in the script, goes on to what they say. One ending in punctuation, or a line like THE END, stays as action.
- Enter on a name or speech she hasn't started changes her mind about it, and gives an ordinary line.
- Enter in the middle of a line splits it in two, keeping a `!` or full stop with the word before it, and at the start of one makes room above.
- Tab on an empty line starts a character name. In a speech she hasn't started, it starts a direction.

**Buttons**, which also work on the line she's already on. With the cursor inside a line, a button changes that line. At the end of a finished line it starts the next one, because that's what she means there. Two things are about the line itself even from its end: Action on something typed straight under a speech or on a name with nothing said, and Character on a line that can only be a name. Turning a line back into action gives back her own capitals.

| Button | Explained as | Does |
|---|---|---|
| Scene | Where are we? | Asks inside or outside, where, and when; writes `INT. KITCHEN - DAY`. See *Where and when* |
| Action | What happens? | Plain action line |
| Character | Who's talking? | Name in capitals as she types, with names already in the script offered |
| Direction | How do they say it? | `(whispering)` under the name |
| Together | Both at once | Puts two speeches side by side |
| Cut to | Jump to a new scene | `CUT TO:` at the right |

- Character also offers *Voice-over: heard over the scene* (V.O.) and *Off screen: nearby, but we can't see them* (O.S.).
- Typing works without the buttons: `int.` at the start of a line becomes a heading, a known name on its own line is offered as a character, and `cut to:` goes to the right when she presses Enter.
- In any list, Tab takes the first one and the list shows that it does. Enter only takes one she has moved down to, so typing `ROBOT` never turns into `ROBOT 1`.
- Two speeches at once are written one above the other, each on its own side of the page and marked *both at once*. They print side by side.
- Marks that only matter to the file (`^`, `@`, `#2A#`) are hidden or shown as what they mean.
- `(CONT'D)` appears by itself when a character carries on after an action. It is worked out for display and print, never written into the file, and never doubled if a file already has it.
- Scenes are listed down the side, numbered, and clicking one goes there. In a narrow window, or zoomed in, a **Scenes** button opens the same list, and every other button wraps rather than going out of reach. In a very small one the whole page scrolls, buttons and all.
- Undo and redo cover everything: writing, buttons, the title, the cast and the locations. One press of a button is one undo, and undoing something on another page (Script, Cast or Locations) shows that page.
- Pressing a button, or missing one, never takes the cursor out of the script.
- The browser's spellchecker is on in British English. The app itself never changes a word.

**Where and when.** The app only ever offers places she has already used and a short list of ordinary times. It never thinks of a place for her.

- An unfinished heading asks *where?* or *when?*, as an empty line asks what happens.
- After `int.` or `ext.`, places already in the script are offered, those on the same side first, then the most recent. `THE KITCHEN` and `KITCHEN` are the same place.
- After a place she has used, or a dash, or the first two letters of a time, times are offered. First is the time of the scene before, then day, night, morning, afternoon and evening, then *later* and *continuous* once there's a scene to follow, then any others she has used. Dawn, dusk, midday and midnight are offered once she starts typing them. The dash is put in for her.
- `inside the shed` and `EXTERIOR BEACH` could be headings or sentences, so the heading is only offered (`INT. THE SHED`) and Enter leaves her words alone. Something that reads as a sentence, such as `Outside it is raining`, is never offered one. None of these are taken for a character's name.
- `int: kitchen` and `INT, KITCHEN` are plainly headings, so Enter puts the full stop in. Undo or Action gives hers back.
- In the Scene window, the time starts as the one before. Inside or outside follows the place until she picks one herself: as it was last time, or outside for places that nearly always are, such as a beach or a garden.

**Built with** CodeMirror 6, with the Fountain text as its document and layout done by decorations. It adds a `<style>` tag, which the security policy allows, and turns spellcheck off unless told otherwise.

## 3. Keeping it safe

- Every change is kept in IndexedDB within a second, before any file exists.
- **Save** opens the Chromebook's own save window (`showSaveFilePicker`), suggesting the title as the file name. She picks her Google Drive folder there, so the app needs no Google login. After that, changes save to the same file by themselves. Reopening a script and pressing **Save** both check that its file is still there, even without edits.
- The status is always visible and true: *Saving…*, *Saved on this computer* or *Saved to your file*. If saving to the file fails (permission not given, file moved, Drive unavailable), it says so plainly, her work stays safe on the computer, and one button tries again.
- Choosing a file in the save window empties it, which is Chrome's doing, so whatever is chosen is always written, even if it's the file the script was already in.
- If the file has changed since it was last opened here, ask before replacing it. If she has changed the script here too, she picks which to carry on with, and the other joins the list as a script of its own, so nothing is lost either way. If the very first save failed, check the file again before retrying. Dismissing the choice or running out of space for the other version leaves both originals in place. An empty file doesn't count as a change: her words stay, and go back into it.
- Only one window writes a script at a time. Opening it in a second asks whether to use it there instead. The first window saves everything before it closes the script. If it can't, or it's in the middle of a question or a save window, it keeps the script and the second says to save and close it there first.
- The home screen lists recent scripts, with **New script** and **Open a script**. Removing one from the list asks first, and says whether a file still exists elsewhere, or that this is the only copy. A script with nothing in it isn't kept. One that can't be laid out never stops the others from showing, and can still be downloaded.
- Where the browser has no save window, Save downloads the file and Open uses an ordinary file chooser.
- If this computer won't store anything, the status says so and offers a file straight away. Once a file has every word, the status says it's only there, and she can leave as usual. Until then, leaving asks first: keep writing, save a copy, or leave without saving.

## 4. The PDF

One button makes a file. No print window, no options screen. Ctrl+P does the same, because printing the screen would only print the buttons.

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
- One blank line between everything, however many are in the file.
- Two speeches at once: 27 characters each, side by side. If they are too tall for that, one follows the other.
- **Page breaks:** a scene heading, character name or direction is never the last thing on a page. Dialogue splits only between sentences, leaving at least two lines on each side, with `(MORE)` below and `NAME (CONT'D)` above the rest. A speech over half a page long with no full stops, which happens, may split between any two lines, or it would leave most of a page empty.
- Title page: title and author, and none at all if both are empty. Anything else on a file's title page, such as an address, stays in the file and isn't printed.
- **Emoji and `♪` must print**, since she uses both. Courier Prime has neither, so any character it lacks is drawn to a canvas with the computer's own fonts and placed as a picture. That covers other alphabets too, one character at a time, so writing that runs right to left won't come out properly.
- Curly quotes, dashes and accents come out as typed.

**Built with** `pdf-lib` and `@pdf-lib/fontkit`, loaded only when the button is pressed, and page breaks worked out in a pure function that returns placed lines, so tests can check it without opening a PDF. The page and the PDF use the same TrueType files of Courier Prime (`ofl/courierprime/` in `google/fonts`), so there is one set of letters to keep and nothing can look different in print.

## 5. The cast and locations pages

Her friends act in these, so the script says who plays whom, and where to film it.

- A **Cast** view lists every character in the script automatically, with two boxes each: *Who are they?* and *Played by*.
- A **Locations** view does the same for every place: *What's it like?* and *Filmed at*. Each also says whether it's inside or outside, and which scenes are there.
- In the PDF each comes after the title page as a three-column table, sharing a page when both fit. One is left out if nothing in it is filled in. Once anything is, everyone or everywhere is in it, so a gap can be filled in with a pen.
- Each page says that what's in it goes in the PDF and the file, and suggests stage names, or a short name for a place rather than its address.
- Each is stored in the `.fountain` file as a comment (`/* */`), which other Fountain apps leave out, so it travels with the script. It has a plain layout, so it can be read and mended in any text editor.
- Renaming or removing a character or a place never silently deletes what was typed. The details stay on the page under *Not in the script now*, where one press gives them to the new name. They aren't printed.

## 6. Working offline

- Installable from Chrome, and after one visit it opens and does everything without wifi. That needs 192px and 512px PNG icons, and one that Chrome can cut to a circle.
- Installed, it opens `.fountain` files double-clicked in the Files app (`file_handlers` in the manifest).
- A new version is picked up next time the app opens, never in the middle of writing. That means once every window is closed: reloading isn't enough.

## 7. Counting uses

Only the production app at `https://glorious.works` sends events to GoatCounter. Each is a fixed event name with session tracking disabled. The browser sends no cookies or referrer. No script or writer details, page address or window title go in the count.

- `page-one-open` once when the app loads, including a reload. Moving between screens doesn't count.
- `page-one-writing` on the first change after opening a new or existing script. Moving the cursor or reading a script doesn't count. Reopening it and editing again does.
- `page-one-pdf` each time a PDF is made and handed to the browser for download, including Ctrl+P.

Nothing waits for a count. Skip offline events and never store or retry them.

## Acceptance

Automated, against the built app under its live security policy:

- The sample script parses as listed above, and every fixture survives open and save unchanged.
- Typing a short scene using only the keyboard, letters and Enter gives correct Fountain. So does making it with only the buttons.
- Reloading in the middle of a sentence brings back every character typed more than a second earlier.
- A failed save shows the failure and keeps the text, and so does a full computer. `e2e/trouble.spec.ts` tries them together.
- At 320px wide, which is a Chromebook zoomed right in, nothing goes off the side.
- The PDF of the sample has the expected pages, contains the emoji and `♪`, and no page ends on a heading or a name. Long generated scripts exercise dialogue splits.
- Whatever is typed and pressed at random, no letter is missing from the page or the print, and undoing it all gives back an empty page. The exceptions are Fountain's own marks, which have their own test.
- With the network off after a first visit, the app opens, edits and makes a PDF.
- Only the three fixed counts can leave the app's origin. Blocking them never interrupts writing or making a PDF. Local builds send none.

By hand, on the real Chromebook, because nothing else can prove it. All confirmed in December 2026:

- [x] The save window offers Google Drive, and saving there works.
- [x] Later changes reach the same Drive file without another window.
- [x] After a restart, reopening from the home screen still saves to that file.
- [x] It installs under a supervised child account.
- [x] Double-clicking a `.fountain` file in the Files app opens it in the installed app.
- [x] The PDF opens and prints, and its emoji look like the ones on the page.
- [x] Saving over the file a script is already in, on Google Drive, leaves the whole script in it.
- [x] After changing the file on another computer, opening the script here finds the change.
- [x] *Use it here instead* moves a script saved to Google Drive between two windows, with its last words.
- [x] Zoomed to 200% and 400%, the scenes, the buttons and *Make a PDF* can all be reached.

## Next, not now

Opening `.highland` files directly (each is a zip with `text.fountain` inside), earlier versions of a script, a choice of bench colours, sides for one actor, moving scenes by dragging.
