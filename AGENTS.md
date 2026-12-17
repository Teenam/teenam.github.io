# Agents: read first

This branch (`rebuild`) is the clean-room rebuild of https://teenam.github.io/. `main` still holds the old site and deploys on every push, so don't merge here without the owner's go.

1. Read `docs/rebuild-brief.md` (purpose, rules, decisions) and `DESIGN.md` (tokens and the reasons behind them).
2. Never open or reuse the old site's code from `main` (`src/` there). This branch was started empty.
3. Projects, socials and the intro line live in `projects.json`. Adding a project is one entry there.
4. Check performance after any visual change: scene JavaScript under 60 KB gzipped (it is about 8 KB), one canvas pixel per CSS pixel, drawing stops when nothing moves.

Commands: `npm run dev` (local server), `npm run build` (type-check and build to `dist/`), `npm run sizes` (refresh each project's `code` bytes from GitHub; planet sizes follow), `node scripts/bluenoise.mjs` (regenerate the noise texture; not normally needed).

## Who writes the code (T3 Code)
- Claude Opus orchestrates: plans, splits the work, writes each brief and reviews.
- Code writing, reading big files, PDFs and transcripts, research fetches and bulk edits go to Antigravity through `delegate_task` with `providerInstanceId: "antigravity"`, `model: "gemini-4-neon"`, `options: { "thought_level": "medium" }` (`high` when a miss is costly or a medium run failed; `xhigh` never by default) (the slug `gemini-4-neon-high` finds no model in T3). Use `isolation: "worktree"` when editing, and start every Neon brief with "Execute immediately; do not post a plan-only reply."
- Review Gemini's diff before anything merges. If a brief fails twice, rewrite the brief instead of looping.
- Judgment, plans and anything sent or published stay with Claude.
