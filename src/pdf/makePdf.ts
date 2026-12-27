import app from "../../app.json" with { type: "json" };
import { elementsOf } from "../fountain/elements";
import { readEntries, readTitlePage } from "../fountain/front";
import { placesIn } from "../fountain/heading";
import { CAST, LOCATIONS, matchList } from "../fountain/lists";
import { charactersIn, parse } from "../fountain/parse";
import { tablePages, titlePage } from "./frontPages";
import { paginate, type Page } from "./paginate";

/** Every page of the PDF: the title, the cast and locations, then the script. */
export function pagesOf(text: string): Page[] {
  const script = parse(text);
  const cast = matchList(CAST, charactersIn(script), readEntries(CAST, text)).now;
  const locations = matchList(LOCATIONS, placesIn(script), readEntries(LOCATIONS, text)).now;
  const tables = tablePages([
    { title: "Cast", headings: ["Character", "Who are they?", "Played by"], rows: cast },
    { title: "Locations", headings: ["Location", "What’s it like?", "Filmed at"], rows: locations },
  ]);
  return [...titlePage(readTitlePage(script)), ...tables, ...paginate(elementsOf(script))];
}

/** Makes the whole PDF. Loaded only when she asks for one, because the PDF library is large. */
export async function makePdf(text: string): Promise<Uint8Array> {
  const { render } = await import("./render");
  const { title, author } = readTitlePage(parse(text));
  return render(pagesOf(text), { title: title.trim(), author: author.trim(), creator: app.name });
}
