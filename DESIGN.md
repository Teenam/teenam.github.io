# Design

## Inks
Four colours, each with one job. Nothing else appears on the page.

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

## Type
Archivo (variable, width axis), self-hosted. One family; width carries the hierarchy.

| Use | Width | Weight | Size |
| --- | --- | --- | --- |
| Name bands in the scene, card title, list names | 125% | 760–800 | 30–44 px |
| Wordmark | 125% | 720 | 22 px |
| Planet labels | 112% | 560 | 14 px |
| Body, intro | 100% | 400 | 15 px |
| Meta, key | 100% | 400 | 12–13 px |

Sentence case everywhere. Capitals only inside the scene's name bands, where they act as a logo.

## Shapes
Radius by role: card 6 px (10 px top corners as a phone sheet), primary button 3 px, close button round. No shadows, no glass. Gradients only where they do a job: eased scrims behind corner text, a tint on the stage tag, a slight light falloff across the paper card. Mix them in oklch, ease the stops, and let dither or grain hide banding on large areas. A gradient that is only decoration (purple to blue at 135°) does not belong here.

## Motion
- Load: flat map → tilt + light + dither settle, 1.1 s, ease-out, once.
- Select: camera glides to the planet, orbit time eases to a stop, card rises 8 px over 240 ms.
- The sun's name band turns slowly; with reduced motion nothing moves by itself.
