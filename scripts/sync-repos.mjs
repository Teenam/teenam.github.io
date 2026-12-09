// Point every project at its repo's current name, looked up by the repo's numeric id.
//
// A repo's id never changes; its name does. The Pages address is built from the name
// (owner.github.io/<name>/), and GitHub does not redirect it after a rename. So the hub
// keeps the id as the truth and treats `url` and `repo` in projects.json as a cache this
// script refreshes. When a name has changed it also writes public/<old-name>/index.html,
// a redirect, so links people already shared keep working.
//
// Run: node scripts/sync-repos.mjs [--strict]
//   --strict  exit 1 when a repo is gone or has Pages off (the scheduled sync uses this).
//   Without it, problems are warnings and the cached values stay (deploys never block).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const strict = process.argv.includes('--strict');
const FILE = 'projects.json';
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'teenam-hub-sync' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const stub = (to) => `<!doctype html>
<!-- Written by scripts/sync-repos.mjs: this project's repo was renamed. GitHub redirects
     the repo, not its Pages address, so this page keeps old links working. -->
<html lang="en">
<head>
<meta charset="utf-8">
<title>Moved</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${to}">
<meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>
</head>
<body><p>This project has moved to <a href="${to}">${to}</a>.</p></body>
</html>
`;

const site = JSON.parse(readFileSync(FILE, 'utf8'));
const problems = [];
let changed = false;

for (const p of site.projects) {
  // First run for a project: record the id of the repo it names today.
  const path = p.repoId ? `repositories/${p.repoId}` : `repos/${p.repo.replace('https://github.com/', '')}`;
  let r;
  try { r = await fetch(`https://api.github.com/${path}`, { headers }); }
  catch (e) { problems.push(`${p.name}: GitHub API unreachable (${e.message})`); continue; }
  if (!r.ok) { problems.push(`${p.name}: ${path} answered ${r.status}, so the repo is gone, private or unreadable`); continue; }
  const gh = await r.json();
  if (!gh.has_pages) problems.push(`${p.name}: ${gh.full_name} has GitHub Pages turned off`);

  const url = `https://${gh.owner.login.toLowerCase()}.github.io/${gh.name}/`;
  const before = { repoId: p.repoId, url: p.url, repo: p.repo };
  const oldName = new URL(p.url).pathname.split('/')[1];
  p.repoId = gh.id;
  p.repo = gh.html_url;
  p.url = url;
  if (JSON.stringify(before) === JSON.stringify({ repoId: p.repoId, url: p.url, repo: p.repo })) continue;
  changed = true;
  console.log(`${p.name}: ${before.url} -> ${p.url}`);

  if (oldName && oldName !== gh.name && !site.projects.some((q) => q !== p && q.url.includes(`/${oldName}/`))) {
    const dir = `public/${oldName}`;
    if (!existsSync(`${dir}/index.html`)) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/index.html`, stub(`/${gh.name}/`));
      console.log(`${p.name}: redirect written at /${oldName}/`);
    }
  }
}

if (changed) writeFileSync(FILE, JSON.stringify(site, null, 2) + '\n');
for (const m of problems) console.log(`${strict ? '::error::' : '::warning::'}${m}`);
if (strict && problems.length) process.exit(1);
