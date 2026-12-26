import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import app from "./app.json" with { type: "json" };

const base = `/${app.slug}/`;

// The app's name and address live only in app.json. This fills them into index.html
// and writes the web app manifest, so renaming the app is an edit to one file.
function identity(): Plugin {
  const manifest = {
    id: base,
    name: app.name,
    short_name: app.name,
    description: app.description,
    start_url: base,
    scope: base,
    display: "standalone",
    background_color: "#FFF8E7",
    theme_color: "#FEC94E",
    icons: [
      { src: `${base}favicon.svg`, sizes: "any", type: "image/svg+xml" },
      { src: `${base}icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${base}icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Once installed, a script opened in the Files app opens here, in the window already open.
    file_handlers: [{ action: base, accept: { "text/x-fountain": [".fountain"] } }],
    launch_handler: { client_mode: "focus-existing" },
  };
  return {
    name: "app-identity",
    transformIndexHtml: (html) =>
      html
        .replaceAll("{{name}}", app.name)
        .replaceAll("{{description}}", app.description)
        .replaceAll("{{base}}", base),
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "manifest.webmanifest",
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

// Writes the service worker, with the name of every file in the build and a version that changes
// when any of them does.
function offline(): Plugin {
  return {
    name: "app-offline",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const files = new Map<string, string | Uint8Array>();
        for (const [name, item] of Object.entries(bundle)) {
          files.set(name, item.type === "chunk" ? item.code : item.source);
        }
        for (const name of readdirSync("public")) {
          if (!name.startsWith(".")) files.set(name, readFileSync(`public/${name}`));
        }
        const names = [...files.keys()].sort();
        const hash = createHash("sha256");
        const worker = readFileSync("src/sw.js", "utf8");
        hash.update(worker);
        for (const name of names) hash.update(name).update(files.get(name)!);
        const list = names.map((name) => (name === "index.html" ? base : base + name));
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: worker
            .replace("{{version}}", hash.digest("hex").slice(0, 12))
            .replace("/* {{files}} */ []", JSON.stringify(list, null, 2)),
        });
      },
    },
  };
}

export default defineConfig({
  base,
  build: { outDir: "out", emptyOutDir: true, target: "es2022", assetsInlineLimit: 0 },
  plugins: [identity(), offline()],
});
