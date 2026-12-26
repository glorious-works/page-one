import app from "../../app.json" with { type: "json" };
import { castFor } from "../fountain/cast";
import { elementsOf } from "../fountain/elements";
import { readCastList, readTitlePage } from "../fountain/front";
import { charactersIn, parse } from "../fountain/parse";
import { castPages, titlePage } from "./frontPages";
import { paginate, type Page } from "./paginate";

/** Every page of the PDF: the title, the cast, then the script. */
export function pagesOf(text: string): Page[] {
  const script = parse(text);
  const cast = readCastList(text);
  const rows = charactersIn(script).map(({ name }) => {
    const { who = "", playedBy = "" } = castFor(cast, name) ?? {};
    return { name, who, playedBy };
  });
  return [...titlePage(readTitlePage(script)), ...castPages(rows), ...paginate(elementsOf(script))];
}

/** Makes the whole PDF. Loaded only when she asks for one, because the PDF library is large. */
export async function makePdf(text: string): Promise<Uint8Array> {
  const { render } = await import("./render");
  const { title, author } = readTitlePage(parse(text));
  return render(pagesOf(text), { title: title.trim(), author: author.trim(), creator: app.name });
}
