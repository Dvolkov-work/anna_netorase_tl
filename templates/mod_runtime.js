let liveState = null;

function escReg(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getProfileNames() {
  const p = liveState?.profile || {};
  const anna = (typeof p.anna === 'string' && p.anna.trim()) || 'Anna';
  const name = (typeof p.name === 'string' && p.name.trim()) || 'Charly';
  const guestReal = (typeof p.guest === 'string' && p.guest.trim()) || 'Marcus';
  const guest = liveState?.flags?.bullRevealed ? guestReal : 'Someone';
  return { anna, name, guest, guestReal };
}

function refillStr(str, names = getProfileNames()) {
  return str
    .replace(/\{anna\}/g, names.anna)
    .replace(/\{name\}/g, names.name)
    .replace(/\{guest\}/g, names.guest);
}

function trUi(s) {
  if (typeof s !== 'string') return s;
  const trimmed = s.trim();
  if (!trimmed) return s;
  const exact = CONTENT_MAP[trimmed] ?? UI_MAP[trimmed];
  if (exact && exact !== trimmed) return exact;

  const names = getProfileNames();
  const hasPlaceholders = /\{(?:anna|name|guest)\}/.test(trimmed);
  const unfill = (txt, gName) => txt
    .replace(new RegExp(`\\b${escReg(names.anna)}\\b`, 'g'), '{anna}')
    .replace(new RegExp(`\\b${escReg(names.name)}\\b`, 'g'), '{name}')
    .replace(new RegExp(`\\b${escReg(gName)}\\b`, 'g'), '{guest}');

  const unfilled = unfill(trimmed, names.guestReal);
  if (unfilled !== trimmed) {
    const uExact = CONTENT_MAP[unfilled] ?? UI_MAP[unfilled];
    if (uExact && uExact !== unfilled) return hasPlaceholders ? uExact : refillStr(uExact, names);
  }
  if (trimmed.includes('Someone')) {
    const altUnfilled = unfill(trimmed, 'Someone');
    if (altUnfilled !== trimmed) {
      const sExact = CONTENT_MAP[altUnfilled] ?? UI_MAP[altUnfilled];
      if (sExact && sExact !== altUnfilled) {
        return hasPlaceholders ? sExact : refillStr(sExact, { ...names, guest: 'Someone' });
      }
    }
  }
  for (const [re, fn] of DYNAMIC_RULES) {
    const m = trimmed.match(re);
    if (m) return fn(...m);
  }
  let out = unfilled;
  for (const [re, rep] of FRAGMENT_RULES) {
    out = out.replace(re, rep);
  }
  if (out !== unfilled) {
    return hasPlaceholders ? out : refillStr(out, names);
  }
  return s;
}

function tr(s) {
  if (typeof s !== 'string') return s;
  return CONTENT_MAP[s] ?? UI_MAP[s] ?? trUi(s);
}

function wrapStrOrFn(val) {
  if (typeof val === 'string') return tr(val);
  if (typeof val === 'function') {
    return function (...args) {
      const res = val.apply(this, args);
      if (typeof res === 'string') return trUi(res);
      if (Array.isArray(res)) return translateDialogNode(res);
      return res;
    };
  }
  return val;
}

function translateDialogNode(node) {
  if (typeof node === 'string') return tr(node);
  if (typeof node === 'function') return wrapStrOrFn(node);
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) node[i] = translateDialogNode(node[i]);
    return node;
  }
  if (node && typeof node === 'object') {
    if (typeof node.text === 'string' || typeof node.text === 'function') node.text = wrapStrOrFn(node.text);
    else if (Array.isArray(node.text)) node.text = translateDialogNode(node.text);
    if (typeof node.label === 'string' || typeof node.label === 'function') node.label = wrapStrOrFn(node.label);
    if (typeof node.reply === 'string' || typeof node.reply === 'function') node.reply = wrapStrOrFn(node.reply);
    if (typeof node.title === 'string' || typeof node.title === 'function') node.title = wrapStrOrFn(node.title);
    if (typeof node.desc === 'string' || typeof node.desc === 'function') node.desc = wrapStrOrFn(node.desc);
    if (node.choices) translateDialogNode(node.choices);
    if (node.choose) translateDialogNode(node.choose);
    if (node.then) translateDialogNode(node.then);
    if (node.else) translateDialogNode(node.else);
    if (node.script) translateDialogNode(node.script);
  }
  return node;
}

function translateTransition(trObj) {
  if (!trObj || typeof trObj !== 'object') return;
  if (typeof trObj.title === 'string') trObj.title = tr(trObj.title);
  if (typeof trObj.subtitle === 'string') trObj.subtitle = tr(trObj.subtitle);
  if (typeof trObj.done === 'string') trObj.done = tr(trObj.done);
  if (typeof trObj.note === 'string') trObj.note = tr(trObj.note);
  if (typeof trObj.text === 'string') trObj.text = tr(trObj.text);
  else if (Array.isArray(trObj.text)) {
    for (let j = 0; j < trObj.text.length; j++) {
      if (typeof trObj.text[j] === 'string') trObj.text[j] = tr(trObj.text[j]);
    }
  }
  if (Array.isArray(trObj.pages)) {
    for (const pg of trObj.pages) {
      if (!pg || typeof pg !== 'object') continue;
      translateTransition(pg);
      if (Array.isArray(pg.people)) {
        for (const p of pg.people) {
          if (p && typeof p.line === 'string') p.line = tr(p.line);
        }
      }
    }
  }
}

function cloneAndTranslateTransition(trObj) {
  if (!trObj || typeof trObj !== 'object') return trObj;
  const copy = Object.assign({}, trObj);
  if (Array.isArray(copy.text)) copy.text = copy.text.slice();
  if (Array.isArray(copy.pages)) copy.pages = copy.pages.map(pg => pg && typeof pg === 'object' ? cloneAndTranslateTransition(pg) : pg);
  if (Array.isArray(copy.people)) copy.people = copy.people.map(p => p && typeof p === 'object' ? Object.assign({}, p) : p);
  translateTransition(copy);
  return copy;
}

function translateOneStep(s) {
  if (typeof s === 'string') {
    if (s.startsWith('notify ')) return 'notify ' + tr(s.slice(7));
    if (s.startsWith('log ')) return 'log ' + tr(s.slice(4));
    if (s.startsWith('confine ')) return 'confine ' + tr(s.slice(8));
    const mm = s.match(/^(miniscene\s+)"([^"]+)"([\s\S]*)$/i);
    if (mm) return mm[1] + '"' + tr(mm[2]) + '"' + mm[3];
    const sm = s.match(/^(\w+\s+says\s+(?:\[[^\]]+\]\s+)?)([\s\S]+)$/);
    if (sm) return sm[1] + tr(sm[2]);
    if (/^[a-zA-Z_]\w*(?:\([^)]*\))?:\s/.test(s)) return tr(s);
    return s;
  }
  if (typeof s === 'function') {
    return function (...args) {
      const res = s.apply(this, args);
      return translateOneStep(res);
    };
  }
  if (s && typeof s === 'object') {
    const out = Object.assign({}, s);
    for (const k of ['say', 'notify', 'log', 'line', 'note', 'title', 'confine']) {
      if (typeof out[k] === 'string') out[k] = tr(out[k]);
    }
    if (out.notify && typeof out.notify === 'object' && typeof out.notify.text === 'string') {
      out.notify = Object.assign({}, out.notify, { text: tr(out.notify.text) });
    }
    if (out.say && typeof out.say === 'object' && typeof out.say.text === 'string') {
      out.say = Object.assign({}, out.say, { text: tr(out.say.text) });
    }
    if (out.miniscene && typeof out.miniscene === 'object' && typeof out.miniscene.text === 'string') {
      out.miniscene = Object.assign({}, out.miniscene, { text: wrapStrOrFn(out.miniscene.text) });
    }
    if (typeof out.text === 'string') out.text = tr(out.text);
    else if (Array.isArray(out.text)) {
      out.text = out.text.map(t => typeof t === 'string' ? tr(t) : t);
    }
    if (Array.isArray(out.dialog)) {
      out.dialog = translateDialogNode(out.dialog.slice());
    }
    if (out.transition) out.transition = cloneAndTranslateTransition(out.transition);
    if (Array.isArray(out.then)) { out.then = out.then.slice(); translateSteps(out.then); }
    if (Array.isArray(out.else)) { out.else = out.else.slice(); translateSteps(out.else); }
    return out;
  }
  return s;
}

function translateSteps(arr) {
  if (!Array.isArray(arr)) return;
  for (let i = 0; i < arr.length; i++) {
    arr[i] = translateOneStep(arr[i]);
  }
}

function translateOffscreenCue(c) {
  if (!c || typeof c !== 'object') return c;
  let out = c;
  if (typeof c.notify === 'string') {
    out = Object.assign({}, out, { notify: tr(c.notify) });
  } else if (c.notify && typeof c.notify === 'object' && typeof c.notify.text === 'string') {
    out = Object.assign({}, out, { notify: Object.assign({}, c.notify, { text: tr(c.notify.text) }) });
  }
  if (c.miniscene && typeof c.miniscene === 'object' && typeof c.miniscene.text === 'string') {
    out = Object.assign({}, out, { miniscene: Object.assign({}, c.miniscene, { text: tr(c.miniscene.text) }) });
  }
  return out;
}

function translateRoutineSlot(sl) {
  if (typeof sl === 'function') {
    return function (...args) {
      return translateRoutineSlot(sl.apply(this, args));
    };
  }
  if (sl && typeof sl === 'object') {
    const out = Object.assign({}, sl);
    if (typeof out.say === 'string') out.say = tr(out.say);
    else if (out.say && typeof out.say === 'object' && typeof out.say.text === 'string') {
      out.say = Object.assign({}, out.say, { text: tr(out.say.text) });
    }
    if (Array.isArray(out.steps)) {
      out.steps = out.steps.map(st => translateRoutineSlot(st));
    }
    return out;
  }
  return sl;
}

function patchEntry(kind, entry, id, api) {
  if (kind === 'offscreen') {
    if (typeof entry === 'function') {
      api.content.register(kind, id, function (...args) {
        const res = entry.apply(this, args);
        return Array.isArray(res) ? res.map(translateOffscreenCue) : res;
      });
    } else if (Array.isArray(entry)) {
      for (let i = 0; i < entry.length; i++) entry[i] = translateOffscreenCue(entry[i]);
    } else if (entry && Array.isArray(entry.seq)) {
      entry.seq = entry.seq.map(translateOffscreenCue);
    }
    return;
  }
  if (!entry || typeof entry !== 'object') return;
  if (kind === 'dialogs') {
    if (entry.script) translateDialogNode(entry.script);
  } else if (kind === 'chats') {
    if (typeof entry.title === 'string') entry.title = tr(entry.title);
    if (entry.script) translateDialogNode(entry.script);
  } else if (kind === 'cutscenes') {
    if (entry.steps) translateSteps(entry.steps);
  } else if (kind === 'beats') {
    if (entry.do) translateSteps(entry.do);
  } else if (kind === 'tasks') {
    if (typeof entry.title === 'string') entry.title = tr(entry.title);
    if (typeof entry.desc === 'string') entry.desc = tr(entry.desc);
    if (typeof entry.source === 'string') entry.source = tr(entry.source);
    if (typeof entry.reward === 'function') {
      const origReward = entry.reward;
      entry.reward = function (...args) {
        const res = origReward.apply(this, args);
        return typeof res === 'string' ? trUi(res) : res;
      };
    }
  } else if (kind === 'actions') {
    entry.name = wrapStrOrFn(entry.name);
    entry.desc = wrapStrOrFn(entry.desc);
    entry.label = wrapStrOrFn(entry.label);
    entry.title = wrapStrOrFn(entry.title);
    entry.log = wrapStrOrFn(entry.log);
    if (typeof entry.run === 'function') {
      const origRun = entry.run;
      entry.run = function (...args) {
        const res = origRun.apply(this, args);
        return typeof res === 'string' ? trUi(res) : res;
      };
    }
    if (typeof entry.transition === 'function') {
      const origTr = entry.transition;
      entry.transition = function (...args) {
        return cloneAndTranslateTransition(origTr.apply(this, args));
      };
    } else if (entry.transition && typeof entry.transition === 'object') {
      translateTransition(entry.transition);
    }
  } else if (kind === 'routines') {
    for (const rt of Object.values(entry)) {
      if (rt && rt.slots && typeof rt.slots === 'object') {
        for (const [k, sl] of Object.entries(rt.slots)) {
          rt.slots[k] = translateRoutineSlot(sl);
        }
      }
    }
  } else if (kind === 'storylines') {
    entry.title = wrapStrOrFn(entry.title);
    entry.enter = Array.isArray(entry.enter) ? (translateSteps(entry.enter), entry.enter) : wrapStrOrFn(entry.enter);
    entry.hint = wrapStrOrFn(entry.hint);
    if (entry.stages && typeof entry.stages === 'object') {
      for (const st of Object.values(entry.stages)) {
        if (!st || typeof st !== 'object') continue;
        st.title = wrapStrOrFn(st.title);
        st.log = wrapStrOrFn(st.log);
        st.hint = wrapStrOrFn(st.hint);
        st.text = wrapStrOrFn(st.text);
        if (Array.isArray(st.enter)) translateSteps(st.enter);
        else st.enter = wrapStrOrFn(st.enter);
        if (Array.isArray(st.exit)) translateSteps(st.exit);
        else st.exit = wrapStrOrFn(st.exit);
        if (Array.isArray(st.leave)) translateSteps(st.leave);
        else st.leave = wrapStrOrFn(st.leave);
        if (Array.isArray(st.scene)) translateSteps(st.scene);
        if (Array.isArray(st.leads)) {
          for (const ld of st.leads) {
            if (ld && typeof ld === 'object' && ld.text) ld.text = wrapStrOrFn(ld.text);
          }
        }
        if (typeof st.progress === 'function') {
          const origProg = st.progress;
          st.progress = function (...args) {
            const res = origProg.apply(this, args);
            if (res && typeof res.label === 'string') return Object.assign({}, res, { label: tr(res.label) });
            return res;
          };
        } else if (st.progress && typeof st.progress === 'object' && typeof st.progress.label === 'string') {
          st.progress.label = tr(st.progress.label);
        }
      }
    }
  } else if (kind === 'miniscenes') {
    if (typeof entry.text === 'string') entry.text = tr(entry.text);
    if (typeof entry.title === 'string') entry.title = tr(entry.title);
  } else if (kind === 'items' || kind === 'jobs' || kind === 'characters') {
    entry.name = wrapStrOrFn(entry.name);
    entry.desc = wrapStrOrFn(entry.desc);
  } else if (kind === 'maps') {
    entry.name = wrapStrOrFn(entry.name);
    entry.desc = wrapStrOrFn(entry.desc);
    for (const sub of ['locations', 'rooms', 'doors', 'lamps']) {
      if (entry[sub] && typeof entry[sub] === 'object') {
        for (const obj of Object.values(entry[sub])) {
          if (obj && typeof obj === 'object') {
            obj.name = wrapStrOrFn(obj.name);
            obj.desc = wrapStrOrFn(obj.desc);
          }
        }
      }
    }
  } else if (kind === 'talk' && Array.isArray(entry)) {
    for (const r of entry) {
      if (r && typeof r === 'object') {
        r.text = wrapStrOrFn(r.text);
        r.say = wrapStrOrFn(r.say);
        r.name = wrapStrOrFn(r.name);
        r.desc = wrapStrOrFn(r.desc);
      }
    }
  } else if (kind === 'shots') {
    entry.name = wrapStrOrFn(entry.name);
    entry.caption = wrapStrOrFn(entry.caption);
    entry.hint = wrapStrOrFn(entry.hint);
  } else if (kind === 'keyholes') {
    entry.name = wrapStrOrFn(entry.name);
    entry.hint = wrapStrOrFn(entry.hint);
  } else if (kind === 'vfx') {
    if (Array.isArray(entry.text)) {
      for (let i = 0; i < entry.text.length; i++) {
        if (typeof entry.text[i] === 'string') entry.text[i] = tr(entry.text[i]);
      }
    } else {
      entry.text = wrapStrOrFn(entry.text);
    }
    entry.word = wrapStrOrFn(entry.word);
  }
}

function patchAllRegistries(api) {
  for (const [kind, ids] of Object.entries(KNOWN_IDS)) {
    for (const id of ids) {
      const entry = api.content.get(kind, id);
      if (entry) patchEntry(kind, entry, id, api);
    }
  }
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'CODE', 'PRE']);
let isApplyingDom = false;

function parentTag(node) {
  const p = node.parentElement || node.parentNode;
  return p && p.tagName ? String(p.tagName).toUpperCase() : '';
}

function translateTextNode(node) {
  const raw = node.nodeValue;
  if (!raw) return;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const translated = trUi(trimmed);
  if (!translated || translated === trimmed) return;
  const lead = raw.match(/^\s*/)[0];
  const trail = raw.match(/\s*$/)[0];
  const nextVal = lead + translated + trail;
  if (nextVal !== raw) node.nodeValue = nextVal;
}

function translateElementAttrs(el) {
  if (!el || el.nodeType !== 1) return;
  for (const attr of ['placeholder', 'title', 'data-tip', 'data-tip-title']) {
    const v = el.getAttribute && el.getAttribute(attr);
    if (v) {
      const tv = trUi(v);
      if (tv && tv !== v) el.setAttribute(attr, tv);
    }
  }
}

function translateDomTree(root) {
  if (!root || typeof document === 'undefined' || isApplyingDom) return;
  isApplyingDom = true;
  try {
    if (root.nodeType === 3) {
      const tag = parentTag(root);
      if (tag && !SKIP_TAGS.has(tag)) {
        translateTextNode(root);
      }
      return;
    }
    if (root.nodeType !== 1 || SKIP_TAGS.has(String(root.tagName || '').toUpperCase())) return;
    translateElementAttrs(root);
    const allEls = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[data-tip],[data-tip-title]') : [];
    for (const el of allEls) translateElementAttrs(el);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walker.nextNode())) {
      const tag = parentTag(n);
      if (tag && !SKIP_TAGS.has(tag)) {
        translateTextNode(n);
      }
    }
    const memos = root.matches && root.matches('button.voice-memo[data-audio]')
      ? [root]
      : (root.querySelectorAll ? root.querySelectorAll('button.voice-memo[data-audio]') : []);
    for (const btn of memos) {
      const audioId = btn.getAttribute('data-audio');
      const subText = audioId && MEMO_SUBS[audioId];
      if (!subText) continue;
      const next = btn.nextElementSibling;
      if (next && next.classList && next.classList.contains('tl-memo-sub')) continue;
      const box = document.createElement('div');
      box.className = 'tl-memo-sub';
      box.textContent = subText;
      box.style.cssText =
        'margin-top:6px;padding:6px 10px;border-radius:8px;' +
        'background:rgba(0,0,0,0.35);border-left:3px solid #eab308;' +
        'font-size:12.5px;line-height:1.45;color:#f3f4f6;font-style:italic;white-space:normal;';
      btn.insertAdjacentElement('afterend', box);
    }
  } finally {
    isApplyingDom = false;
  }
}

export function activate(api) {
  liveState = api?.state || null;
  patchAllRegistries(api);

  let observer = null;
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    const startObserve = () => {
      if (!document.body) return;
      translateDomTree(document.body);
      observer = new MutationObserver((mutations) => {
        if (isApplyingDom) return;
        for (const m of mutations) {
          if (m.type === 'characterData') {
            translateDomTree(m.target);
          } else if (m.type === 'attributes') {
            isApplyingDom = true;
            try { translateElementAttrs(m.target); } finally { isApplyingDom = false; }
          } else if (m.addedNodes) {
            for (const node of m.addedNodes) translateDomTree(node);
          }
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['placeholder', 'title', 'data-tip', 'data-tip-title'],
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startObserve, { once: true });
    } else {
      startObserve();
    }
  }

  return () => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  };
}
