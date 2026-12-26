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
      { src: `${base}apple-touch-icon.png`, sizes: "180x180", type: "image/png" },
    ],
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

export default defineConfig({
  base,
  build: { outDir: "out", emptyOutDir: true, target: "es2022", assetsInlineLimit: 0 },
  plugins: [identity()],
});
