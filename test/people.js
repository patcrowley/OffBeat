// People in the scene: peg figures in a box.
// Run with OFFBEAT_TEST=test/people.js PORTABLE_EXECUTABLE_DIR=<empty dir> SCRIPTS=<empty dir> [OUT_DIR=<dir for screenshots>]
const fs = require('fs'); const path = require('path');
const BD = require('../src/core/beatdoc.js');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
module.exports = async ({ win, loadInto, saveDoc }) => {
  const out = process.env.OUT_DIR; const js = (s) => win.webContents.executeJavaScript(s); const wc = win.webContents;
  const shot = async (n) => out && fs.writeFileSync(path.join(out, n), (await wc.capturePage()).toPNG());
  let fails = 0;
  const check = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); if (!cond) fails++; };
  win.setSize(1360, 860); win.focus(); if (process.env.DEBUG) wc.on('console-message', (e) => console.log('CONSOLE', e.message || e));
  await js(`host.setPref('autosave', false)`); await sleep(200);

  const text = [
    'INT. DINER - NIGHT', '',
    'Rain on the glass. MAE wipes the counter. Will she ever leave? Rex sleeps in a booth.', '',
    'MAE', 'Last call.', '',
    'JOE (V.O.)', 'Not yet.', '',
    'MAE (CONT\'D)', 'Go home, Joe.', '',
    'EXT. PARKING LOT - NIGHT', '',
    'Empty. A neon sign buzzes.', '',
    'INT. DINER - NIGHT', '',
    'Later. Joe is gone. A COOK smokes by the door.', '',
    'REX', 'She left?', '',
    'WILL', 'Hours ago.', ''
  ].join('\n');
  const F = path.join(process.env.SCRIPTS, 'diner.fountain');
  fs.writeFileSync(F, text);
  await loadInto(win, F); await sleep(700);

  const pegs = () => js(`[...document.querySelectorAll('#people .peg')].map(p => p.title.split('\\n')[0]).join('|')`);
  const at = (line) => js(`App.cm.setCursor({line: ${line}, ch: 0}); App.cm.focus()`).then(() => sleep(400));
  await at(4);
  check('box shows for a scene with people', await js(`!document.getElementById('people').hidden`));
  check('speakers solid, named people pale; extensions dropped; "will" is not WILL', (await pegs()) === 'MAE|JOE|REX (mentioned, no lines)', await pegs());
  check('scene number in the title', (await js(`document.getElementById('people-title').textContent`)) === 'Scene 1');
  await shot('p1-scene.png');

  await at(15);
  check('no one in the scene: the box goes away', await js(`document.getElementById('people').hidden`));

  await at(20);
  check('next scene: its own people', (await pegs()) === 'REX|WILL|JOE (mentioned, no lines)', await pegs());

  // Drag Rex to the left edge
  const rect = JSON.parse(await js(`(() => { const p = [...document.querySelectorAll('#people .peg')].find(x => x.title.split('\\n')[0] === 'REX').getBoundingClientRect(); const s = document.getElementById('people-stage').getBoundingClientRect(); return JSON.stringify({ x: p.left + p.width / 2, y: p.top + p.height / 2, sl: s.left, st: s.top, sw: s.width, sh: s.height }); })()`));
  const mouse = (type, x, y) => wc.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
  mouse('mouseDown', rect.x, rect.y); await sleep(30);
  for (let k = 1; k <= 8; k++) { mouse('mouseMove', rect.x - k * 12, rect.y + k * 3); await sleep(16); }
  mouse('mouseUp', rect.x - 96, rect.y + 24); await sleep(200);
  const rex = () => js(`(() => { const s = App.beatSettings(); return JSON.stringify(s && s['Offbeat Blocking']); })()`);
  const saved1 = JSON.parse(await rex() || 'null');
  check('dragging a peg remembers where it is, for this scene only', saved1 && saved1['INT. DINER - NIGHT #2'] && saved1['INT. DINER - NIGHT #2'].people.REX && saved1['INT. DINER - NIGHT #2'].people.REX[0] < 0.4 && !saved1['INT. DINER - NIGHT'], saved1);
  check('moving a peg marks the script edited', await js(`App.active.lastDirty === true`));

  // Keyboard
  await js(`[...document.querySelectorAll('#people .peg')].find(x => x.title.split('\\n')[0] === 'WILL').focus()`);
  const before = JSON.parse(await rex())['INT. DINER - NIGHT #2'].people;
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Up' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Up' }); await sleep(150);
  const after = JSON.parse(await rex())['INT. DINER - NIGHT #2'].people;
  check('arrow keys move a focused peg', after.WILL && !before.WILL && after.WILL[1] < 0.66, after);

  await at(4); await at(20);
  const left = parseFloat(await js(`[...document.querySelectorAll('#people .peg')].find(x => x.title.split('\\n')[0] === 'REX').style.left`));
  check('positions come back when you return to the scene', Math.abs(left - JSON.parse(await rex())['INT. DINER - NIGHT #2'].people.REX[0] * 100) < 0.2, left);
  await shot('p2-moved.png');

  await saveDoc(win, false); await sleep(400);
  const r = BD.read(fs.readFileSync(F, 'utf8'));
  check('saved in the script, Beat-style, text untouched', r.body === text && r.settings['Offbeat Blocking']['INT. DINER - NIGHT #2'].people.REX && r.settings['Text Length'] === text.length, r.settings);

  // Reset puts everyone back and drops the saved spots
  await js(`document.getElementById('people-reset').click()`); await sleep(150);
  check('Reset puts everyone back in a row', (await rex()) === undefined || (await rex()) === null || !JSON.parse(await rex() || '{}')['INT. DINER - NIGHT #2'], await rex());

  // Men and women
  await at(4);
  const looks = () => js(`[...document.querySelectorAll('#people .peg')].map(p => p.title.split('\\n')[0].split(' ')[0] + ':' + p.dataset.look).join('|')`);
  check('first names pick the figure: Mae a woman, Joe and Rex men', (await looks()) === 'MAE:woman|JOE:man|REX:man', await looks());
  const jr = JSON.parse(await js(`(() => { const p = [...document.querySelectorAll('#people .peg')].find(x => x.title.startsWith('JOE')).getBoundingClientRect(); return JSON.stringify({ x: p.left + p.width / 2, y: p.top + p.height / 2 }); })()`));
  wc.sendInputEvent({ type: 'mouseDown', x: Math.round(jr.x), y: Math.round(jr.y), button: 'right', clickCount: 1 });
  wc.sendInputEvent({ type: 'mouseUp', x: Math.round(jr.x), y: Math.round(jr.y), button: 'right', clickCount: 1 }); await sleep(250);
  if ((await looks()) === 'MAE:woman|JOE:man|REX:man') await js(`[...document.querySelectorAll('#people .peg')].find(x => x.title.startsWith('JOE')).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
  await sleep(200);
  check('right-click switches a figure, saved the way Beat stores gender', (await looks()) === 'MAE:woman|JOE:woman|REX:man' && (await js(`App.beatSettings().CharacterData.JOE.gender`)) === 'woman', await looks());
  await shot('p6-looks.png');
  await at(20);
  check('and it holds in every scene', (await looks()).includes('JOE:woman'), await looks());
  await js(`App.beatSettings().CharacterData.JOE.gender = 'man'`);

  // A table for scenes around one
  await js(`document.getElementById('people-table').click()`); await sleep(250);
  const tb = JSON.parse(await rex() || '{}')['INT. DINER - NIGHT #2'] || {};
  check('Table seats everyone around a table, and is remembered for the scene', tb.table === 'round' && Object.keys(tb.people || {}).sort().join() === 'JOE,REX,WILL'
    && await js(`!!document.querySelector('#people .people-table.round') && document.getElementById('people-table').getAttribute('aria-pressed') === 'true'`), tb);
  check('people behind the table are drawn behind it', await js(`(() => { const t = +document.querySelector('.people-table').style.zIndex; return [...document.querySelectorAll('#people .peg')].every(p => (parseFloat(p.style.top) / 100 < 0.62) === (+p.style.zIndex < t)); })()`));
  await shot('p5-table.png');
  await at(4);
  check('the other scene has no table', await js(`!document.querySelector('#people .people-table')`));
  await at(20);
  check('the table is still there when you come back', await js(`!!document.querySelector('#people .people-table')`));
  await js(`document.getElementById('people-table').click()`); await sleep(200);
  check('clicking Table again takes it away', await js(`!document.querySelector('#people .people-table')`) && !(JSON.parse(await rex() || '{}')['INT. DINER - NIGHT #2'] || {}).table);

  // Clicking someone gives them a line
  await at(5);   // on MAE's "Last call." line in scene 1
  const c1 = JSON.parse(await js(`(() => { const p = [...document.querySelectorAll('#people .peg')].find(x => x.title.startsWith('JOE')).getBoundingClientRect(); return JSON.stringify({ x: p.left + p.width / 2, y: p.top + p.height / 2 }); })()`));
  mouse('mouseDown', c1.x, c1.y); await sleep(30); mouse('mouseUp', c1.x, c1.y); await sleep(250);
  await js(`document.execCommand('insertText', false, 'Wait for me.')`); await sleep(400);
  const lines = (await js(`App.cm.getValue()`)).split('\n');
  check('clicking a person adds their cue and a dialogue line after the paragraph', lines.slice(4, 10).join('|') === 'MAE|Last call.||JOE|Wait for me.|', lines.slice(3, 11));
  check('and it reads as dialogue', (await js(`App.ensureParsed().lines[8].type`)) === 'dialogue', await js(`App.ensureParsed().lines[8].type`));
  await at(2);   // middle of an action paragraph
  await js(`[...document.querySelectorAll('#people .peg')].find(x => x.title.startsWith('REX')).focus()`);
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' }); await sleep(250);
  const l2 = (await js(`App.cm.getValue()`)).split('\n');
  check('Enter on a focused person does the same', l2.slice(2, 8).join('|') === l2[2] + '||REX|||MAE', l2.slice(1, 8));
  check('the cursor waits on the new dialogue line', (await js(`App.cm.getCursor().line`)) === 5);
  await js(`cmd('undo')`); await sleep(100);

  // Fold away, and the View menu toggle
  await js(`document.getElementById('people-min').click()`); await sleep(200);
  check('the box folds down to its title', await js(`document.getElementById('people').classList.contains('collapsed') && getComputedStyle(document.getElementById('people-stage')).display === 'none'`));
  await js(`document.getElementById('people-min').click()`); await sleep(200);
  await js(`host.setPref('showPeople', false)`); await sleep(300);
  check('View → Show People in Scene turns it off', await js(`document.getElementById('people').hidden`));
  await js(`host.setPref('showPeople', true)`); await sleep(300);
  check('and back on', await js(`!document.getElementById('people').hidden`));

  // Drag the box by its title bar
  const hb = JSON.parse(await js(`(() => { const r = document.getElementById('people-title').getBoundingClientRect(); const b = document.getElementById('people').getBoundingClientRect(); return JSON.stringify({ x: r.left + 20, y: r.top + r.height / 2, left: b.left, top: b.top }); })()`));
  mouse('mouseDown', hb.x, hb.y); await sleep(30);
  for (let k = 1; k <= 6; k++) { mouse('mouseMove', hb.x - k * 40, hb.y - k * 50); await sleep(16); }
  mouse('mouseUp', hb.x - 240, hb.y - 300); await sleep(200);
  const nb = JSON.parse(await js(`(() => { const b = document.getElementById('people').getBoundingClientRect(); return JSON.stringify({ left: b.left, top: b.top, pref: App.prefs.peoplePos }); })()`));
  check('the box moves by its title bar and stays there', Math.abs(nb.left - (hb.left - 240)) < 3 && Math.abs(nb.top - (hb.top - 300)) < 3 && nb.pref && nb.pref.right > 200, nb);
  await shot('p4-box-moved.png');
  await js(`document.getElementById('people-title').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await sleep(200);
  check('double-clicking the title bar puts it back', (await js(`document.getElementById('people').style.right`)) === '26px');

  await js(`cmd('toggle-cards')`); await sleep(300);
  check('hidden in the card view', await js(`getComputedStyle(document.getElementById('people')).display === 'none'`));
  await js(`cmd('toggle-cards')`); await sleep(300);

  // Dark mode look
  await js(`host.setPref('theme', 'dark')`); await sleep(400);
  await shot('p3-dark.png');
  await js(`host.setPref('theme', 'system')`);

  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
};
