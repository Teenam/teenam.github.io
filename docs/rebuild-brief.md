---
type: synthesis
created: 2026-12-06
sources:
  - "https://github.com/Teenam/teenam.github.io README, public/config.json, package.json, commit log (read 2026-12-06)"
  - "https://teenam.github.io/ live site, desktop 1440×900 and mobile 375×812 (read 2026-12-06)"
  - "GitHub API users/Teenam/repos: fork, archived, has_pages flags (read 2026-12-06)"
  - "https://bundlephobia.com/api/size for three 0.187.0, @react-three/fiber 9.8.2, ogl 1.0.11 (read 2026-12-06)"
aliases:
  - teenam.github.io
  - Solar system hub
  - Portfolio landing page
---

# Portfolio solar system hub

**`teenam.github.io` is your root GitHub Pages site: a 3D solar system where you are the sun and each project is a planet you can click to open. The old one looked like a default game-engine scene. The rebuild, on the `rebuild` branch since 2026-12-07, renders one sun-lit scene with a blue-noise dither in four inks, at 7.6 KB of gzipped JavaScript. Status: built and checked locally; not live until you approve the swap.**

A copy of this brief, without vault links, lives in the repo at `docs/rebuild-brief.md` so a build agent working there has it. When one changes, change the other.

## Clean-room boundary

What was read: the README, `public/config.json`, `package.json`, the commit messages and the live site. `src/` was not opened, and the rebuild must not open it either. This page describes behaviour and look, not code. Same rule as [[AI Hub]]: the old code is not a starting point.

## What it is for

One job: **a front door to everything you make.** Someone lands on `teenam.github.io`, sees all your projects at once as one picture, and can open any of them in a click. Your project sites already live under this domain, for example `teenam.github.io/voice-studio` ([[Voiceover recording studio app]]) and `teenam.github.io/nghe` ([[Japanese immersion feed app]]), so the hub is the map that ties them together.

## What it does now

Seen on the live site and from the config, 2026-12-06:

| Part | Behaviour |
| --- | --- |
| Sun | A yellow sphere labelled "Portfolio" with a halo ring, at the centre |
| Planets | One per public, non-fork GitHub repo, fetched live from the GitHub API (up to 12). Name painted on the sphere, description floating below. Click opens the link in a new tab |
| Fallback | If the API call fails, two "Example Project" planets from `config.json` |
| Moons | Social links (GitHub, LinkedIn, Twitter, Email) as small 3D icons |
| Extras | Starfield, orbit rings, spaceships that fly around the sun, particle trails |
| Overlay | A rounded dark header card and a footer that slides up with social buttons and a version number |
| Controls | Drag to rotate, scroll to zoom, the camera turns by itself |
| Stack | React 18, React Three Fiber + drei, three.js, Vite, deployed by a GitHub Action. About 300 KB gzipped for three.js + R3F + React alone (three 186 KB, R3F 58 KB, read 2026-12-06) |

## What is wrong with it

| Problem | Seen where |
| --- | --- |
| Placeholder text was never filled in: "Portfolio - Projects", "Your Name", `yourusername` social links | Header, footer |
| The newest projects are missing. `voice-studio` is a GitHub fork, so the "no forks" rule drops it. `hello-world` and `new-site`, which are close to empty, do show | GitHub API flags |
| At the default camera angle the planets sit in front of the sun and of each other. The names overlap | Desktop first view |
| An orbit ring seen edge-on reads as a white glare bar across the screen | Desktop first view |
| Big planets pass through the foreground and cover the screen | Desktop, while it turns |
| Dragging to rotate also counts as a click and opens a project link | A test drag tried to open a popup |
| Two kinds of text that don't match: 3D text painted on the spheres and HTML text in the overlay | Everywhere |
| Random saturated colours, plain default shading, every object lit evenly: the "bad Unity project" look | Everywhere |
| On a phone, after 4 s, only a purple gradient and the header showed. No planets | Mobile 375×812 |

## The look: one light, dithered

**Why the current one looks cheap.** Every planet is lit evenly from everywhere, in a different saturated colour, with smooth default shading. Nothing in the frame was decided. A good space picture has one light (the sun), deep shadow on every planet's far side, few colours, and texture.

**The direction.** The sun is the only light. Each planet shows a lit side, a soft edge between day and night, and a dark side with a faint rim. The whole scene then goes through one dither pass: smooth gradients become a fine pattern of dots in two or three inks, like a riso print or a newspaper photo. The dots live only in the shading (the day–night edge, the sun's glow, faint dust in the background). Text and interface stay crisp HTML on top.

| Choice | Value | Why |
| --- | --- | --- |
| Inks | Space `#0A0F1F` (deep blue, not grey-black), paper `#F1E9DA`, sun ink `#FF8A3D`, one cool ink `#6F8FD8` for rim light | Two or three inks read as a print, not a game |
| Pattern | Blue-noise dither, cells of 2 CSS px | Blue noise has no visible grid; ordered (Bayer) patterns look like a 1990s GIF |
| Where | Shading and glow only. Never on text, cards or buttons | Dither everywhere becomes noise; contained, it is texture |
| Type | One wide grotesk for your name (General Sans or Neue Montreal), the same family small for labels | One family keeps it calm; the planets are the picture |
| Motion | On load, planets settle into orbit once. After that, motion only answers you | One moment lands; constant drifting is screensaver |

**Dithering makes it faster, not slower.** The scene can render at half resolution, then the dither pass scales it up with hard pixel edges. The dots hide the low resolution, and the GPU draws a quarter of the pixels. This is the single biggest performance choice in the plan.

The earlier three looks (Orrery, Star chart, Real light) are folded into this. Real light gave the lighting; Star chart stays as the fallback if the dithered render tests badly on a phone (flat SVG, same inks, no WebGL). Orrery is dropped: brass materials and gears cost the most and don't sit well with dithering.

## Text on the planets

You asked for names bent around the planets, like the Universal film logo. Challenge: names wrapped on every planet are hard to read. Half of each word turns away from the camera, the ends squash at the edges, and with eight planets turning at once nothing holds still long enough to read.

What the plan does instead:

| Where | Treatment | Why |
| --- | --- | --- |
| The sun | Your name wraps around the sun as a slow turning band, Universal-style. The signature moment, seen on load | One object, the biggest, near the camera: readable and memorable |
| A selected planet | Its name wraps around it as a band while it is selected | Shows which one is picked, reads because the camera has moved to it |
| Every other planet | A small flat HTML label beside the planet | Readable at any angle, sharp, translatable, findable by search |

Cost: the band is one strip of text drawn once into a texture and laid on a ring just above the surface, a few KB of code, no 3D font library.

## Features

Kept, dropped and added, each with why.

| Feature | Decision | Why |
| --- | --- | --- |
| Planets as projects, click to open | Keep | The core idea |
| Live GitHub fetch | Replace with a hand-written `projects.json` | Fixes missing forks and empty repos; no network call before first paint |
| Distance and size mean something | Add | Orbit distance = how recent (newest closest), size = how finished. Readable at a glance |
| Status shows on the surface | Add | Live = fully lit. Prototype = drawn sparser in the dither, half-finished. Retired = small and dim, out in an outer belt |
| Fly to a planet | Add | Click a planet: the camera eases to it, its name wraps around it, a card opens with the description, a preview image and two buttons, "Open site" and "View code". Nothing opens in a new tab by surprise |
| Link per planet | Add | The address changes to `teenam.github.io/#voice-studio`, so you can send someone straight to one project. Back returns to the whole system |
| Keyboard | Add | Arrow keys move between planets, Enter selects, Escape returns |
| List view | Add | One button folds the orbits into a plain list of projects. The default on very small screens, and what search engines and screen readers get |
| Newest-update comet | Add | One comet trails toward the most recently updated project. It replaces the spaceships: it says something |
| Spaceships and particle trails | Drop | Motion that means nothing pulls the eye from the planets |
| Socials as moons | Drop | Moons should belong to their planet. Socials go in a quiet corner of the page |
| Moons | Re-use | A moon can be a notable sub-project or release of its planet, when there is one |
| Hover previews | Add, lazy | A small still or muted 3-second loop in the card, loaded only when the card opens |
| Share image | Add | A dithered render of the system as the link preview, made once at build time |
| Free camera drag and zoom | Limit | A gentle tilt within a range. Free orbiting is what put planets in front of the sun |
| Sound | No | Not worth its cost, and nothing should play aloud by surprise |

## Performance rules

These win over any look. If a visual idea breaks one, the idea goes.

1. **The page works before the 3D does.** The HTML list of projects with your name renders first, with no JavaScript needed. The 3D scene loads after and takes over the space. If WebGL is missing or slow, the list stays.
2. **Small.** Target under 60 KB gzipped of JavaScript for the scene. That rules out React + three.js (about 300 KB). The candidates are a raw WebGL2 build that draws every sphere in one shader pass (spheres are simple to draw without meshes) or OGL (34 KB gzipped, read 2026-12-06). `search-first` picks.
3. **Half resolution plus dither,** as above. Pixel ratio adjusts down if frames drop.
4. **Stops when unseen.** No drawing when the tab is hidden, the scene is scrolled away, or nothing is moving. With reduced motion turned on, nothing moves by itself.
5. **Targets:** readable in under 1.5 s on an iPhone over 4G, 60 fps on the M2 Air, taps answered within 100 ms, Lighthouse performance 95 or more.

## Loading in stages

You asked for a site that shows the basics on a slow connection and morphs into the full scene as more arrives. It works. The trick that makes the morph smooth: **every stage draws the planets in the same places**, so each step changes how things are drawn, not where they are.

| Stage | What you see | What it needs | Arrives |
| --- | --- | --- | --- |
| 1. Text | Your name and the project list, in a fallback font matched in size to the final one so nothing jumps when it swaps | The HTML page, about 10 KB | At once, even on 2G |
| 2. Flat map | The solar system seen from straight above: flat circles on orbit lines in the final inks, labels in place, clickable. Drawn at build time as SVG inside the page | Part of the same HTML, no JavaScript | At once |
| 3. Scene | The 3D scene draws its first frame from straight above, matching the flat map exactly, and fades in over it. Then the camera tilts down into the final angle while the sun lights the planets and the dither settles from coarse dots to fine | The scene script (under 60 KB) and the blue-noise texture | Usually under 1 s |
| 4. Extras | Preview images in the cards, the share image, the comet | Loaded only when needed | Later or never |

Rules that keep it smooth rather than jumpy:

- **Fast connection: skip the show.** If the scene is ready within about 300 ms, the flat map never appears; the page goes straight to the settle-in motion.
- **Never morph while someone is busy.** If a visitor has a card open or is scrolling the list when the scene arrives, the upgrade waits until they stop.
- **Once, short.** The tilt-and-light morph runs once, about 0.8 s, and never in reverse.
- **Judged by what arrives, not by guessing.** Browsers' connection-speed hints are missing in Safari, so the page upgrades when the script and texture actually load. Data saver or reduced motion keeps the flat map and skips the morph.
- **A weak GPU stays flat.** If the first frames of the scene run slowly, it never fades in, so the visitor keeps the flat map rather than a stuttering 3D one.

Cost: a small build script that draws the flat map from `projects.json` with the same layout code as the scene. The flat map is also the Star chart fallback, so one piece of work covers both.

## Build (2026-12-07)

On branch `rebuild` of `Teenam/teenam.github.io`, started empty (no old code), local copy `~/Developer/teenam.github.io`, dev server `teenam-hub` on port 5200. Live since 2026-12-07: the tree was copied to `main` and deploys through a GitHub Actions workflow; the old site stays on tag `old-site`. Font subset to 35 KB. Gradients are used only where they do a job (eased scrims, a stage-tag tint, a paper falloff), after a side-by-side comparison with mymind; see [[Gradient craft]].

**Scene pass (2026-12-07, live).** Planets wear their apps' colours (Voice Studio coral, Nghe iOS orange, Photos periwinkle) and are sized by app code (119, 60 and 103 KB from GitHub's language stats, log scale). Each has one extra: Photos has rings, Voice Studio two moons, Nghe a satellite. All three have an atmosphere glow and clouds. Labels are 5×7 pixel capitals drawn in the scene. Film ships fly between the planets as pixel sprites (X-wing, Millennium Falcon, TIE fighter, USS Enterprise, Planet Express Ship, Discovery One), credited at `#credits`. Stars take real spectral colours and sizes; three dithered galaxies sit in the background. The sun's name band is tilted toward the default view (it was squashed to 7 px at the phone's steep angle). Orbits are 1.5× faster; the fly-to is slower while the card keeps its speed. Card corners 14 px, button 10 px. JavaScript 13.0 KB compressed (was 7.7 KB); the shader takes about 0.2 ms a frame at 800×500 on the M-series Mac.

| Part | What it does |
| --- | --- |
| `projects.json` | Name, intro line, socials, projects. Adding a project is one entry |
| `src/layout.ts` | Orbits (newest closest), sizes, camera maths; shared by the build and the browser so the flat map and the 3D scene line up exactly |
| `vite.config.ts` | Writes the project list and the flat SVG map into the HTML at build time (stages 1 and 2, no JavaScript needed) |
| `src/shader.ts` | One WebGL2 pass: ray-traced sun and planets, light from the sun only, planet-on-planet shadows, dashed orbits, stars, blue-noise dither, name bands traced per pixel |
| `src/main.ts` | Loading stages and the tilt morph, labels as real buttons, fly-to and the card, `#id` links, arrow keys, list view, a speed probe that keeps weak GPUs on the flat map |
| `DESIGN.md`, `AGENTS.md` | Tokens with the reason for each; rules for the next agent |

Checked in the browser pane at 1440×900, 1280×800 and 375×812: the morph, the name band on the sun, fly-to with the selected planet's name wrapped round it, hopping between planets with the arrow keys, the list view, the phone bottom sheet. Sizes: JavaScript 7.6 KB, CSS 2.1 KB, HTML 1.7 KB, noise 4 KB (all gzipped); the font is 90 KB and is the biggest file.

Not done yet: YouTube link (missing), subsetting the font, the comet, status shown on the planet surface, previews in the card, the share image, a real-iPhone run, a Lighthouse score. The rung was **build**: the scene is only spheres and one shader, so a 3D library (OGL 34 KB, three.js 186 KB) would have added weight for nothing.

## Plan

1. **Search first** (`search-first`). Check: maintained dither shaders (blue-noise post passes, existing three.js and OGL examples), raw WebGL2 sphere rendering by ray-sphere tests, OGL, a blue-noise texture source, a curved-text-on-sphere technique, and existing solar-system portfolios for anything worth adopting. Name what was searched; choose the rung (adopt, wrap, adapt or build).
2. **You answer** the open questions below.
3. **Write `projects.json`** with real entries, your name and socials.
4. **Build on a branch,** not over the live site. Project sites come from their own repos, so they keep working when the root site is replaced.
5. **Stages 1 and 2 first:** the HTML list and the flat map, complete and fast on their own.
6. **Scene on grey spheres:** camera framing, selection, fly-to, keyboard, links per planet. Screenshots on desktop and the mobile preset.
7. **The look and the morph:** single light, dither pass at half resolution, inks, the name band on the sun, the comet, then the flat-map-to-scene morph.
8. **Check:** Lighthouse, frame rate on the Mac, a phone-sized run, keyboard-only walk, reduced motion.
9. **Swap:** deploy to the root, keep the old site on a tag so it can come back.

Then stop until you say go.

## Content (decided 2026-12-06)

- **Name:** teenam, for now.
- **Socials:** Instagram [@teenamty](https://www.instagram.com/teenamty/) and X [@teenamty](https://x.com/teenamty) (both checked live 2026-12-06), and YouTube. The YouTube link is still missing: `youtube.com/@teenamty` returns 404.
- **Which projects:** only ones with an interface you can use. Clicking a planet must give you something to do, not a GitHub repo page. Checked 2026-12-06:

| Project | Live at | On the hub? |
| --- | --- | --- |
| Nghe, Japanese clip feed ([[Japanese immersion feed app]]) | `teenam.github.io/nghe/` (was `kiku-poc/` until the rename on 2026-12-08) | Yes |
| Voice Studio ([[Voiceover recording studio app]]) | `teenam.github.io/voice-studio/` | Yes |
| Photo portfolio (`My-website`) | `teenam.github.io/My-website/` | Yes |
| `new-site`, `hello-world` | No Pages site (404) | No |
| `ux-pocs` | Private repo, no public site | No, until something in it is published |

Three planets is a small system. The layout must look deliberate at three and still work at ten, so new projects only need a line in `projects.json`.

- **Inks:** three, as a test: paper `#F1E9DA`, sun `#FF8A3D`, cool `#6F8FD8`, on space `#0A0F1F`. Two inks stays the fallback if three looks busy.

## Exchanges so far

What you asked and what was decided, so a new agent doesn't need the chat.

| Date | You said | Decided |
| --- | --- | --- |
| 2026-12-06 | Find the solar system hub on GitHub, write down its purpose and design; clean-room rebuild with better visuals; plan only | Found `teenam.github.io`. Code under `src/` stays unread. Brief written here |
| 2026-12-06 | Add tasteful dithering | One blue-noise dither pass on shading only, two or three inks, at half resolution for speed |
| 2026-12-06 | "The flat 3D looks like a bad Unity project" | Cause named: even lighting, random colours, default shading. Fix: the sun as the only light, limited inks, dither |
| 2026-12-06 | Bend text around the planets, Universal-logo style | Challenged: unreadable on every planet. Kept for your name on the sun and for the selected planet; plain labels elsewhere |
| 2026-12-06 | Think of new features; keep the solar system idea | Fly-to with a card, a link per planet, keyboard, list view, meaningful distance and size, status on the surface, a comet for the newest update. Spaceships and social moons dropped |
| 2026-12-06 | Performance first, don't trade responsiveness for looks | HTML first, under 60 KB of scene JavaScript, React + three.js ruled out, drawing stops when unseen |
| 2026-12-06 | Note the exchanges in a doc, in the repo too | This section; repo copy at `docs/rebuild-brief.md` |
| 2026-12-06 | Adapt to loading speed: show basics on a slow connection, morph smoothly into the full scene | Four stages that keep planets in the same places (text, flat map, scene, extras). Skip the flat map on fast loads, never morph mid-interaction, weak GPUs stay flat |
| 2026-12-06 | Name teenam; socials Instagram, X (@teenamty) and YouTube; only projects with a usable interface; test three inks | Three planets: Nghe, Voice Studio, photo portfolio. YouTube link still needed |
| 2026-12-07 | "You haven't added a dithering filter; still unprofessional. Overhaul the design, avoid AI taste" | Nothing had been built yet; the live site was still the old one. Taken as go: rebuilt clean-room on the `rebuild` branch with the dither, the masthead and map key, the paper card, and fly-to with the name wrapped round the planet |
| 2026-12-07 | Don't make hard rules for the non-AI look; compare against mymind; gradients aren't the tell, bad ones are; subset the font; push live | Tells note rewritten as done-badly vs done-well with a mymind column. [[Gradient craft]] written from mymind, four tutorials and blogs. Stage tag and eased oklch scrims added. Font 90 → 35 KB. Pushed live; old site on tag `old-site` |
| 2026-12-07 | Pixel labels, faster orbits, slower fly-to, moons/rings/satellites, pop-culture ships as pixel sprites, real star colours, galaxies, size by code, optically consistent corners, the sun's name easy to see, app colours, atmosphere and clouds, no bloat | Challenged the film ships (other people's designs on a public site); you chose them anyway, credited. Size by code: true scale left all three nearly equal, so app code only, log-spread. All built; 13 KB of JavaScript |

## Related
- [[Voiceover recording studio app]] — one of the project sites the hub links to, already served under this domain.
- [[Japanese immersion feed app]] — another project site under this domain.
- [[iOS interface design]] — the motion and layout rules the phone view should follow.
- [[Reusable motion assets]] — the vault's existing notes on motion that holds up.
- [[AI-generated UI tells]] — the checklist the rebuild was held against.
- [[AI Hub]] — the other old project judged too sloppy to reuse; same clean-room rule.
- [[Gradient craft]] — how the scrims, tag tint and card falloff were built.
- [[Real-time shadow rendering]] — shadow methods, for planets shadowing each other under one light.
