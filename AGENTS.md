# page-one

A simple screenwriting app for children, made for a Chromebook and hosted at `glorious.works/<slug>/`. "Page One" is a working name: the name, address and description live only in `app.json`. What matters most: the writer's words are never changed or lost, and never leave their computer.

**Read first:** `PRODUCT.md` (who and why), `docs/spec.md` (behaviour, the source of truth), `DESIGN.md` (Signal Matinee, the look).

**Stack:** Vite 8 + TypeScript, no framework, Vitest, Playwright. A static export in `out/`. No server, no accounts, no env vars.

## Key files
- `app.json`: name, slug and description. `vite.config.ts` fills them into `index.html` and writes the manifest.
- `src/main.ts`, `src/styles.css`: a placeholder page until the first build. The tokens in `styles.css` match DESIGN.md's front matter.
- `src/lib/fileName.ts`: suggested file names.
- `src/fixtures/`: made-up sample scripts for tests.
- `public/.htaccess`: the live security policy. `e2e/serve.mjs` reads it, so browser tests run under the same one.
- `public/sunburst.svg`, `public/favicon.*`, `public/apple-touch-icon.png`: the Glorious Works mark, standing in until the app has its own icon. Masters are in `glorious-works/brand`: never edit the copies.
- `src/assets/fonts/`, `public/OFL-*.txt`: self-hosted fonts and their licences.
- `tools/cloud_setup.sh`: prepares a cloud session, from the SessionStart hook in `.claude/settings.json`. Does nothing on a laptop.

## Conventions and gotchas
- **No real people.** No names, schools, places or script text from the family in code, fixtures, docs, commits or PRs, even though the repo is private. Write new samples.
- **No AI features, no analytics, no third-party requests.** Leave out the GoatCounter pixel the sibling apps carry.
- **Playwright uses the Chrome already installed** and never downloads one, because cloud sessions can't reach Playwright's download host. Don't add `playwright install`.
- Fix a policy violation in the code before loosening `public/.htaccess`.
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
Not deployed yet. `Publish` runs only by hand and stops without its secrets. Before the first deploy, in this order:
1. Settle the name and slug in `app.json`, since the address follows from it.
2. In `glorious-works/site`: add `/<slug>/` to `deploy-exclude.txt`, or the site's next publish deletes the app, and add the slug to the apps skipped by the no-script policy in `static/.htaccess`, or the app's scripts are blocked. Publish the site.
3. Set the six `SG_*` secrets as in `glorious-works/until`, with a new deploy key that Stephan imports in SiteGround.
4. Run Publish, check the live page, then add the push trigger described in `publish.yml`.

The page is `noindex` until Stephan decides to list it. The colophon at `glorious.works/colophon/` names every AI-made app, so it needs a line when this one goes public.

## Session sync (local and cloud)
Work on this repo happens both on Stephan's laptop and in Claude Code cloud sessions, and each side only sees what is pushed to GitHub. Cloud sessions start from the default branch, so unmerged PR branches and unpushed local commits are invisible to them.
- **At the start of a session:** run `git fetch`, then check whether the current branch is behind or ahead of its remote, whether the working tree has uncommitted changes, and whether there are open PRs from other sessions (`gh pr list`, or `gh api repos/glorious-works/page-one/pulls` in the cloud, where `gh pr` is blocked). Report anything out of line before changing code. (Local sessions get this from a SessionStart hook; cloud sessions must do it themselves.)
- **Before ending a session:** commit and push the work, or open a PR, so the other side can see it. If anything is left uncommitted or unpushed, say so.
