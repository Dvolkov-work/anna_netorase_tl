import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK = import.meta.dirname;
const WWW = process.env.GAME_WWW || path.resolve(WORK, '../Anna Netorase-1.4.3-win/resources/app/www');
const { REGISTRIES } = await import(pathToFileURL(path.join(WWW, 'js/registry.js')).href);

const existing = new Set([
  ...Object.keys(JSON.parse(fs.readFileSync(`${WORK}/master_en/master_content.json`, 'utf8'))),
  ...Object.keys(JSON.parse(fs.readFileSync(`${WORK}/master_en/ui_all.json`, 'utf8'))),
]);

const extra = {};
function add(s) {
  if (typeof s !== 'string') return;
  const t = s.trim();
  if (!t || !/[a-zA-Z]/.test(t)) return;
  if (existing.has(t) || existing.has(s) || t in extra) return;
  if (/^(img\/|audio\/|assets\/|#|\.\/|http|[a-z0-9_.-]+\.(png|jpg|jpeg|webp|mp3|ogg|wav|js|css|json)$)/i.test(t)) return;
  if (/^[a-z0-9_.:/\s-]+$/.test(t) && !/\s/.test(t)) return;
  if (/^(camera |anna |you |mara |hale |boss |guest |flag |emit |room |door |confine |release |routines |sfx |vfx |wait |time |item |task |story |dialog |chat |cutscene |miniscene |offscreen |outfit |expression |macroscene |place |character )/.test(t)) return;
  extra[t] = '';
}

// 1. REGISTRIES function literals (only strings with spaces or sentence punctuation, excluding ${...} templates which go into DYNAMIC_RULES)
function walkFn(val) {
  if (typeof val === 'function') {
    const src = val.toString();
    for (const m of src.matchAll(/(["'`])((?:\\.|(?!\1|\$\{).){2,240})\1/g)) {
      const s = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"').trim();
      if (/\s/.test(s) || /^[A-Z][a-z]{2,}[.!?…]*$/.test(s)) {
        if (s.startsWith('notify ')) add(s.slice(7));
        else if (s.startsWith('log ')) add(s.slice(4));
        else add(s);
      }
    }
  } else if (Array.isArray(val)) val.forEach(walkFn);
  else if (val && typeof val === 'object') Object.values(val).forEach(walkFn);
}
walkFn(REGISTRIES);

// 2. Static HTML text inside >...< in js/ui/*.js, js/*.js, index.html
for (const dir of [path.join(WWW, 'js/ui'), path.join(WWW, 'js')]) {
  for (const fn of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, fn), 'utf8');
    for (const m of src.matchAll(/>([^<>{}`$\n]{2,140})</g)) {
      const t = m[1].trim();
      if (/[a-zA-Z]/.test(t) && !/^(&[a-z]+;|[0-9.\s+/%-]+)$/.test(t)) {
        add(t);
      }
    }
  }
}

// 3. teststarts.js & starts.js
for (const fn of ['starts.js', 'teststarts.js']) {
  const src = fs.readFileSync(path.join(WWW, 'js/data', fn), 'utf8');
  for (const m of src.matchAll(/(["'`])((?:\\.|(?!\1|\$\{).){4,400})\1/g)) {
    const s = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"').trim();
    if (/\s+[a-zA-Z]/.test(s)) add(s);
  }
}

fs.writeFileSync(`${WORK}/master_en/en_extra2.json`, JSON.stringify(extra, null, 2), 'utf8');
console.log('Extracted extra2 strings:', Object.keys(extra).length);
