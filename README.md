# Page One

A simple browser screenwriting app for young writers, at [glorious.works/page-one](https://glorious.works/page-one/). Write a script, see it laid out as you type, and print a proper screenplay PDF. There is no account, no advertising and no AI inside the editor. Scripts are plain [Fountain](https://fountain.io) files.

![The Last Biscuit in Page One, with the scenes down the left and the writing buttons on the right.](docs/preview.webp)

Its page in Try, [glorious.works/try/page-one](https://glorious.works/try/page-one/), says what it does and how to get started.

- What it is and who it's for: [PRODUCT.md](PRODUCT.md)
- How it behaves: [docs/spec.md](docs/spec.md)
- How it looks: [DESIGN.md](DESIGN.md)
- Working on it: [AGENTS.md](AGENTS.md)

## Run it

```sh
npm ci
npm run dev
```

Checks: `./node_modules/.bin/tsc --noEmit`, `npm test`, `npm run build` and `npm run test:e2e`. `npm run build` writes a static export to `out/`.

## Keeping scripts private

Page One stores drafts in this browser profile. Anyone using the same profile can open them.
Save a file before clearing site data or switching devices. If you choose a Drive folder,
Drive handles syncing. For local spelling checks, use Chrome’s basic spell check.
Enhanced spell check can send text to Google.

Before sharing a PDF, check the author, cast and filming locations. The author is also
in the PDF properties. A Fountain file can contain extra details, including comments
and cast or location entries no longer in the script.

When online, the live app sends three fixed events to [GoatCounter](https://www.goatcounter.com/help/privacy).
It counts each app load, the first edit after opening a script and each PDF made.
The requests include the usual network details, such as an IP address, but no cookies, referrer,
script details or writer ID. Offline events are skipped.

## Hosting

All apps and scripts running on the same origin share access to browser storage.
Keep third-party scripts off that origin and review changes to sibling apps.
A move to a separate origin needs a migration plan. Keep the old app available
so writers can save their scripts as files and open them at the new address.

Made with AI: [colophon](https://glorious.works/colophon/). Licensed under the [MIT licence](LICENSE).
