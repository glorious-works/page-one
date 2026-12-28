# page-one

A simple screenwriting app for children, made for a Chromebook and hosted at `glorious.works/page-one/`. The name, address and description live only in `app.json`. What matters most: the writer's words are never changed or lost, and never leave their computer.

**Read first:** `PRODUCT.md` (who and why), `docs/spec.md` (behaviour, the source of truth), `DESIGN.md` (Signal Matinee, the look).

**Stack:** Vite 8 + TypeScript, no framework, Vitest, Playwright. A static export in `out/`. No server, no accounts, no env vars.

## Key files
- `app.json`: name, slug and description. `vite.config.ts` fills them into `index.html` and writes the manifest.
- `src/app.ts`: the screens, and opening, saving and closing scripts. `src/ui/` draws them, with plain DOM (`dom.ts`).
- `src/fountain/`: reads scripts. `parse.ts` is the one parser, and everything else asks it. `heading.ts` takes headings apart, and works out places and likely times. `lists.ts` and `front.ts` read and write the cast, locations and title page.
- `src/editor/`: the page she writes on. `keys.ts` is what Enter and Tab do, `buttons.ts` the six buttons, `rules.ts` what happens as she types, `nameList.ts` and `headingList.ts` what's offered, `look.ts` how it's drawn. `testDesk.ts` runs it all without a browser.
- `src/store/`: `keeper.ts` decides when and where a script is saved, and what the status says. `library.ts` is IndexedDB, `files.ts` the computer's files.
- `src/pdf/`: `paginate.ts` works out the pages, and `render.ts` draws them.
- `src/sw.js`: the service worker. `vite.config.ts` gives it the list of files.
- `src/styles.css`: the tokens at the top match DESIGN.md's front matter.
- `src/lib/fileName.ts`: suggested file names. `src/lib/textFile.ts`: keeps a file's line endings as they were.
- `src/fixtures/`: made-up sample scripts for tests.
- `public/.htaccess`: the live security policy. `e2e/serve.mjs` reads it, so browser tests run under the same one.
- `tools/icon.svg` is the app's icon, and `public/favicon.svg` a simpler one for a browser tab. After changing either, run `tools/make_icons.mjs`, which draws the rest and says how an installed app gets a new one.
- `public/sunburst.svg`: the Glorious Works mark, on the home screen. Its master is in `glorious-works/brand`: never edit the copy.
- `src/assets/fonts/`, `public/OFL-*.txt`: self-hosted fonts and their licences.
- `tools/cloud_setup.sh`: prepares a cloud session, from the SessionStart hook in `.claude/settings.json`. Does nothing on a laptop.

## Conventions and gotchas
- **No real people.** No names, schools, places or script text from the family in code, fixtures, docs, commits or PRs, even though the repo is private. Write new samples.
- **No AI features or third-party scripts.** Only the three fixed GoatCounter events in `src/lib/count.ts` may leave this origin. Never send the window title, address, identifiers or anything from a script.
- **Playwright uses the Chrome already installed** and never downloads one, because cloud sessions can't reach Playwright's download host. Don't add `playwright install`.
- Fix a policy violation in the code before loosening `public/.htaccess`.
- **Test her words, not just the layout.** `src/editor/everyWord.test.ts` types and presses at random and checks that no letter goes missing. If it fails, that's the bug to fix first.
- Tests can't click the computer's own file windows, so `e2e/helpers.ts` answers for them with real files in the browser's private storage. Like Chrome, its save window empties the chosen file before the app gets it: keep that, or the tests miss lost work.
- Other Glorious Works apps share the browser's storage for `glorious.works`, so anything stored needs a name of its own.
- After the first visit the installed app runs from the service worker. `npm run dev` has none. With `npm run serve`, close every tab to see a new build.
- Commits are authored as `Glorious Works <hello@glorious.works>`: check with `git log -1 --format='%an <%ae>'` before pushing. Work on a branch and open a PR. PRs are merged on the laptop with `git merge --ff-only` on `main`, then pushed, never with GitHub's merge button, which would author the commit as whoever clicks it.
- On the laptop, push with `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push`.

## Verify
Run before committing. CI runs the same ones, and they must pass on `main`.
```bash
npm ci
./node_modules/.bin/tsc --noEmit
npm test
npm run build
npm run test:e2e
```
To look at it: `npm run dev`, or `npm run serve` for the built app under its live policy.

## Hosting
Live at `glorious.works/page-one/` since 26 Dec 2026, on SiteGround.
- **Pushing `main` publishes.** The `Publish` workflow calls CI, deploys the checked export only after all checks pass, and clears SiteGround's cache if anything changed. It also runs by hand from the Actions tab on `main`.
- It uses the six `SG_*` secrets on this repo. `SG_DEPLOY_KEY` is this app's own key, imported in SiteGround, so it can be revoked without touching the others.
- `glorious-works/site` leaves `/page-one/` alone: it's in `deploy-exclude.txt`, or the site's next publish would delete the app, and in the apps skipped by the no-script policy in `static/.htaccess`, or the app's scripts would be blocked. If the slug ever changes, change both there first.

The page is `noindex` until Stephan decides to list it. The colophon at `glorious.works/colophon/` names every AI-made app, so it needs a line when this one goes public.

## Session sync (local and cloud)
Work on this repo happens both on Stephan's laptop and in Claude Code cloud sessions, and each side only sees what is pushed to GitHub. Cloud sessions start from the default branch, so unmerged PR branches and unpushed local commits are invisible to them.
- **At the start of a session:** run `git fetch`, then check whether the current branch is behind or ahead of its remote, whether the working tree has uncommitted changes, and whether there are open PRs from other sessions (`gh pr list`, or `gh api repos/glorious-works/page-one/pulls` in the cloud, where `gh pr` is blocked). Report anything out of line before changing code. (Local sessions get this from a SessionStart hook; cloud sessions must do it themselves.)
- **Before ending a session:** commit and push the work, or open a PR, so the other side can see it. If anything is left uncommitted or unpushed, say so.
