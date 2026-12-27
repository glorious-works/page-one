# Page One

A simple place to write scripts and turn them into proper screenplay pages.

It runs entirely in the browser: no account, no server, nothing collected. Scripts are plain [Fountain](https://fountain.io) files.

- What it is and who it's for: [PRODUCT.md](PRODUCT.md)
- How it behaves: [docs/spec.md](docs/spec.md)
- How it looks: [DESIGN.md](DESIGN.md)
- Working on it: [AGENTS.md](AGENTS.md)

## Keeping scripts private

Page One stores drafts in this browser profile. Anyone using the same profile can open them.
Save a file before clearing site data or switching devices. If you choose a Drive folder,
Drive handles syncing. For local spelling checks, use Chrome’s basic spell check.
Enhanced spell check can send text to Google.

Before sharing a PDF, check the author, cast and filming locations. The author is also
in the PDF properties. A Fountain file can contain extra details, including comments
and cast or location entries no longer in the script.

## Hosting

All apps and scripts running on the same origin share access to browser storage.
Keep third-party scripts off that origin and review changes to sibling apps.
A move to a separate origin needs a migration plan. Keep the old app available
so writers can save their scripts as files and open them at the new address.
