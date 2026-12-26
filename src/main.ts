import app from "../app.json" with { type: "json" };
import { h } from "./ui/dom";
import { createStudio } from "./ui/studio";

const studio = createStudio({ text: "", bar: [h("h1", { class: "sr-only" }, `${app.name}.`)], onChange: () => {} });
document.querySelector("#app")!.replaceChildren(studio.element);
