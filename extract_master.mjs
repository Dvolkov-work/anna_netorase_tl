import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK = import.meta.dirname;
const WWW = process.env.GAME_WWW || path.resolve(WORK, '../Anna Netorase-1.4.3-win/resources/app/www');
const { REGISTRIES } = await import(pathToFileURL(path.join(WWW, 'js/registry.js')).href);

const OUT_DIR = path.join(WORK, 'master_en');
fs.mkdirSync(OUT_DIR, { recursive: true });

const unique = new Map(); // en -> { count, kinds: Set }
function addText(kind, text) {
  if (typeof text !== 'string') return;
  const trimmed = text.trim();
  if (!trimmed || !/[a-zA-Z]/.test(trimmed)) return;
  if (!unique.has(text)) {
    unique.set(text, { count: 0, kinds: new Set() });
  }
  const rec = unique.get(text);
  rec.count++;
  rec.kinds.add(kind);
}

// 1. dialogs: script lines, choices[].label, reply, text, title
function scanDialogScript(kind, node) {
  if (typeof node === 'string') {
    addText(kind, node);
  } else if (Array.isArray(node)) {
    node.forEach((x) => scanDialogScript(kind, x));
  } else if (node && typeof node === 'object') {
    if (typeof node.text === 'string') addText(kind, node.text);
    if (typeof node.label === 'string') addText(kind, node.label);
    if (typeof node.reply === 'string') addText(kind, node.reply);
    if (Array.isArray(node.choices)) {
      node.choices.forEach((c) => scanDialogScript(kind, c));
    }
    if (node.then) scanDialogScript(kind, node.then);
    if (node.else) scanDialogScript(kind, node.else);
    if (node.script) scanDialogScript(kind, node.script);
  }
}

for (const d of Object.values(REGISTRIES.dialogs)) {
  scanDialogScript('dialogs', d.script);
}

// 2. chats: script lines, choices
for (const c of Object.values(REGISTRIES.chats)) {
  scanDialogScript('chats', c.script);
}

// 3. cutscenes & beats: only log/notify strings, or obj.say / obj.notify / obj.log
function scanSteps(kind, arr) {
  if (!Array.isArray(arr)) return;
  for (const s of arr) {
    if (typeof s === 'string') {
      if (s.startsWith('notify ')) addText(kind, s.slice(7));
      else if (s.startsWith('log ')) addText(kind, s.slice(4));
    } else if (s && typeof s === 'object') {
      if (typeof s.say === 'string') addText(kind, s.say);
      if (typeof s.notify === 'string') addText(kind, s.notify);
      if (typeof s.log === 'string') addText(kind, s.log);
      if (s.then) scanSteps(kind, s.then);
      if (s.else) scanSteps(kind, s.else);
    }
  }
}

for (const c of Object.values(REGISTRIES.cutscenes)) scanSteps('cutscenes', c.steps);
for (const b of Object.values(REGISTRIES.beats)) scanSteps('beats', b.do);

// 4. tasks: title, desc, source
for (const t of Object.values(REGISTRIES.tasks)) {
  addText('tasks', t.title);
  addText('tasks', t.desc);
  addText('tasks', t.source);
}

// 5. actions: name, desc, label
for (const a of Object.values(REGISTRIES.actions)) {
  addText('actions', a.name);
  addText('actions', a.desc);
  addText('actions', a.label);
}

// 6. storylines: title, stages[*].title, stages[*].log
for (const st of Object.values(REGISTRIES.storylines)) {
  addText('storylines', st.title);
  if (st.stages) {
    for (const stage of Object.values(st.stages)) {
      addText('storylines', stage.title);
      addText('storylines', stage.log);
    }
  }
}

// 7. items, jobs, characters
for (const it of Object.values(REGISTRIES.items)) {
  addText('items', it.name);
  addText('items', it.desc);
}
for (const jb of Object.values(REGISTRIES.jobs)) {
  addText('jobs', jb.name);
  addText('jobs', jb.desc);
}
for (const ch of Object.values(REGISTRIES.characters)) {
  addText('characters', ch.name);
  addText('characters', ch.desc);
}

// 8. maps: map.name, locations[*].name, locations[*].desc, rooms[*].name
for (const mp of Object.values(REGISTRIES.maps)) {
  addText('maps', mp.name);
  if (mp.locations) {
    for (const loc of Object.values(mp.locations)) {
      addText('maps', loc.name);
      addText('maps', loc.desc);
    }
  }
  if (mp.rooms) {
    for (const rm of Object.values(mp.rooms)) {
      if (rm && typeof rm === 'object') addText('maps', rm.name);
    }
  }
}

// 9. talk: rules[].text / say
for (const rules of Object.values(REGISTRIES.talk)) {
  if (Array.isArray(rules)) {
    for (const r of rules) {
      if (r && typeof r === 'object') {
        addText('talk', r.text);
        addText('talk', r.say);
      }
    }
  }
}

// 10. vfx: sound words (e.g. text / word)
for (const vf of Object.values(REGISTRIES.vfx)) {
  if (typeof vf === 'string') addText('vfx', vf);
  else if (vf && typeof vf === 'object') {
    addText('vfx', vf.text);
    addText('vfx', vf.word);
  }
}

const out = {};
let totalWords = 0;
for (const [en, info] of unique.entries()) {
  out[en] = '';
  totalWords += en.trim().split(/\s+/).length;
}

fs.writeFileSync(path.join(OUT_DIR, 'en_unique.json'), JSON.stringify(out, null, 2), 'utf8');
console.log(`Extracted ${unique.size} unique translatable strings (${totalWords} words) -> ${path.join(OUT_DIR, 'en_unique.json')}`);
