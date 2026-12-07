import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { planets, fitRadius, planetPos, moons, FIT, SUN_R, RING_IN, RING_OUT, type Site } from './src/layout';
import { SPRITES } from './src/sprites';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function flatMap(site: Site): string {
  const ps = planets(site.projects);
  const half = fitRadius(ps) / FIT;
  const rings = ps.map((p) => `<circle class="orbit" r="${p.orbit}"/>`).join('');
  const dots = ps.map((p) => {
    const [x, , z] = planetPos(p, 0);
    const ring = p.extra === 'rings'
      ? `<circle cx="${x.toFixed(3)}" cy="${z.toFixed(3)}" r="${(p.radius * (RING_IN + RING_OUT) / 2).toFixed(3)}" fill="none" stroke="${p.colors[1]}" stroke-opacity="0.6" stroke-width="${(p.radius * (RING_OUT - RING_IN) * 0.8).toFixed(3)}"/>` : '';
    const ms = moons(p, 0).map(([mx, , mz, mr]) => `<circle cx="${mx.toFixed(3)}" cy="${mz.toFixed(3)}" r="${mr.toFixed(3)}" fill="#6F8FD8"/>`).join('');
    return `<a href="${p.url}" class="flat-planet" data-id="${p.id}" aria-label="${esc(p.name)}">` +
      `<circle cx="${x.toFixed(3)}" cy="${z.toFixed(3)}" r="${p.radius.toFixed(3)}" fill="${p.colors[1]}"/>${ring}${ms}</a>`;
  }).join('');
  const nameRing = SUN_R * 1.18;
  return `<svg class="flat" viewBox="${-half} ${-half} ${2 * half} ${2 * half}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">` +
    `<defs><path id="sunpath" d="M ${-nameRing} 0 a ${nameRing} ${nameRing} 0 1 1 ${2 * nameRing} 0 a ${nameRing} ${nameRing} 0 1 1 ${-2 * nameRing} 0"/></defs>` +
    rings + `<circle class="flat-sun" r="${SUN_R}"/>` +
    `<text class="flat-name" font-size="0.25" letter-spacing="0.02"><textPath href="#sunpath" textLength="${(2 * Math.PI * nameRing * 0.97).toFixed(3)}">${esc((site.name.toUpperCase() + '   ').repeat(3))}</textPath></text>` +
    dots + `</svg>`;
}

function list(site: Site): string {
  const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return planets(site.projects).map((p) =>
    `<li data-id="${p.id}"><a class="list-name" href="${p.url}">${esc(p.name)}</a>` +
    `<p class="list-line">${esc(p.line)}</p>` +
    `<p class="list-meta">${esc(p.stage)}. ${esc(p.status)} Updated ${fmt(p.updated)}. <a href="${p.repo}">Source</a></p></li>`).join('');
}

function credits(): string {
  const by = new Map<string, string[]>();
  SPRITES.forEach((sp) => sp.credit && by.set(sp.credit, [...(by.get(sp.credit) || []), sp.name]));
  return 'The ships are fan pixel art, not affiliated with or endorsed by their owners: ' +
    [...by].map(([c, ns]) => `${ns.map(esc).join(', ')} (${esc(c)})`).join('; ') + '.';
}

function site(): Plugin {
  return {
    name: 'teenam-static',
    transformIndexHtml(html) {
      const s: Site = JSON.parse(readFileSync('projects.json', 'utf8'));
      return html
        .replace('<!--FLAT-->', flatMap(s))
        .replace('<!--LIST-->', list(s))
        .replace('<!--INTRO-->', esc(s.intro))
        .replace('<!--CREDITS-->', credits())
        .replace(/<!--NAME-->/g, esc(s.name))
        .replace('<!--SOCIALS-->', s.socials.map((x) => `<a href="${x.url}" rel="me">${esc(x.label)}</a>`).join(''));
    },
  };
}

export default defineConfig({ base: '/', plugins: [site()], build: { target: 'es2022' } });
