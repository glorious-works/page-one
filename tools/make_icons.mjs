// Draws the icons Chrome needs to install the app, from public/sunburst.svg. Run it again if the
// mark changes: node tools/make_icons.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const PUBLIC = new URL("../public/", import.meta.url);
const mark = readFileSync(new URL("sunburst.svg", PUBLIC), "utf8");
const icons = [
  { file: "icon-192.png", size: 192, corner: "22%", mark: "78%" },
  { file: "icon-512.png", size: 512, corner: "22%", mark: "78%" },
  // Chrome cuts this one to the shape it wants, so the colour goes to the edges and the mark
  // stays well inside.
  { file: "icon-maskable-512.png", size: 512, corner: "0", mark: "62%" },
];

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
);
for (const { file, size, corner, mark: width } of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>
      html, body { margin: 0; height: 100%; background: none }
      body { display: grid; place-items: center; background: none }
      div { display: grid; place-items: center; width: 100%; height: 100%; background: #FEC94E; border-radius: ${corner} }
      svg { width: ${width}; height: auto }
    </style><div>${mark}</div>`,
  );
  await page.screenshot({ path: new URL(file, PUBLIC).pathname, omitBackground: true });
}
await browser.close();
