import { readFileSync, writeFileSync } from 'node:fs';
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const code = ['offset.mjs', 'fixtures.mjs', 'app.mjs']
  .map((name) =>
    read(name)
      .replace(/^import .*?;\s*$/gm, '')
      .replace(/\bexport /g, ''),
  )
  .join('\n');
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bevel offset events · 2D experiment</title>
<style>
:root{font:15px/1.5 system-ui,sans-serif;color:#203035;background:#f4f6f5}body{max-width:1450px;margin:0 auto;padding:28px}h1{font-size:27px;margin:0}p{margin:8px 0;color:#526267}.tag{font-size:12px;text-transform:uppercase;letter-spacing:.13em;color:#137c63}.controls{display:flex;flex-wrap:wrap;gap:24px;padding:20px 0;align-items:end}label{display:flex;flex-direction:column;gap:5px}input{width:240px;accent-color:#137c63}select,button{font:inherit;padding:7px 10px;border:1px solid #c9d4cf;border-radius:6px;background:white;color:inherit}button{cursor:pointer}.plots{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.panel{border:1px solid #d6dfdb;border-radius:10px;background:white;overflow:hidden}.panel h2{font-size:17px;margin:12px 16px}.panel svg{display:block;width:100%;height:380px;touch-action:none}.metrics{font-size:12px;margin:10px 14px}.metrics div+div{font-weight:600;margin-top:3px}.details{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:20px;padding:18px;background:#fff;border-radius:10px}h3{margin:0 0 8px;font-size:16px}.event-row{display:block;width:100%;text-align:left;margin:4px 0;font:13px ui-monospace,monospace}.passed{background:#e5f3ed;border-color:#95b9a7}#status{font:13px ui-monospace,monospace;color:#137c63}.footer{font-size:12px;margin-top:16px}output{font-variant-numeric:tabular-nums}@media(max-width:850px){.plots{grid-template-columns:1fr}.details{grid-template-columns:1fr}.panel svg{height:320px}body{padding:16px}}
</style>
<header><div class="tag">Isolated geometry spike</div><h1>What happens when an offset edge disappears?</h1><p>Compare raw winding fill, clipped corners, and local edge-collapse handling. Dashed lines show the original outline.</p></header>
<div class="controls"><label>Fixture<select id="case"></select></label><label>Offset distance <output id="value"></output><input id="width" type="range" min="0" max=".08" step="0.0000001"></label><label>Miter limit <output id="limit-value"></output><input id="limit" type="range" min="1" max="4" step=".1" value="1.1"></label><button id="before">Before first collapse</button><button id="after">After first collapse</button></div>
<p id="note"></p><p id="status"></p>
<main class="plots">${[
  ['raw', 'Raw offset'],
  ['clip', 'Clipped miter'],
  ['event', 'Local edge events'],
]
  .map(
    ([id, title]) =>
      `<section class="panel"><h2>${title}</h2><svg id="${id}" role="img" aria-label="${title}"></svg><div class="metrics"><div id="${id}-metrics"></div><div id="${id}-winding"></div></div></section>`,
  )
  .join('')}</main>
<div class="details"><section><h3>Collapse event history</h3><div id="events"></div></section><section><h3>Inspect winding</h3><p id="probe"></p><p>Move over any plot to probe all three. Fill follows the nonzero winding rule. Openings use an enclosing material region, so their boundary winding −1 means empty.</p><p id="boundary-note"></p><p>This is a 2D prototype. The production library and 3D bevel mesh are unchanged.</p></section></div>
<p class="footer">M fixture: exact bundled Open Sans Bold MODEL outline at scale .8. No runtime network requests or external dependencies; this HTML opens directly from disk.</p>
<script type="module">${code.replace(/<\/script/gi, '<\\/script')}</script></html>`;
writeFileSync(new URL('./index.html', import.meta.url), html);
