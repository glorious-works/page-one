// Draws every size of the app's icon. Run it again if either drawing changes:
// node tools/make_icons.mjs
//
// tools/icon.svg is the icon. public/favicon.svg is a simpler one that can be read in a tab.
// Chrome only looks for a new icon when its address changes, so an app that's already installed
// needs new file names here and in vite.config.ts to be given a new icon.
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

const file = (path) => new URL(`../${path}`, import.meta.url);
const icon = readFileSync(file("tools/icon.svg"), "utf8");
const small = readFileSync(file("public/favicon.svg"), "utf8");
const SQUARE = ".ground { rx: 0 }";
// Chrome cuts this one to the shape it wants, a circle on a Chromebook, so the colour goes to the
// edges and the drawing stays well inside.
const MASKABLE = `${SQUARE} .art { transform: scale(0.8); transform-origin: 256px 262px }`;

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
);
async function draw(svg, size, css = "") {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body { margin: 0 } svg { display: block; width: 100% } ${css}</style>${svg}`);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}

writeFileSync(file("public/app-192.png"), await draw(icon, 192));
writeFileSync(file("public/app-512.png"), await draw(icon, 512));
writeFileSync(file("public/app-maskable-512.png"), await draw(icon, 512, MASKABLE));
writeFileSync(file("public/apple-touch-icon.png"), await draw(icon, 180, SQUARE));

// An .ico is a list of pictures, each with its size and where it starts.
const pictures = [];
for (const size of [16, 32, 48]) pictures.push({ size, png: await draw(small, size) });
const head = Buffer.alloc(6 + 16 * pictures.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(pictures.length, 4);
let start = head.length;
pictures.forEach(({ size, png }, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(size, at);
  head.writeUInt8(size, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(png.length, at + 8);
  head.writeUInt32LE(start, at + 12);
  start += png.length;
});
writeFileSync(file("public/favicon.ico"), Buffer.concat([head, ...pictures.map(({ png }) => png)]));
await browser.close();
