# Design

## Inks
Four colours run the page and the sun, each with one job. Inside the scene three more sources add colour: each planet wears its own app's colours (`colors` in `projects.json`: dark, accent, light, read from the app's CSS), stars take their real spectral tints (O/B blue to K/M orange, mostly warm and faint), and the ship sprites carry their own three-colour palettes.

| Ink | Hex | Job |
| --- | --- | --- |
| Space | `#0A0F1F` | Background, night sides, text on the paper card |
| Cool | `#6F8FD8` | Orbits, rim light on night sides, the map key |
| Sun | `#FF8A3D` | Sun glow, the selected planet's name, focus rings |
| Paper | `#F1E9DA` | Lit surfaces, main text, the project card |

## Dither
- One pass in the fragment shader, blue-noise threshold (`public/bluenoise.bin`, 64×64, void-and-cluster, made by `scripts/bluenoise.mjs`).
- Cell: 2 CSS px. Shading is computed once per cell; lettering is traced per pixel so type stays sharp.
- Dither only on shading and glow. Never on HTML text, the card or buttons.
- On load the cell settles from 8 px to 2 px as the camera tilts. That is the page's one motion moment.

## The pixel grid
Stars, galaxies, ship sprites and planet labels sit on a fixed 2-CSS-px grid, the same size as the dither cell, so the whole scene reads as one pixel picture.
- Labels: 5×7 pixel capitals (`src/sprites.ts`) with a one-texel dark outline. The HTML buttons stay underneath, transparent, for taps, keyboard and screen readers.
- Ships: 1-bit-style sprites, one texel per cell, no 3D models. Top views turn to face where they fly, side views mirror, the TIE fighter stays front-on. Each leaves a dithered engine trail.
- The film ships are fan pixel art, credited at `#credits` (generated from the `credit` field of each sprite).

## Planets
- Size from app code (bytes from GitHub's language stats, Python tooling left out; `npm run sizes`), log scale, spread to 0.75–1.1 so differences show.
- Each has one extra: rings (dithered, with the gap, shadowed both ways), moons (grey, casting shadows), or an orbiting satellite sprite.
- Atmosphere: the sunlit limb and a thin halo past the edge glow in the planet's accent. Clouds: a second, faster noise layer, bright where lit.

## Type
Archivo (variable, width axis), self-hosted. One family; width carries the hierarchy.

| Use | Width | Weight | Size |
| --- | --- | --- | --- |
| Name bands in the scene, card title, list names | 125% | 760–800 | 30–44 px |
| Wordmark | 125% | 720 | 22 px |
| Planet labels (before the scene loads) | 112% | 600 | 13 px |
| Body, intro | 100% | 400 | 15 px |
| Meta, key | 100% | 400 | 12–13 px |

Sentence case everywhere. Capitals only inside the scene: the name bands, where they act as a logo, and the pixel labels.

## Shapes
Radius by role, judged by eye at each element's size (a small radius reads sharper on a big card than on a small button): card 14 px (18 px top corners as a phone sheet), primary button 10 px, stage tag a full pill, close button round. No shadows, no glass. Gradients only where they do a job: eased scrims behind corner text, a tint on the stage tag, a slight light falloff across the paper card. Mix them in oklch, ease the stops, and let dither or grain hide banding on large areas. A gradient that is only decoration (purple to blue at 135°) does not belong here.

## Motion
- Load: flat map → tilt + light + dither settle, 1.1 s, ease-out, once.
- Select: camera glides to the planet (ease rate 3.4/s, slower than the card on purpose), orbit time eases to a stop, card rises 8 px over 240 ms.
- Orbits: 0.09 / orbit^1.5 rad/s. Ships cross between planets along arcs round the sun, 10–16 s each, two at a time.
- The sun's name band is tilted toward the default camera and only sways a little, so it is never turned away. With reduced motion nothing moves by itself (`?motion` overrides this in dev only).
