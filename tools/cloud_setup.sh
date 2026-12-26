#!/usr/bin/env bash
# Gets a Claude Code cloud session ready to work. Runs from the SessionStart hook in
# .claude/settings.json and does nothing on a laptop.
set -euo pipefail

[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}"

# Cloud machines default to Node 22; this project uses the version in .nvmrc.
NODE_BIN="/opt/node$(cat .nvmrc)/bin"
if [ -d "$NODE_BIN" ]; then
  export PATH="$NODE_BIN:$PATH"
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    echo "export PATH=\"$NODE_BIN:\$PATH\"" >> "$CLAUDE_ENV_FILE"
  fi
fi

# A clone doesn't carry the author set in the laptop's git config.
git config user.name "Glorious Works"
git config user.email hello@glorious.works

# The browser comes from the machine (see playwright.config.ts), so nothing else to fetch.
# Skipped when a resumed session already has them.
if [ ! node_modules/.package-lock.json -nt package-lock.json ]; then
  npm ci --no-audit --no-fund >&2
fi

echo "Cloud setup done: node $(node --version), dependencies installed, commits authored as Glorious Works."
