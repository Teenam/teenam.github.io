// Trim Archivo to the characters the site can show. Keeps both variable axes.
// Run after changing projects.json if it adds unusual characters: node scripts/subset-font.mjs
import subsetFont from 'subset-font';
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2');
let text = '';
for (let c = 0x20; c < 0x7f; c++) text += String.fromCharCode(c);           // basic Latin
text += '‘’“”–—…·×°€£ ';                                                    // common punctuation
text += readFileSync('projects.json', 'utf8');                              // anything in the content
const out = await subsetFont(src, text, { targetFormat: 'woff2', variationAxes: { wght: { min: 400, max: 800 }, wdth: { min: 100, max: 125 } } });
writeFileSync('public/fonts/archivo.woff2', out);
console.log(`archivo.woff2: ${src.length} → ${out.length} bytes`);
