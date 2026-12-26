import app from "../app.json" with { type: "json" };

// Placeholder page. The first build replaces it: see docs/spec.md.
const main = document.createElement("main");
const heading = document.createElement("h1");
const stop = document.createElement("span");
stop.className = "stop";
stop.textContent = ".";
heading.append(app.name, stop);
main.append(heading);
document.querySelector("#app")?.replaceChildren(main);
