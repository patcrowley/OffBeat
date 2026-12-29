/*
 * Offbeat — people in the scene
 * A small box in the corner of the editor with a peg figure for everyone in the scene you're in.
 * Solid pegs speak in the scene; pale ones are only mentioned (named in the action, or tagged as cast).
 * Drag the pegs to block the scene. Where you put them is saved with the script, per scene.
 * Drag the box by its title bar to move it out of the way; double-click the title bar to put it back.
 */
(function () {
  'use strict';
  const App = window.App, cm = App.cm, F = window.Fountain;
  const KEY = 'Offbeat Blocking';   // saved in the script's settings block; Beat keeps keys it doesn't know
  const PALETTE = ['#6f86b5', '#b5836f', '#7fa36f', '#9c7fb5', '#b59e6f', '#6fa3a3', '#b56f8f', '#8a8f99'];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const box = $('people'), stage = $('people-stage'), titleEl = $('people-title');
  let scene = null, sceneKey = null, people = [];

  /* ---------------- Who's in the scene ---------------- */
  function hashColor(name) {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }
  function colorFor(name) {
    const s = App.beatSettings && App.beatSettings();
    const data = s && s.CharacterData && s.CharacterData[name];
    const c = data && data.color ? F.colorValue(String(data.color)) : null;
    return c || hashColor(name);
  }
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const titleCase = (w) => w.charAt(0) + w.slice(1).toLowerCase();
  // Names that are also everyday words, which often start a sentence ("Will she stay?")
  const COMMON = new Set(['WILL', 'MAY', 'CAN', 'MARK', 'BILL', 'HOPE', 'GRACE', 'JOY', 'FAITH', 'DAWN', 'ROSE', 'ART', 'SUE', 'PAT',
    'RAY', 'GUY', 'FRANK', 'RICH', 'CHASE', 'SUMMER', 'JUNE', 'APRIL', 'AUGUST', 'MAX', 'MATT', 'DON', 'NICK', 'PENNY', 'CHUCK', 'DREW', 'HUNTER', 'GRANT', 'BELL', 'CARL']);

  function peopleIn(sc) {
    const parsed = App.parsed;
    if (!sc || !parsed) return [];
    const out = new Map();
    for (const n of sc.characters || []) if (n) out.set(n, { name: n, speaks: true });
    // Mentioned: anyone who speaks somewhere in the script and is named in this scene's action,
    // written the way names are (MAE or Mae), so "will" doesn't count as WILL.
    const known = new Set();
    for (const it of parsed.outline) for (const n of it.characters || []) known.add(n);
    const action = [];
    for (let i = sc.line + 1; i <= sc.endLine && i < parsed.lines.length; i++) {
      const L = parsed.lines[i];
      if (L && (L.type === 'action' || L.type === 'centered')) action.push(L.content);
    }
    const text = action.join('\n');
    if (text) {
      for (const n of known) {
        if (out.has(n)) continue;
        const words = n.split(/\s+/).filter(w => w.length > 1);
        if (!words.length) continue;
        // MAE or MAE OKAFOR anywhere
        const caps = new RegExp(`(^|[^\\w])(${escRe(n)}|${escRe(words[0])})(?![\\w])`);
        // Mae anywhere; but a name that's also an everyday word (Will, May, Hope) doesn't count at the start of a sentence
        const tc = escRe(titleCase(words[0]));
        const lead = COMMON.has(words[0]) ? '(?:[^\\w.!?\\s]\\s*|\\w\\s+)' : '(?:^|[^\\w])';
        const title = new RegExp(`${lead}${tc}(?![\\w])`, 'm');
        if (caps.test(text) || title.test(text)) out.set(n, { name: n, speaks: false });
      }
    }
    // Tagged as cast (Review → Tag Selection As → Cast)
    const doc = cm.getDoc();
    const from = { line: sc.line, ch: 0 }, to = { line: Math.min(sc.endLine, doc.lastLine()), ch: doc.getLine(Math.min(sc.endLine, doc.lastLine())).length };
    for (const m of doc.findMarks(from, to)) {
      if (!m.beat || m.beat.k !== 'tag' || m.beat.type !== 'cast') continue;
      const n = String(m.beat.def.name || '').trim().toUpperCase();
      if (n && ![...out.keys()].some(k => k === n || k.split(/\s+/)[0] === n.split(/\s+/)[0])) out.set(n, { name: n, speaks: false });
    }
    return [...out.values()];
  }

  /* ---------------- Saved positions ---------------- */
  // Scenes are told apart by their heading; repeated headings by which one they are.
  function keyFor(sc) {
    if (!sc || !App.parsed) return null;
    const title = String(sc.title || '').trim().toUpperCase();
    let n = 0;
    for (const it of App.parsed.outline) {
      if (it === sc || it.line === sc.line) break;
      if (it.type === 'scene' && String(it.title || '').trim().toUpperCase() === title) n++;
    }
    return n ? `${title} #${n + 1}` : title;
  }
  function saved() {
    const s = App.beatSettings && App.beatSettings();
    const all = s && s[KEY];
    return (all && sceneKey && all[sceneKey]) || {};
  }
  function savePositions() {
    const s = App.beatSettings(null, true);
    const all = (s[KEY] && typeof s[KEY] === 'object') ? s[KEY] : (s[KEY] = {});
    const pos = {};
    for (const p of people) if (p.moved) pos[p.name] = [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000];
    if (Object.keys(pos).length) all[sceneKey] = pos; else delete all[sceneKey];
    if (!Object.keys(all).length) delete s[KEY];
    App.touchMeta();
  }

  /* ---------------- Drawing ---------------- */
  // Where everyone stands at first: one row across the middle of the floor, or two staggered rows.
  function defaultSpot(i, n) {
    const perRow = n <= 5 ? n : Math.ceil(n / 2);
    const row = Math.floor(i / perRow), col = i % perRow;
    const inRow = row === 0 ? Math.min(perRow, n) : n - perRow;
    if (n <= perRow) return { x: (col + 1) / (inRow + 1), y: 0.68 };
    return { x: (col + (row ? 1 : 0.6)) / (inRow + (row ? 1 : 0.2)), y: row === 0 ? 0.5 : 0.88 };
  }
  /* A peg figure seen from a three-quarter angle above: a lit sphere for the head, a rounded
     cone for the body with its base curving away, and a soft shadow on the floor. */
  function pegSVG(color, i) {
    const id = 'pg' + i;
    return `<svg viewBox="0 0 30 44" width="30" height="44" aria-hidden="true">
      <defs>
        <radialGradient id="${id}s" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0.18">
          <stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".38" stop-color="#fff" stop-opacity=".08"/>
          <stop offset=".62" stop-color="#000" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>
        <radialGradient id="${id}h" cx="36%" cy="32%" r="70%">
          <stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".35" stop-color="#fff" stop-opacity=".08"/>
          <stop offset=".8" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient>
      </defs>
      <ellipse cx="17.5" cy="39.6" rx="11.5" ry="3.6" fill="url(#${id}s)"/>
      <path d="M6 37.2 C6 25.5 9.2 18.2 15 18.2 C20.8 18.2 24 25.5 24 37.2 A9 2.9 0 0 1 6 37.2 Z" fill="${color}"/>
      <path d="M6 37.2 C6 25.5 9.2 18.2 15 18.2 C20.8 18.2 24 25.5 24 37.2 A9 2.9 0 0 1 6 37.2 Z" fill="url(#${id}b)"/>
      <path d="M6.2 37.4 A9 2.9 0 0 0 23.8 37.4" fill="none" stroke="#000" stroke-opacity=".18" stroke-width=".8"/>
      <ellipse cx="15" cy="18.9" rx="3.4" ry="1.2" fill="#000" fill-opacity=".14"/>
      <circle cx="15" cy="11" r="6.6" fill="${color}"/>
      <circle cx="15" cy="11" r="6.6" fill="url(#${id}h)"/>
    </svg>`;
  }

  function render() {
    const show = App.prefs && App.prefs.showPeople !== false;
    scene = App.currentScene ? App.currentScene() : null;
    const list = show ? peopleIn(scene) : [];
    box.hidden = !show || !scene || !list.length;
    if (box.hidden) { people = []; return; }
    sceneKey = keyFor(scene);
    const pos = saved();
    people = list.map((p, i) => {
      const d = defaultSpot(i, list.length);
      const s = pos[p.name];
      const ok = Array.isArray(s) && s.length === 2 && isFinite(s[0]) && isFinite(s[1]);
      return Object.assign(p, { x: ok ? clamp(s[0]) : d.x, y: ok ? clamp(s[1]) : d.y, moved: ok, color: colorFor(p.name) });
    });
    placeBox(App.prefs && App.prefs.peoplePos);
    titleEl.textContent = scene.number ? `Scene ${scene.number}` : 'This scene';
    titleEl.title = scene.title;
    stage.innerHTML = '<div class="people-floor" aria-hidden="true"></div>' + people.map((p, i) => {
      const label = titleCase(p.name.split(/\s+/)[0]);
      return `<div class="peg${p.speaks ? '' : ' quiet'}" data-i="${i}" tabindex="0" role="button"
        aria-label="${esc(p.name)}, ${p.speaks ? 'speaks in this scene' : 'mentioned in this scene'}. Drag or use the arrow keys to move."
        title="${esc(p.name)}${p.speaks ? '' : ' (mentioned, no lines)'}">${pegSVG(p.color, i)}<span>${esc(label)}</span></div>`;
    }).join('');
    place();
  }
  function clamp(v) { return Math.max(0, Math.min(1, +v)); }
  // Keep a whole peg and its name inside the box.
  // Keep a whole peg (it stands on its spot) and its name inside the box.
  function keepIn(p) {
    const w = stage.clientWidth || 220, h = stage.clientHeight || 124;
    const mx = Math.min(0.5, 22 / w);
    p.x = Math.max(mx, Math.min(1 - mx, p.x));
    p.y = Math.max(Math.min(0.9, 40 / h), Math.min(1 - 14 / h, p.y));
  }
  // Farther back (higher up the floor) is smaller and drawn behind.
  function place() {
    stage.querySelectorAll('.peg').forEach(el => {
      const p = people[+el.dataset.i];
      keepIn(p);
      el.style.left = (p.x * 100) + '%';
      el.style.top = (p.y * 100) + '%';
      el.style.setProperty('--depth', (0.74 + 0.34 * p.y).toFixed(3));
      el.style.zIndex = String(10 + Math.round(p.y * 100));
    });
  }

  /* ---------------- Moving pegs ---------------- */
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.peg'); if (!el || e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const p = people[+el.dataset.i];
    const r = stage.getBoundingClientRect();
    drag = { el, p, r, dx: e.clientX - (r.left + p.x * r.width), dy: e.clientY - (r.top + p.y * r.height), moved: false };
    el.classList.add('dragging');   // drawn on top of the others (moving it in the page would drop the pointer)
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { r, p } = drag;
    p.x = clamp((e.clientX - drag.dx - r.left) / r.width);
    p.y = clamp((e.clientY - drag.dy - r.top) / r.height);
    drag.moved = true;
    place();
  });
  const endDrag = () => {
    if (!drag) return;
    drag.el.classList.remove('dragging');
    if (drag.moved) { drag.p.moved = true; savePositions(); }
    drag = null;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  stage.addEventListener('keydown', (e) => {
    const el = e.target.closest('.peg'); if (!el) return;
    const step = e.shiftKey ? 0.1 : 0.03;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) { if (e.key === 'Escape') cm.focus(); return; }
    e.preventDefault();
    const p = people[+el.dataset.i];
    p.x = clamp(p.x + d[0]); p.y = clamp(p.y + d[1]); p.moved = true;
    place(); savePositions();
  });

  // Put everyone back in a row
  $('people-reset').addEventListener('click', () => {
    if (!people.some(p => p.moved)) return;
    people.forEach((p, i) => Object.assign(p, defaultSpot(i, people.length), { moved: false }));
    place(); savePositions();
    cm.focus();
  });

  // Fold the box down to its title bar
  function setCollapsed(c) {
    box.classList.toggle('collapsed', c);
    $('people-min').title = c ? 'Show the people in this scene' : 'Fold away';
    $('people-min').setAttribute('aria-expanded', String(!c));
  }
  $('people-min').addEventListener('click', () => {
    const c = !box.classList.contains('collapsed');
    setCollapsed(c);
    window.host.setPref('peopleCollapsed', c);
    cm.focus();
  });

  /* ---------------- Moving the box (drag its title bar) ---------------- */
  const head = box.querySelector('.people-head');
  let boxDrag = null;
  function placeBox(pos) {
    const wrap = box.parentElement.getBoundingClientRect();
    const w = box.offsetWidth || 236, h = box.offsetHeight || 140;
    const right = Math.max(4, Math.min(wrap.width - w - 4, pos && isFinite(pos.right) ? pos.right : 26));
    const bottom = Math.max(4, Math.min(wrap.height - h - 4, pos && isFinite(pos.bottom) ? pos.bottom : 16));
    box.style.right = right + 'px';
    box.style.bottom = bottom + 'px';
    return { right: Math.round(right), bottom: Math.round(bottom) };
  }
  head.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    head.setPointerCapture(e.pointerId);
    boxDrag = { x: e.clientX, y: e.clientY, right: parseFloat(box.style.right) || 26, bottom: parseFloat(box.style.bottom) || 16 };
    box.classList.add('moving');
  });
  window.addEventListener('pointermove', (e) => {
    if (!boxDrag) return;
    boxDrag.pos = placeBox({ right: boxDrag.right - (e.clientX - boxDrag.x), bottom: boxDrag.bottom - (e.clientY - boxDrag.y) });
  });
  const endBox = () => {
    if (!boxDrag) return;
    box.classList.remove('moving');
    if (boxDrag.pos) window.host.setPref('peoplePos', boxDrag.pos);
    boxDrag = null;
  };
  window.addEventListener('pointerup', endBox);
  window.addEventListener('pointercancel', endBox);
  head.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) { placeBox(null); window.host.setPref('peoplePos', null); } });
  new ResizeObserver(() => { if (!box.hidden) placeBox(App.prefs && App.prefs.peoplePos); }).observe(box.parentElement);

  /* ---------------- Keeping up ---------------- */
  let lastKey = null, timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(render, 80); };
  App.on('cursor', (sc) => {
    const k = sc ? sc.line + ':' + sc.title : null;
    if (k !== lastKey || box.hidden) { lastKey = k; render(); }
  });
  App.on('parse', () => { if (!drag) later(); });
  App.on('tabswitch', later);
  App.on('prefs', (p) => { setCollapsed(!!p.peopleCollapsed); later(); });
})();
