/*
 * Offbeat — people in the scene
 * A small box in the corner of the editor with a little figure for everyone in the scene you're in.
 * Solid figures speak in the scene; pale ones are only mentioned (named in the action, or tagged as cast).
 * Click a figure to give that character a line. Drag figures to block the scene, or seat everyone
 * at a table. Where they stand, and the table, are saved with the script, scene by scene.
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
  /* Each character is drawn as a man or a woman. Beat keeps a character's gender in the script
     (CharacterData); that decides it. Otherwise it's a guess from the first name, and a right-click
     on the figure switches it (saved the same way, so Beat sees it too). */
  const HER = new Set(('MARY ANNA ANN ANNE EMMA OLIVIA AVA SOPHIA SOPHIE ISABELLA MIA AMELIA HARPER EVELYN ABIGAIL EMILY ELLA ELIZABETH LIZ BETH SOFIA '
    + 'GRACE CHLOE VICTORIA LILY HANNAH NORA ZOE STELLA HAZEL ELLIE CLAIRE LUCY SARAH SARA ALICE EVA JULIA JULIE RUBY ROSE KATE KATIE KATHERINE '
    + 'CATHERINE CATHY KAREN LINDA SUSAN SUE JESSICA LISA NANCY BETTY MARGARET MAGGIE SANDRA ASHLEY KIM KIMBERLY DONNA CAROL MICHELLE AMANDA '
    + 'MELISSA DEBORAH DEBBIE STEPHANIE REBECCA BECKY LAURA HELEN SHARON CYNTHIA AMY ANGELA SHIRLEY BRENDA PAMELA PAM NICOLE RUTH DIANE DIANA '
    + 'VIRGINIA JOYCE JANE JANET RACHEL MARIA HEATHER FRANCES ANDREA JEAN GLORIA TERESA DORIS EVE JOAN JUDY CHRISTINA CHRISTINE MARIE MARTHA '
    + 'MAE MAY JUNE APRIL DAWN HOPE FAITH JOY IRIS IVY VIOLET DAISY NAOMI LEAH AUDREY MOLLY ERIN MEGAN LAUREN TINA NINA GINA LENA ELENA '
    + 'CARMEN ROSA LUCIA ISABEL INES AISHA FATIMA PRIYA MEI YUKI MOM MOTHER MRS MS MISS GRANDMA AUNT SISTER QUEEN LADY WAITRESS NUN GIRL WOMAN ACTRESS').split(' '));
  function lookFor(name) {
    const s = App.beatSettings && App.beatSettings();
    const g = s && s.CharacterData && s.CharacterData[name] && s.CharacterData[name].gender;
    if (g && /^(woman|female|f|girl)$/i.test(String(g))) return 'woman';
    if (g && /^(man|male|m|boy)$/i.test(String(g))) return 'man';
    return name.split(/[\s.]+/).some(w => HER.has(w)) ? 'woman' : 'man';
  }
  function setLook(name, look) {
    const s = App.beatSettings(null, true);
    if (!s.CharacterData || typeof s.CharacterData !== 'object') s.CharacterData = {};
    s.CharacterData[name] = Object.assign({}, s.CharacterData[name], { gender: look });
    App.touchMeta();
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
  // Per scene: { people: { NAME: [x, y] }, table: 'round' | 'long' }
  function saved() {
    const s = App.beatSettings && App.beatSettings();
    const all = s && s[KEY];
    const v = (all && sceneKey && all[sceneKey]) || {};
    if (v.people || v.table) return { people: v.people || {}, table: v.table || null };
    return { people: v, table: null };   // early 1.6 drafts kept the names at the top level
  }
  function savePositions() {
    const s = App.beatSettings(null, true);
    const all = (s[KEY] && typeof s[KEY] === 'object') ? s[KEY] : (s[KEY] = {});
    const pos = {};
    for (const p of people) if (p.moved) pos[p.name] = [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000];
    const entry = {};
    if (Object.keys(pos).length) entry.people = pos;
    if (table) entry.table = table;
    if (Object.keys(entry).length) all[sceneKey] = entry; else delete all[sceneKey];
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
  // The table sits in the middle of the floor; seats go around it, starting at the front left.
  const TABLE = { x: 0.5, y: 0.62 };
  function tableKind(n) { return n > 6 ? 'long' : 'round'; }
  function seatSpot(i, n, kind) {
    if (kind === 'long') {
      // the far side, then the near side, with one at each end when the count is odd
      const ends = n % 2 ? 1 : 0;
      const side = Math.floor((n - ends) / 2);
      if (i < side) return { x: 0.26 + 0.48 * (side === 1 ? 0.5 : i / (side - 1)), y: 0.42 };
      if (i < side * 2) { const k = i - side; return { x: 0.22 + 0.56 * (side === 1 ? 0.5 : k / (side - 1)), y: 0.9 }; }
      return { x: 0.08, y: 0.66 };
    }
    const a = Math.PI / 2 + (i / n) * Math.PI * 2 + (n % 2 ? 0 : Math.PI / n);
    return { x: TABLE.x + 0.3 * Math.cos(a), y: TABLE.y + 0.25 * Math.sin(a) };
  }

  /* A small figure seen from a three-quarter angle above, turned a little to the left: lit head
     with hair over the back of it, shoulders, arms, legs and shoes, all in one color like a
     painted game piece, with a soft shadow on the floor. The far arm and leg are in shade. */
  function shade(hex, f) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function personSVG(color, i, look) {
    if (look === 'woman') return womanSVG(color, i);
    const id = 'pp' + i;
    const dark = shade(color, -0.28), darker = shade(color, -0.48), light = shade(color, 0.18);
    return `<svg viewBox="0 0 32 48" width="32" height="48" aria-hidden="true">
      <defs>
        <radialGradient id="${id}s"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}t" x1="0" y1="0" x2="1" y2=".25">
          <stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
        <radialGradient id="${id}h" cx="34%" cy="34%" r="72%">
          <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>
      </defs>
      <ellipse cx="17.5" cy="44.4" rx="10.5" ry="3.2" fill="url(#${id}s)"/>
      <path d="M17.6 29 L20.2 29 L20.4 42.3 L18 42.3 Z" fill="${dark}"/>
      <ellipse cx="19.8" cy="42.8" rx="2.6" ry="1.2" fill="${darker}"/>
      <path d="M20.6 17.4 C22.6 18 23.2 21 23.3 24.6 L23.4 28.4 C23.4 29.4 21.6 29.4 21.6 28.4 L21.2 22" fill="${dark}"/>
      <path d="M12.2 28.4 L16.1 28.4 L15.6 42.8 L12.6 42.8 Z" fill="${color}"/>
      <path d="M12.2 28.4 L16.1 28.4 L15.6 42.8 L12.6 42.8 Z" fill="url(#${id}t)"/>
      <ellipse cx="13.6" cy="43.4" rx="3.1" ry="1.3" fill="${darker}"/>
      <path d="M9.6 18.2 C11 16.6 13 16.1 15.4 16.1 C18.2 16.1 20.2 16.5 21.3 17.8 C22 19.6 21.7 24.6 20.9 30 L11.4 30 C10.2 25.6 9.4 21.4 9.6 18.2 Z" fill="${color}"/>
      <path d="M9.6 18.2 C11 16.6 13 16.1 15.4 16.1 C18.2 16.1 20.2 16.5 21.3 17.8 C22 19.6 21.7 24.6 20.9 30 L11.4 30 C10.2 25.6 9.4 21.4 9.6 18.2 Z" fill="url(#${id}t)"/>
      <path d="M10 18 C8.2 18.8 7.6 21.6 7.5 25 L7.4 28.6 C7.4 29.8 9.4 29.8 9.4 28.6 L9.9 22.6" fill="${light}"/>
      <path d="M14 13.2 L17.2 13.2 L17 16.6 L14.2 16.6 Z" fill="${dark}"/>
      <ellipse cx="15.4" cy="9" rx="5.3" ry="5.7" fill="${color}"/>
      <ellipse cx="15.4" cy="9" rx="5.3" ry="5.7" fill="url(#${id}h)"/>
      <path d="M11.2 6.4 C12 3.8 14 3 15.8 3.1 C19 3.3 20.9 5.6 20.8 9 C20.7 11.3 19.8 13 18.6 13.8 C19 11.4 18.7 9.2 17.6 7.8 C16 6.8 13.4 6.6 11.2 6.4 Z" fill="${darker}"/>
    </svg>`;
  }
  // Same figure with shoulder-length hair and a knee-length dress.
  function womanSVG(color, i) {
    const id = 'pp' + i;
    const dark = shade(color, -0.28), darker = shade(color, -0.48), light = shade(color, 0.18);
    const dress = 'M10.4 18.4 C11.6 16.8 13.2 16.2 15.4 16.2 C17.8 16.2 19.6 16.6 20.6 18 C20.9 20.4 20.2 22.6 19.6 24.4 C21.6 27.6 23.2 31.6 24 35.4 C20.6 37 11.4 37 8 35.4 C8.6 31.4 10 27.4 11.6 24.4 C10.8 22.4 10.2 20.4 10.4 18.4 Z';
    return `<svg viewBox="0 0 32 48" width="32" height="48" aria-hidden="true">
      <defs>
        <radialGradient id="${id}s"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}t" x1="0" y1="0" x2="1" y2=".25">
          <stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
        <radialGradient id="${id}h" cx="34%" cy="34%" r="72%">
          <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>
      </defs>
      <ellipse cx="17.5" cy="44.4" rx="10.5" ry="3.2" fill="url(#${id}s)"/>
      <path d="M17.8 35 L19.6 35 L19.7 42.4 L18.2 42.4 Z" fill="${dark}"/>
      <ellipse cx="19.4" cy="42.9" rx="2.3" ry="1.1" fill="${darker}"/>
      <path d="M13 35 L15.2 35 L15 42.9 L13.2 42.9 Z" fill="${light}"/>
      <ellipse cx="13.8" cy="43.4" rx="2.7" ry="1.2" fill="${darker}"/>
      <path d="M12 5.6 C10.2 8 9.8 12.6 10.6 17.4 L20.8 17.4 C21.8 13 21.6 8.4 19.8 5.6 Z" fill="${darker}"/>
      <path d="M20 17.6 C21.8 18.2 22.3 21 22.5 24.2 L22.7 27.6 C22.7 28.6 21.1 28.6 21.1 27.6 L20.6 22" fill="${dark}"/>
      <path d="${dress}" fill="${color}"/><path d="${dress}" fill="url(#${id}t)"/>
      <path d="M10.8 18.2 C9.2 19 8.7 21.6 8.5 24.6 L8.3 27.8 C8.3 28.9 10.1 28.9 10.1 27.8 L10.6 22.6" fill="${light}"/>
      <path d="M14.2 13.4 L16.8 13.4 L16.7 16.6 L14.3 16.6 Z" fill="${dark}"/>
      <ellipse cx="15.4" cy="9" rx="5" ry="5.5" fill="${color}"/>
      <ellipse cx="15.4" cy="9" rx="5" ry="5.5" fill="url(#${id}h)"/>
      <path d="M10.6 8.6 C10.4 4.8 13 2.8 15.9 2.9 C19.4 3 21.6 5.6 21.5 9.6 C21.4 12.6 21.2 15 20.6 17.2 C19.4 15 19.4 11.6 18.4 8.6 C16.4 7 13.2 6.6 10.6 8.6 Z" fill="${darker}"/>
    </svg>`;
  }

  /* The table, from the same angle: a top with a visible edge, and a pedestal or legs. */
  function tableSVG(kind) {
    if (kind === 'long') return `<svg viewBox="0 0 150 52" width="150" height="52" aria-hidden="true">
      <ellipse cx="78" cy="46" rx="70" ry="6" fill="#000" fill-opacity=".14"/>
      <path d="M22 24 L24 46 M128 24 L126 46 M40 28 L41 41 M110 28 L109 41" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" filter="brightness(.7)"/>
      <path d="M16 18 L134 18 L144 28 L6 28 Z" fill="currentColor"/>
      <path d="M6 28 L144 28 L144 32 L6 32 Z" fill="#000" fill-opacity=".22"/>
      <path d="M16 18 L134 18 L144 28 L6 28 Z" fill="#fff" fill-opacity=".16"/>
    </svg>`;
    return `<svg viewBox="0 0 100 58" width="100" height="58" aria-hidden="true">
      <ellipse cx="52" cy="51" rx="38" ry="6.5" fill="#000" fill-opacity=".14"/>
      <path d="M46 26 L45 49 L55 49 L54 26 Z" fill="currentColor"/><path d="M46 26 L45 49 L55 49 L54 26 Z" fill="#000" fill-opacity=".25"/>
      <ellipse cx="50" cy="49.5" rx="13" ry="3.4" fill="currentColor"/><ellipse cx="50" cy="49.5" rx="13" ry="3.4" fill="#000" fill-opacity=".3"/>
      <ellipse cx="50" cy="25.5" rx="44" ry="14" fill="currentColor"/><ellipse cx="50" cy="25.5" rx="44" ry="14" fill="#000" fill-opacity=".24"/>
      <ellipse cx="50" cy="22" rx="44" ry="14" fill="currentColor"/>
      <ellipse cx="50" cy="22" rx="44" ry="14" fill="url(#ptop)"/>
      <defs><radialGradient id="ptop" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    </svg>`;
  }

  let table = null;   // 'round' | 'long' | null, for the scene shown
  function render() {
    const show = App.prefs && App.prefs.showPeople !== false;
    scene = App.currentScene ? App.currentScene() : null;
    const list = show ? peopleIn(scene) : [];
    box.hidden = !show || !scene || !list.length;
    if (box.hidden) { people = []; return; }
    sceneKey = keyFor(scene);
    const st = saved();
    table = st.table === 'round' || st.table === 'long' ? st.table : null;
    people = list.map((p, i) => {
      const d = table ? seatSpot(i, list.length, table) : defaultSpot(i, list.length);
      const s = st.people[p.name];
      const ok = Array.isArray(s) && s.length === 2 && isFinite(s[0]) && isFinite(s[1]);
      return Object.assign(p, { x: ok ? clamp(s[0]) : d.x, y: ok ? clamp(s[1]) : d.y, moved: ok, color: colorFor(p.name), look: lookFor(p.name) });
    });
    placeBox(App.prefs && App.prefs.peoplePos);
    titleEl.textContent = scene.number ? `Scene ${scene.number}` : 'This scene';
    titleEl.title = scene.title;
    tableBtn.setAttribute('aria-pressed', String(!!table));
    tableBtn.title = table ? 'Take the table away' : 'Seat everyone around a table';
    box.classList.toggle('has-table', !!table);
    stage.innerHTML = '<div class="people-floor" aria-hidden="true"></div>'
      + (table ? `<div class="people-table ${table}" aria-hidden="true">${tableSVG(table)}</div>` : '')
      + people.map((p, i) => {
        const label = titleCase(p.name.split(/\s+/)[0]);
        return `<div class="peg${p.speaks ? '' : ' quiet'}" data-i="${i}" data-look="${p.look}" tabindex="0" role="button"
          aria-label="${esc(p.name)}, ${p.speaks ? 'speaks in this scene' : 'mentioned in this scene'}. Press Enter to give ${esc(label)} a line; drag or use the arrow keys to move."
          title="${esc(p.name)}${p.speaks ? '' : ' (mentioned, no lines)'}\nClick to give ${esc(label)} a line. Drag to move. Right-click to switch between man and woman.">${personSVG(p.color, i, p.look)}<span>${esc(label)}</span></div>`;
      }).join('');
    place();
  }
  function clamp(v) { return Math.max(0, Math.min(1, +v)); }
  // Keep a whole figure (it stands on its spot) and its name inside the box.
  function keepIn(p) {
    const w = stage.clientWidth || 220, h = stage.clientHeight || 124;
    const mx = Math.min(0.5, 22 / w);
    p.x = Math.max(mx, Math.min(1 - mx, p.x));
    p.y = Math.max(Math.min(0.9, 40 / h), Math.min(1 - 14 / h, p.y));
  }
  // Farther back (higher up the floor) is smaller and drawn behind; the table sorts in among them.
  function place() {
    const t = stage.querySelector('.people-table');
    if (t) { t.style.left = (TABLE.x * 100) + '%'; t.style.top = (TABLE.y * 100) + '%'; t.style.zIndex = String(10 + Math.round(TABLE.y * 100)); }
    stage.querySelectorAll('.peg').forEach(el => {
      const p = people[+el.dataset.i];
      keepIn(p);
      el.style.left = (p.x * 100) + '%';
      el.style.top = (p.y * 100) + '%';
      el.style.setProperty('--depth', (0.74 + 0.34 * p.y).toFixed(3));
      el.style.zIndex = String(10 + Math.round(p.y * 100) + (p.y >= TABLE.y ? 1 : 0));
    });
  }

  /* ---------------- Giving someone a line ---------------- */
  // Adds the character's cue and an empty dialogue line after the paragraph the cursor is in,
  // with the blank lines Fountain needs, and puts the cursor on the dialogue line.
  function addDialogue(name) {
    const doc = cm.getDoc();
    const blank = (l) => l < 0 || l > doc.lastLine() || !doc.getLine(l).trim();
    let line = doc.getCursor().line;
    if (scene && (line < scene.line || line > scene.endLine)) line = Math.min(scene.endLine, doc.lastLine());
    if (!blank(line)) while (!blank(line + 1)) line++;   // end of this paragraph
    let text, cueLine;
    if (blank(line) && line <= doc.lastLine()) {
      // on an empty line: the cue goes here, with a blank line above and below
      const before = blank(line - 1) ? '' : '\n';
      const after = blank(line + 1) ? '' : '\n';
      text = before + name + '\n' + after;
      doc.replaceRange(text, { line, ch: 0 }, { line, ch: 0 }, '+people');
      cueLine = line + (before ? 1 : 0);
    } else {
      const end = { line, ch: doc.getLine(line).length };
      const after = blank(line + 1) && line + 1 <= doc.lastLine() ? '' : '\n';
      doc.replaceRange('\n\n' + name + '\n' + after, end, end, '+people');
      cueLine = line + 2;
    }
    doc.setCursor({ line: cueLine + 1, ch: 0 });
    cm.focus();
    cm.scrollIntoView(null, 120);
  }

  /* ---------------- Moving people ---------------- */
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.peg'); if (!el || e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const p = people[+el.dataset.i];
    const r = stage.getBoundingClientRect();
    drag = { el, p, r, sx: e.clientX, sy: e.clientY, dx: e.clientX - (r.left + p.x * r.width), dy: e.clientY - (r.top + p.y * r.height), moved: false };
    el.classList.add('dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;   // still a click
    const { r, p } = drag;
    p.x = clamp((e.clientX - drag.dx - r.left) / r.width);
    p.y = clamp((e.clientY - drag.dy - r.top) / r.height);
    drag.moved = true;
    place();
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    d.el.classList.remove('dragging');
    if (d.moved) { d.p.moved = true; savePositions(); }
    else if (e && e.type === 'pointerup') addDialogue(d.p.name);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  stage.addEventListener('keydown', (e) => {
    const el = e.target.closest('.peg'); if (!el) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addDialogue(people[+el.dataset.i].name); return; }
    const step = e.shiftKey ? 0.1 : 0.03;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) { if (e.key === 'Escape') cm.focus(); return; }
    e.preventDefault();
    const p = people[+el.dataset.i];
    p.x = clamp(p.x + d[0]); p.y = clamp(p.y + d[1]); p.moved = true;
    place(); savePositions();
  });

  // Right-click (or the G key) switches a figure between man and woman, everywhere in the script.
  const switchLook = (p) => { setLook(p.name, p.look === 'woman' ? 'man' : 'woman'); render(); };
  stage.addEventListener('contextmenu', (e) => {
    const el = e.target.closest('.peg'); if (!el) return;
    e.preventDefault(); e.stopPropagation();
    switchLook(people[+el.dataset.i]);
  });
  stage.addEventListener('keydown', (e) => {
    const el = e.target.closest('.peg');
    if (!el || (e.key !== 'g' && e.key !== 'G') || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    const i = el.dataset.i;
    switchLook(people[+i]);
    const again = stage.querySelector(`.peg[data-i="${i}"]`); if (again) again.focus();
  });

  // Put everyone back in a row, or back in their seats when there's a table
  $('people-reset').addEventListener('click', () => {
    people.forEach((p, i) => Object.assign(p, table ? seatSpot(i, people.length, table) : defaultSpot(i, people.length), { moved: !!table }));
    place(); savePositions();
    cm.focus();
  });

  // A table for scenes around one: seats everyone; click again to take it away (they stay put).
  const tableBtn = $('people-table');
  tableBtn.addEventListener('click', () => {
    if (!people.length) return;
    table = table ? null : tableKind(people.length);
    if (table) people.forEach((p, i) => Object.assign(p, seatSpot(i, people.length, table), { moved: true }));
    savePositions();
    render();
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
