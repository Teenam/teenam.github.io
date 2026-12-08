# Agents: read first

This branch (`rebuild`) is the clean-room rebuild of https://teenam.github.io/. `main` still holds the old site and deploys on every push, so don't merge here without the owner's go.

1. Read `docs/rebuild-brief.md` (purpose, rules, decisions) and `DESIGN.md` (tokens and the reasons behind them).
2. Never open or reuse the old site's code from `main` (`src/` there). This branch was started empty.
3. Projects, socials and the intro line live in `projects.json`. Adding a project is one entry there. Each project's `repoId` is the truth; `url` and `repo` are a cache that `scripts/sync-repos.mjs` refreshes (it fills `repoId` for a new entry). Rename project repos freely: the hourly sync follows the rename and leaves a redirect at the old address.
4. Check performance after any visual change: scene JavaScript under 60 KB gzipped (it is about 8 KB), one canvas pixel per CSS pixel, drawing stops when nothing moves.

Commands: `npm run dev` (local server), `npm run build` (type-check and build to `dist/`), `npm run sizes` (refresh each project's `code` bytes from GitHub; planet sizes follow), `node scripts/bluenoise.mjs` (regenerate the noise texture; not normally needed).
