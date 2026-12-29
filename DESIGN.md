---
name: Page One
description: Signal Matinee, the Glorious Works Signal design language for young film-makers.
colors:
  signal: "#FEC94E"
  ink: "#1E1E1E"
  cobalt: "#142A7A"
  cobalt-bright: "#3A62D0"
  tomato: "#C83C25"
  cream: "#FFF8E7"
  kraft: "#F4E8C8"
  umber: "#655D4B"
typography:
  display: { fontFamily: "League Gothic", fontSize: "clamp(5rem, 14vw, 11rem)", lineHeight: 0.86 }
  title: { fontFamily: "League Gothic", fontSize: "2.5rem", lineHeight: 1 }
  button: { fontFamily: "Barlow", fontWeight: 600, fontSize: "1.125rem" }
  body: { fontFamily: "Barlow", fontWeight: 400, fontSize: "1.125rem", lineHeight: 1.5 }
  hint: { fontFamily: "Barlow Condensed", fontWeight: 500, fontSize: "1rem" }
  script: { fontFamily: "Courier Prime", fontWeight: 400, fontSize: "1.1875rem", lineHeight: 1.5 }
rounded: { button: "14px", card: "14px", page: "6px", pill: "999px" }
---

# Signal Matinee

Signal is the Glorious Works design language: a cheerful bench under a yellow lamp, huge black condensed capitals, one tomato accent. **Signal Matinee is the same bench on a Saturday, when somebody is making a film on it.** Put next to Sundial or Until it should obviously be family, just more fun to press.

It is for a nine-year-old who writes murder mysteries, so the test is **a film set, not a nursery**. If it would embarrass a twelve-year-old, it's wrong.

## What stays the same

- The signal-yellow ground, edge to edge.
- League Gothic capitals for titles, ending in a tomato full stop. Barlow for everything else in the interface.
- The palette above. Cobalt, tomato, ink and cream only: no new colours, gradients or pastels.
- Plain British English.
- The sunburst mark, copied from the Glorious Works brand assets and never redrawn.

## What changes for this audience

**Things you press look pressable.** Signal bans hard shadows. This is the one exception: buttons and cards have a 2px ink outline and a solid 4px ink bottom edge, and pressing one sinks it onto the bench. Only things that do something get the edge, so it always means "press me".

**Bigger.** Main buttons are at least 52px tall, interface text at least 18px, hints at least 16px. In a window under 600px wide, which usually means somebody has zoomed in, buttons can go down to 44px and their text to 16px, to leave room for the page.

**Film words with plain ones beside them.** *Scene: where are we? Character: who's talking? Direction: how do they say it?* The first word teaches, the second explains.

**Small moments from a film set.** Few, quick and earned:
- A clapperboard snaps shut when a new scene is added.
- Scenes run down the side as frames of film, numbered.
- *THE END* lands like a rubber stamp when a PDF is made.

Each is under 600ms, silent, never blocks typing, and becomes a plain state change under `prefers-reduced-motion`.

## The On Air rule

Signal allows one tomato accent in a view. Here **tomato means "you are here"**: the marker beside the line being written and the matching button. The full stop in the title is the only other use. Tomato never means wrong, because nothing she writes is wrong.

## The page is the calm part

The script is a cream sheet on the yellow bench, in Courier Prime, with nothing decorative on it. Scene headings are the one strong element: cream on a cobalt strip. Character names are ink capitals, centred as they will be on the printed page. All the play is around the edge of the page, never on it.

## The icon

The first page of a script, numbered as scripts are: a League Gothic **1** and the tomato full stop, on a cream page that is also the board of a clapperboard, open and about to snap. It sits on signal yellow. In a browser tab the stick is closed and the outline goes, so that the 1 can still be read. The sunburst stays on the home screen, as the family's mark.

## Contrast, measured

| Pair | Ratio | Use |
|---|---|---|
| Ink on signal | 10.86 | Any text |
| Ink on cream | 15.74 | Any text |
| Cobalt on cream, or cream on cobalt | 12.08 | Any text |
| Cobalt on signal | 8.33 | Any text |
| Cobalt-bright on cream | 5.17 | Any text |
| Tomato on cream, or cream on tomato | 4.80 | Any text |
| Umber on cream | 6.16 | Quieter text on cream |
| Umber on signal | 4.25 | Not for body text: use ink |
| Tomato on signal | 3.31 | Large display type and shapes only |

## Don't

- Mascots, cartoon faces, comic fonts, stickers, clip art, confetti.
- "Great job!" or anything that marks her work.
- Gears, rivets and hazard stripes, which Signal rejected already.
- Browser-default form controls.
