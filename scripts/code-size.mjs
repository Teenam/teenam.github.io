// Refresh each project's `code` (bytes of app code, from GitHub's language stats) in projects.json.
// Scripts in Python are left out: they are tooling, not the app. Run: npm run sizes
import { readFileSync, writeFileSync } from 'node:fs';
const SKIP = new Set(['Python', 'Shell']);
const site = JSON.parse(readFileSync('projects.json', 'utf8'));
for (const p of site.projects) {
  const repo = p.repo.replace('https://github.com/', '');
  const r = await fetch(`https://api.github.com/repos/${repo}/languages`);
  if (!r.ok) { console.warn(repo, r.status, '(kept', p.code, ')'); continue; }
  const langs = await r.json();
  p.code = Object.entries(langs).reduce((s, [k, v]) => (SKIP.has(k) ? s : s + v), 0);
  console.log(repo, p.code);
}
writeFileSync('projects.json', JSON.stringify(site, null, 2) + '\n');
