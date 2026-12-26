import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import regular from "../assets/fonts/CourierPrime-Regular.ttf?url";
import bold from "../assets/fonts/CourierPrime-Bold.ttf?url";
import italic from "../assets/fonts/CourierPrime-Italic.ttf?url";
import boldItalic from "../assets/fonts/CourierPrime-BoldItalic.ttf?url";
import { COLUMN, FONT_SIZE, INCH, LINE, PAGE, RIGHT, type Page } from "./paginate";
import { plainGlyphs, widthOf, type Glyph } from "./text";

export interface PdfDetails {
  title: string;
  author: string;
  /** The app that made it. */
  creator: string;
}

const FONTS = { regular, bold, italic, boldItalic };
const styleOf = ({ bold, italic }: Glyph): keyof typeof FONTS =>
  bold ? (italic ? "boldItalic" : "bold") : italic ? "italic" : "regular";

/** From the top of a line down to the line its letters stand on, in points. */
const BASELINE = 9;
/** How far below that line letters like g and y can reach. */
const DESCENT = 3;

/** Draws pages that have already been worked out. Every character is printed one way or another. */
export async function render(pages: readonly Page[], details: PdfDetails): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  if (details.title) pdf.setTitle(details.title, { showInWindowTitleBar: true });
  if (details.author) pdf.setAuthor(details.author);
  pdf.setCreator(details.creator);
  pdf.setLanguage("en-GB");

  const fonts = await embedFonts(pdf, pages);
  const pictures = new Map<string, PDFImage>();

  for (const { lines, number, rules = [] } of pages) {
    const sheet = pdf.addPage([PAGE.width, PAGE.height]);
    const drawLine = async (glyphs: readonly Glyph[], x: number, y: number) => {
      for (const piece of piecesOf(glyphs, fonts)) {
        const left = x + piece.column * COLUMN;
        if (piece.font) sheet.drawText(piece.text, { x: left, y, size: FONT_SIZE, font: piece.font });
        else await drawPicture(piece.glyph, left, y);
      }
      underline(sheet, glyphs, x, y);
    };
    const drawPicture = async (glyph: Glyph, x: number, y: number) => {
      const key = `${styleOf(glyph)} ${glyph.text}`;
      let picture = pictures.get(key);
      if (!picture) {
        picture = await pdf.embedPng(await paint(glyph));
        pictures.set(key, picture);
      }
      sheet.drawImage(picture, { x, y: y - DESCENT, width: glyph.columns * COLUMN, height: LINE + DESCENT });
    };

    const baseline = (row: number) => PAGE.height - INCH - row * LINE - BASELINE;
    for (const { glyphs, x, row } of lines) await drawLine(glyphs, x, baseline(row));
    for (const row of rules) {
      const y = PAGE.height - INCH - row * LINE - LINE / 2 + 1;
      sheet.drawLine({ start: { x: INCH, y }, end: { x: RIGHT, y }, thickness: 0.75 });
    }
    if (number !== undefined) {
      const glyphs = plainGlyphs(`${number}.`);
      await drawLine(glyphs, RIGHT - widthOf(glyphs) * COLUMN, PAGE.height - INCH / 2 - BASELINE);
    }
  }
  return pdf.save();
}

interface EmbeddedFont {
  font: PDFFont;
  has: Set<number>;
}

/** Only the styles that are used, and only the letters: a whole script comes to about 30KB. */
async function embedFonts(pdf: PDFDocument, pages: readonly Page[]) {
  const styles = new Set<keyof typeof FONTS>(["regular"]);
  for (const page of pages) for (const line of page.lines) for (const glyph of line.glyphs) styles.add(styleOf(glyph));
  const load = async (style: keyof typeof FONTS): Promise<[keyof typeof FONTS, EmbeddedFont]> => {
    const response = await fetch(FONTS[style]);
    if (!response.ok) throw new Error(`Could not load the ${style} font: ${response.status}`);
    const font = await pdf.embedFont(await response.arrayBuffer(), { subset: true, features: { liga: false } });
    return [style, { font, has: new Set(font.getCharacterSet()) }];
  };
  return Object.fromEntries(await Promise.all([...styles].map(load))) as Record<keyof typeof FONTS, EmbeddedFont>;
}

type Drawn = { column: number } & ({ font: PDFFont; text: string } | { font?: undefined; glyph: Glyph });

/** Splits a line into stretches of one font, and single characters that no font of ours has. */
function piecesOf(glyphs: readonly Glyph[], fonts: Record<keyof typeof FONTS, EmbeddedFont>): Drawn[] {
  const pieces: Drawn[] = [];
  let column = 0;
  for (const glyph of glyphs) {
    const { font, has } = fonts[styleOf(glyph)];
    const at = column;
    column += glyph.columns;
    // Nothing to see: a joiner left on its own, or a control character.
    if (/^[\p{C}\p{Z}\p{M}\s]*$/u.test(glyph.text) && glyph.text !== " ") continue;
    const points = [...glyph.text];
    if (points.length > 1 || !has.has(points[0]!.codePointAt(0)!)) {
      pieces.push({ column: at, glyph });
      continue;
    }
    const last = pieces.at(-1);
    if (last?.font === font && last.column + last.text.length === at) last.text += glyph.text;
    else pieces.push({ column: at, font, text: glyph.text });
  }
  return pieces;
}

function underline(sheet: PDFPage, glyphs: readonly Glyph[], x: number, y: number) {
  let column = 0;
  let from: number | undefined;
  const draw = (to: number) => {
    if (from === undefined) return;
    const under = y - 1.5;
    sheet.drawLine({
      start: { x: x + from * COLUMN, y: under },
      end: { x: x + to * COLUMN, y: under },
      thickness: 0.75,
    });
    from = undefined;
  };
  for (const glyph of glyphs) {
    if (glyph.underline) from ??= column;
    else draw(column);
    column += glyph.columns;
  }
  draw(column);
}

/** Dots to the point: sharp when printed, and still only a few kilobytes each. */
const DOTS = 6;

/** Draws one character with whatever font on this computer has it. */
async function paint(glyph: Glyph): Promise<ArrayBuffer> {
  const canvas = document.createElement("canvas");
  const width = glyph.columns * COLUMN;
  canvas.width = Math.round(width * DOTS);
  canvas.height = (LINE + DESCENT) * DOTS;
  const context = canvas.getContext("2d")!;
  context.scale(DOTS, DOTS);
  context.font = `${glyph.italic ? "italic " : ""}${glyph.bold ? "700 " : ""}${FONT_SIZE}px "Courier Prime", "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", monospace`;
  context.fillStyle = "#000";
  context.textAlign = "center";
  // Squeezed if it's wider than its space. Emoji are drawn a little small, because at full size
  // they touch the line above.
  const squeeze = Math.min(glyph.columns === 2 ? 0.88 : 1, width / context.measureText(glyph.text).width);
  context.translate(width / 2, LINE);
  context.scale(squeeze, squeeze);
  context.fillText(glyph.text, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not draw a character");
  return blob.arrayBuffer();
}
