/**
 * What it takes to write a file back exactly as it was. Inside the app every line ends with
 * `\n`; the file keeps whatever it used.
 */
export interface FileStyle {
  /** The marker some Windows apps put at the start of a text file. */
  bom: boolean;
  newline: "\n" | "\r\n" | "\r";
}

export const PLAIN_STYLE: FileStyle = { bom: false, newline: "\n" };

export function decodeFile(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>): { text: string; style: FileStyle } {
  const raw = decodeBytes(new Uint8Array(bytes));
  const bom = raw.startsWith("\uFEFF");
  const text = bom ? raw.slice(1) : raw;
  // Only when every line ends the same way. In a mixture each `\r` stays in the text as it is.
  const newlines = new Set(text.match(/\r\n|\r|\n/g));
  const newline = newlines.size === 1 ? ([...newlines][0] as FileStyle["newline"]) : "\n";
  return { text: newline === "\n" ? text : text.replaceAll(newline, "\n"), style: { bom, newline } };
}

export function encodeFile(text: string, style: FileStyle): string {
  const lines = style.newline === "\n" ? text : text.replaceAll("\n", style.newline);
  return (style.bom ? "\uFEFF" : "") + lines;
}

function decodeBytes(bytes: Uint8Array<ArrayBuffer>): string {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    // Not Unicode, so an old Windows file. This reads every byte as something.
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
