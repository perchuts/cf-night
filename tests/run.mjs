// node tests/run.mjs [chrome|firefox|colors|notes]   Runs everything at once by default, in under a minute.
// The browser tests use a made-up page (page.html), so they never contact Codeforces or your gitgud notes.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {chrome,firefox} from './browsers.mjs';

const here = import.meta.dirname, only = process.argv.slice(2), wanted = name => !only.length || only.includes(name);
const read = file => fs.readFileSync(path.join(here,file),'utf8');
const server = http.createServer((request,response) => {
  const url = new URL(request.url,'http://x');
  const script = {'/shim.js':'shim.js','/cf-night.user.js':'../cf-night.user.js'}[url.pathname];
  if (url.pathname === '/site.css') {  // Codeforces keeps most of its colors in files like this one.
    response.setHeader('content-type','text/css');
    return response.end('.L-linked { background-color: #fff; color: #000; border: 1px solid #ccc }');
  }
  if (url.pathname.startsWith('/images/')) {  // A blue mark, on a white square unless the name says it's clear.
    response.setHeader('content-type','image/svg+xml');
    return response.end(`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12">${url.pathname.includes('clear') ? '' :
      '<path fill="#fff" d="M0 0h12v12H0z"/>'}<path fill="#36c" d="M4 4h4v4H4z"/></svg>`);
  }
  response.setHeader('content-type',(script ? 'text/javascript' : 'text/html')+'; charset=utf-8');
  // Firefox loads the script as an extension. Chrome gets it from the page.
  response.end(script ? read(script) : read('page.html').replace('<!--scripts-->',url.searchParams.has('inline') ?
    '<script src="/shim.js"></script><script src="/cf-night.user.js"></script>' : ''));
});
await new Promise(ready => server.listen(0,'127.0.0.1',ready));
const site = `http://127.0.0.1:${server.address().port}`;

const gm = settings => 'gm=' + encodeURIComponent(JSON.stringify(settings));
const pairing = 'night.23456.' + 'ab'.repeat(32), problem = '/contest/1919/problem/A';

async function features(b, test) {
  const center = selector => b.run(`(() => { const r = (${selector}).getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]; })()`);
  const click = async (x, y, more) => { await b.move(x,y); await b.down(more); await b.up(more); };
  const press = async (selector, more) => click(...await center(selector),more);
  const find = selector => `document.querySelector(${JSON.stringify(selector)})`;
  const dialog = id => `document.querySelector('#cn-editor').shadowRoot.getElementById('${id}')`;
  const open = () => b.run(`Boolean(document.querySelector('#cn-editor'))`);
  const saved = () => b.run(`JSON.parse(document.documentElement.dataset.gm || '{}')`);
  const requests = () => b.run(`JSON.parse(document.documentElement.dataset.requests || '[]')`);
  const set = (id, value) => b.run(`(() => { const e = ${dialog(id)}; e.value = ${JSON.stringify(value)}; for (const t of ['input','change']) e.dispatchEvent(new Event(t,{bubbles:true})); })()`);
  const css = (selector, property) => b.run(`getComputedStyle(${find(selector)}).getPropertyValue('${property}')`);
  const until = async (check, what) => { for (let i = 0; i < 30; i++) { if (await check()) return; await new Promise(r => setTimeout(r,50)); } assert.fail('Timed out: '+what); };
  const menu = name => b.run(`(() => { document.documentElement.dataset.menu = ${JSON.stringify(name)}; document.dispatchEvent(new Event('test-menu')); })()`);

  // --- Rating graph
  await b.open('/profile/tester?data=many');
  const [gx,gy,gw,gh] = await b.run(`(() => { const r = document.querySelector('.cn-graph').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })()`);
  const dots = () => b.run(`document.querySelectorAll('.cn-graph svg>circle').length`);
  const tip = () => b.run(`(() => { const box = e => e.getBoundingClientRect(), t = document.querySelector('.cn-tip'), a = box(t), c = box(document.querySelector('.cn-at circle')), g = box(document.querySelector('.cn-graph'));
    return {hidden:t.hidden, pinned:t.classList.contains('cn-pinned'), text:t.innerText, over:!t.hidden && a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top,
      inside:a.left >= g.left-1 && a.right <= g.right+1 && a.top >= g.top-1 && a.bottom <= g.bottom+1}; })()`);
  const drag = async (from, to) => { await b.move(gx+from,gy+90); await b.down(); await b.move(gx+(from+to)/2,gy+92); await b.move(gx+to,gy+95); await b.up(); };
  await test('graph covers the original exactly and hides it',async () => {
    assert.equal(await dots(),313);  // Every contest, plus the mark on the best one.
    assert.deepEqual([gx,gy,gw,gh].map(Math.round),(await b.run(`(() => { const r = document.querySelector('#usersRatingGraphPlaceholder').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })()`)).map(Math.round));
    assert.equal(await css('canvas','visibility'),'hidden');
  });
  await test('graph tooltip follows the pointer, clear of the point',async () => {
    for (let x = 45; x < 838; x += 122) for (const y of [15,150,270]) {
      await b.move(gx+x,gy+y);
      const t = await tip();
      assert.ok(!t.hidden && !t.over && t.inside,JSON.stringify([x,y,t]));
    }
    await b.move(2,2);
    assert.ok((await tip()).hidden);
  });
  await test('graph click pins a contest with working links',async () => {
    await click(gx+400,gy+90);
    const before = await tip();
    await b.move(gx+100,gy+200);
    const after = await tip();
    assert.ok(before.pinned && after.pinned && before.text === after.text);
    assert.match(await b.run(`${find('.cn-round')}.getAttribute('href')`),/^\/contest\/\d+\/standings/);
    assert.match(await b.run(`${find('.cn-share')}.getAttribute('href')`),/^\/bestRatingChanges\/\d+$/);
    await click(gx+100,gy+200);
    assert.ok(!(await tip()).pinned);
  });
  await test('graph drag zooms and double-click resets',async () => {
    await new Promise(r => setTimeout(r,600));  // Not a double click with the one above.
    await drag(400,520);
    const zoomed = await dots();
    assert.ok(zoomed > 5 && zoomed < 110,String(zoomed));
    await new Promise(r => setTimeout(r,600));
    await b.move(gx+430,gy+130); await b.double();
    assert.equal(await dots(),313);
    for (const [from,to] of [[700,300],[838,900]]) {
      await drag(from,to);
      assert.ok(await dots() > 0);
      assert.doesNotMatch(await b.run(`document.querySelector('.cn-graph svg').innerHTML`),/NaN|Infinity/);
    }
  });
  await test('graph arrow keys step through contests',async () => {
    await b.open('/profile/tester?data=many');
    await b.run(`${find('.cn-graph')}.focus()`);
    await b.key('ArrowLeft'); const first = await tip();
    await b.key('ArrowLeft'); const second = await tip();
    assert.ok(!first.hidden && first.text !== second.text);
    assert.match(first.text,/Good Bye <img/);
    await b.key('Escape');
    assert.ok((await tip()).hidden);
    assert.equal(await b.run('window.xss || 0'),0);
  });
  await test('graph shows the max rating, unrated contests and late data',async () => {
    await b.open('/profile/tester?data=some&late');
    assert.ok(await dots() > 50);
    assert.equal(await b.run(`${find('.cn-peak text')}.textContent.replace(/\\s+/g,' ')`),'max 2442');
    await b.open('/profile/tester?data=all');
    assert.equal(await b.run(`document.querySelectorAll('.cn-graph svg>circle[style*="--cn-sub"]').length`),40);
    await b.open('/profile/tester?data=one');
    assert.equal(await dots(),2);
  });
  await test('original graph returns if its data is unusable',async () => {
    for (const data of ['none','broken']) {
      await b.open('/profile/tester?data='+data);
      assert.equal(await css('canvas','visibility'),'visible');
    }
  });

  // --- Themes, header and older boxes
  await test('theme picker starts at Abyss, previews, saves and resets',async () => {
    await b.open('/profile/tester?handles');
    assert.equal(await css(':root','--cn-bg'),'#071620');
    await menu('Theme…');
    assert.equal(await b.run(`${dialog('preset')}.value`),'Abyss');
    await set('preset','Dracula');
    assert.equal(await css(':root','--cn-bg'),'#282a36');
    await press(dialog('cancel'));
    await until(async () => !await open(),'dialog closes');
    assert.equal(await css(':root','--cn-bg'),'#071620');
    await menu('Theme…');
    await set('preset','Charcoal');
    await press(dialog('save'));
    assert.equal((await saved()).theme,'#22272e');
    assert.equal(await css(':root','--cn-bg'),'#22272e');
    await until(async () => !await open(),'dialog closes');
    await menu('Theme…');
    assert.equal(await b.run(`${dialog('preset')}.value`),'Charcoal');
    await press(dialog('reset'));
    assert.equal(await css(':root','--cn-bg'),'#071620');
    await b.open(`/profile/tester?handles&${gm({theme:'#282a36'})}`);  // A saved theme beats the default.
    assert.equal(await css(':root','--cn-bg'),'#282a36');
  });
  await test('bell and message line leave no box, however the bell is built',async () => {
    for (const bell of ['img','parent','background','late']) {
      await b.open(`/?bell=${bell}&${gm({theme:'#071620'})}`);
      const [x,y,w,h] = await b.run(`(() => { const r = document.querySelector('.B').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; })()`);
      const [nx,ny] = await b.run(`(() => { const r = document.querySelector('.N').getBoundingClientRect(); return [r.x,r.y]; })()`);
      const [page,...others] = await b.pixels([[300,40],[x+1.5,y+1.5],[x+w-1.5,y+1.5],[nx+2,ny+2],[x+w/2,y+h*.45]]), shape = others.pop();
      const apart = color => Math.max(...color.map((v,i) => Math.abs(v-page[i])));
      for (const color of others) assert.ok(apart(color) <= 2,`${bell}: ${color} on ${page}`);
      assert.ok(apart(shape) > 60,`${bell}: the bell itself is hard to see`);
      assert.equal(await b.run(`${find('.FL')}.className`),'FL');
    }
  });
  await test('older boxes and tag marks have no white corners',async () => {
    await b.open('/?boxes');
    assert.equal(await css('.roundbox-lt','background-image'),'none');
    assert.equal(await css('#old','border-top-left-radius'),'6px');
    const [x,y] = await b.run(`(() => { const r = document.querySelector('#mark').getBoundingClientRect(); return [r.x,r.y]; })()`);
    const [tag,corner] = await b.pixels([[x-2,y+5],[x+1.2,y+1.2]]);  // Just left of the mark, and its corner.
    assert.ok(Math.max(...tag.map((v,i) => Math.abs(v-corner[i]))) <= 3,`${corner} on ${tag}`);
  });
  await test('icons lose their white square, but flags and clear icons stay as they are',async () => {
    await b.open('/?icons');
    await until(() => b.run(`[...document.querySelectorAll('.I')].length === 4 && [...document.querySelectorAll('.I')].every(i => i.naturalWidth)`),'icons load');
    const spots = await b.run(`[...document.querySelectorAll('.I')].map(i => { const r = i.getBoundingClientRect(); return [r.x+1.5,r.y+1.5]; })`);
    const [white,late,clear,flag,page] = await b.pixels([...spots,[spots[0][0]-8,spots[0][1]]]);
    for (const [name,corner] of Object.entries({white,late,clear}))
      assert.ok(Math.max(...page.map((v,i) => Math.abs(v-corner[i]))) <= 3,`${name}: ${corner} on ${page}`);
    assert.ok(Math.min(...flag) > 235,`flag: ${flag}`);
    assert.deepEqual(await b.run(`[...document.querySelectorAll('.I')].map(i => i.classList.contains('cn-boxed'))`),[true,true,false,false]);
  });

  await test('light colors in the site\'s own styles turn dark, even late ones',async () => {
    await b.open('/profile/tester?light');
    // Brightness of each background and text color, from 0 to 1.
    const seen = () => b.run(`(() => { const lum = c => { const v = c.match(/[\\d.]+/g).map(Number), k = c.startsWith('color(') ? 1 : 255;
        return v.length > 3 && !v[3] ? null : v.slice(0,3).map(x => { x /= k; return x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4; }).reduce((s,x,i) => s+x*[.2126,.7152,.0722][i],0); };
      return Object.fromEntries([...document.querySelectorAll('[class^="L-"],.solved,.ac_results,.ac_results li')].map(e => { const s = getComputedStyle(e);
        return [e.className,[lum(s.backgroundColor),lum(s.color),lum(s.borderTopColor)]]; })); })()`);
    await until(async () => (await seen())['L-late'][0] !== null,'late style');
    await until(async () => (await seen())['L-late'][0] < .1,'late style turns dark');
    const all = await seen();
    for (const [name,[back,text]] of Object.entries(all)) {
      if (name === 'L-button') { assert.ok(back > .2 && text > .9,'solid buttons keep their color'); continue; }
      assert.ok(back === null || back < .06,`${name} is still light: ${back}`);
      assert.ok((text+.05)/((back ?? .02)+.05) > 4.5,`${name} is hard to read`);
    }
    assert.ok(all['L-menu'][2] < .2,'menu border');
    assert.equal(new Set(['ac_results','ac_odd','ac_over'].map(k => all[k][0].toFixed(4))).size,3);  // Rows stay distinct.
  });
  await test("Codeforces' sample highlight is recolored and nothing covers the text",async () => {
    await b.open(problem+'?samples');
    const look = () => b.run(`[...document.querySelectorAll('.test-example-line')].map(e => { const c = getComputedStyle(e);
      return [c.backgroundColor, c.boxShadow, c.borderLeftWidth, c.paddingLeft, getComputedStyle(e,'::before').content].join('|'); })`);
    const before = await look();
    await b.move(...await center(find('.input .test-example-line-1')));
    const after = await look(), changed = after.flatMap((v,i) => v === before[i] ? [] : [i]);
    assert.deepEqual(changed,[1,2,4]);  // Both input lines of the test, and its output.
    for (const v of [...before,...after]) assert.match(v,/^rgb\(\d+, \d+, \d+\)\|none\|0px\|0px\|none$/);
    assert.notEqual(after[1],'rgb(255, 253, 231)|none|0px|0px|none');
    await b.move(2,2);
    assert.deepEqual(await look(),before);
  });
  await test('your rows stand out among others, but not where every row is yours',async () => {
    // Each row's background, left edge and red, with the pointer on the row at index `over`.
    const rows = async (kinds, over) => {
      await b.open(`/submissions/x?status=${kinds}`);
      await b.move(...over === undefined ? [2,2] : await center(`document.querySelectorAll('[data-submission-id]')[${over}]`));
      return b.run(`[...document.querySelectorAll('[data-submission-id]')].map(r => { const c = getComputedStyle(r.cells[0]);
        return [getComputedStyle(r.cells[1]).backgroundColor, c.backgroundColor, c.borderLeftWidth, c.borderLeftColor, getComputedStyle(r.querySelector('a')).color].join('|'); })`);
    };
    const others = await rows('nnnn'), hovered = await rows('nnnn',1), stripe = await rows('nnnn',0);
    assert.deepEqual(await rows('yyyy'),others);
    assert.deepEqual(await rows('yyyy',1),hovered);
    assert.deepEqual(await rows('yyyy',0),stripe);
    assert.ok(others[0] === others[2] && others[1] === others[3]);
    const back = row => row.split('|')[0];
    assert.equal(back(stripe[0]),back(hovered[1]));  // One hover color, unlike either stripe.
    assert.ok(![others[0],others[1]].map(back).includes(back(hovered[1])));
    const mixed = await rows('yynn');
    assert.equal(mixed[0],mixed[1]);  // The same on dark and light rows.
    assert.ok(!others.includes(mixed[0]) && ![stripe[0],hovered[1]].includes(mixed[0]));
    assert.equal((await rows('yynn',0))[0],mixed[0]);
    assert.deepEqual(mixed.slice(2),others.slice(2));
  });

  // --- Handles
  await test('handle colors apply to that handle only',async () => {
    await b.open(`/profile/tester?handles&${gm({handles:[['tester',{a:'#112233',b:'#445566',flow:false}],['bad"name',{a:'#112233',b:'#445566'}]]})}`);
    assert.match(await css('#tester','background-image'),/rgb\(17, 34, 51\).*rgb\(68, 85, 102\)/);
    assert.equal(await css('#other','background-image'),'none');
  });
  await test('Alt+click edits a handle, and Use rank restores it',async () => {
    await b.open('/profile/tester?handles');
    await press(find('#tester'),{alt:true});
    await until(open,'dialog opens');
    await set('a','#aa1100'); await set('b','#00bb22');
    await press(dialog('save'));
    assert.deepEqual((await saved()).handles,[['tester',{a:'#aa1100',b:'#00bb22',flow:true}]]);
    assert.match(await css('#tester','background-image'),/rgb\(170, 17, 0\)/);
    assert.equal(await css('#other','background-image'),'none');
    await press(find('#tester'),{alt:true});
    await until(open,'dialog opens again');
    await press(dialog('reset'));
    assert.deepEqual((await saved()).handles,[]);
    assert.equal(await css('#tester','background-image'),'none');
    assert.match(await b.run('location.pathname'),/^\/profile\/tester$/);
  });

  // --- Countdown
  const ends = () => b.run(`['--cn-start','--cn-end'].map(p => ${find('.countdown')}.style.getPropertyValue(p))`);
  await test('countdown warms up in the last half hour and never changes the text',async () => {
    await b.open('/contest/1919?clock=1:30:00');
    assert.deepEqual(await ends(),['#66efc1','#73bfff']);
    assert.match(await css('.countdown','background-image'),/gradient/);
    const tick = async text => { await b.run(`${find('.countdown')}.textContent = '${text}'`); await new Promise(r => setTimeout(r,120)); };
    await tick('0:15:00');
    assert.ok(!['#66efc1','#ffce64'].includes((await ends())[0]));
    await tick('0:00:00');
    assert.deepEqual(await ends(),['#ffce64','#ff637d']);
    assert.equal(await b.run(`${find('.countdown')}.textContent`),'0:00:00');
    await tick('Finished');
    assert.equal(await b.run(`${find('.countdown')}.classList.contains('cn-clock')`),false);
  });
  await test('countdown colors are editable, and only contests have them',async () => {
    await b.open('/contest/1919?clock=1:30:00');
    await press(find('.countdown'),{alt:true});
    await until(open,'dialog opens');
    await set('a','#010203'); await set('minutes','120');
    await press(dialog('save'));
    const clock = (await saved()).clock;
    assert.deepEqual([clock.a,clock.minutes],['#010203',120]);
    assert.notEqual((await ends())[0],'#66efc1');
    await b.open('/blog/entry/1?clock=1:30:00');
    assert.equal(await b.run(`${find('.countdown')}.classList.contains('cn-clock')`),false);
  });

  // --- gitgud notes. The helper itself is tested in notes_test.py.
  const write = async (text, confidence) => {
    await b.type(text);
    if (confidence) { await b.run(`${dialog('confidence')}.focus()`); await b.type(confidence); }
    await b.key('Enter',{ctrl:true});
  };
  await test('Alt+N sends a note to the local helper',async () => {
    await b.open(`${problem}?phase=virtual&${gm({'notes-pairing':pairing})}`);
    await b.key('n',{alt:true});
    await until(open,'dialog opens');
    assert.equal(await b.run(`${dialog('mode')}.value`),'start-vc');
    await write('try parity','70');
    await until(async () => (await requests()).length === 1 && !await open(),'note is sent');
    const [sent] = await requests();
    assert.deepEqual([sent.method,sent.url,sent.headers['X-CF-Night-Key']],['POST','http://127.0.0.1:23456/cf-night/v1/note','ab'.repeat(32)]);
    assert.deepEqual(sent.data,{mode:'start-vc',contest:1919,index:'A',text:'try parity',confidence:70});
    assert.match(await b.run(`[...document.querySelectorAll('[role=status]')].at(-1).textContent`),/Saved · vc · 1919A · 70%/);
  });
  await test('the note goes where the page says you are',async () => {
    for (const [where,mode] of [[problem+'?phase=live','start-live'],[problem+'?phase=practice','practice'],[problem+'?phase=spectator','auto'],
      [problem+'?phase=finished','auto'],['/problemset/problem/1919/A?x','practice'],['/gym/700001/problem/B?x','mashup']]) {
      await b.open(where);
      await b.key('n',{alt:true});
      await until(open,where);
      assert.equal(await b.run(`${dialog('mode')}.value`),mode,where);
    }
    await b.open(problem+'?phase=virtual');
    await b.key('N',{alt:true,shift:true});
    await until(open,'Alt+Shift+N');
    assert.equal(await b.run(`${dialog('mode')}.value`),'start-live');
  });
  await test('a mashup note says which mashup the Gym is, from the name gitgud gave it',async () => {
    const id = '0123456789abcdef';
    for (const [gym,name,local] of [[700001,'gitgud '+id,id],[700001,'My gitgud training',null],[700002,'gitgud '+id,null]]) {
      await b.open(`/gym/${gym}/problem/B?mashup=${encodeURIComponent(name)}&${gm({'notes-pairing':pairing})}`);
      await b.key('n',{alt:true});
      await until(open,'dialog opens');
      assert.equal(await b.run(`${dialog('copy')}.title.split(' · ')[1]`),
        local ? `gitgud mashup --id ${id} note B` : `gitgud mashup note ${gym} B`);
      await write('try parity');
      await until(async () => (await requests()).length === 1 && !await open(),'note is sent');
      assert.deepEqual((await requests())[0].data,
        {mode:'mashup',contest:gym,index:'B',text:'try parity',confidence:null,...(local && {mashup:local})});
    }
  });
  await test('notes ask to pair first and keep your text when saving fails',async () => {
    await b.open(problem+'?phase=virtual');
    await b.key('n',{alt:true});
    await until(open,'dialog opens');
    await write('idea');
    assert.match(await b.run(`${dialog('error')}.textContent`),/Pair once/);
    assert.deepEqual(await requests(),[]);
    await b.open(`${problem}?phase=virtual&${gm({'notes-pairing':pairing,refuse:'Another vc session is open.'})}`);
    await b.key('n',{alt:true});
    await until(open,'dialog opens');
    await write('idea');
    await until(() => b.run(`${dialog('error')}.textContent === 'Another vc session is open.'`),'the reason is shown');
    assert.equal(await b.run(`${dialog('text')}.value`),'idea');
  });
  await test('Alt+N does nothing while typing or away from a problem',async () => {
    await b.open('/profile/tester?handles');
    await b.key('n',{alt:true});
    assert.equal(await open(),false);
    await b.open(problem+'?handles');
    await b.run(`${find('#box')}.focus()`);
    await b.key('n',{alt:true});
    assert.equal(await open(),false);
  });
  await test('no errors on any page',() => assert.deepEqual(b.errors,[]));
}

let failed = 0;
async function browser(name, start) {
  const lines = [], began = Date.now();
  let passed = 0, driver;
  const test = async (title, body) => {
    try { await body(); passed++; }
    catch (error) { failed++; lines.push(`  FAIL ${title}\n       ${error.message.split('\n').slice(0,6).join('\n       ')}`); }
  };
  try { await features(driver = await start(site),test); }
  catch (error) { failed++; lines.push('  STOPPED '+error.message); }
  await driver?.close();
  console.log([`${name}: ${passed} passed${lines.length ? `, ${lines.length} failed` : ''} (${Math.round((Date.now()-began)/1000)}s)`,...lines].join('\n'));
}
function command(name, program, args) {
  return new Promise(done => {
    let out = '';
    const child = spawn(program,args,{cwd:here});
    child.stdout.on('data',d => { out += d; }); child.stderr.on('data',d => { out += d; });
    child.on('error',error => { out += error.message; });
    child.on('close',code => { if (code) failed++; console.log(`${name}: ${code ? 'FAILED\n'+out : 'passed'}`); done(); });
  });
}
await Promise.all([
  wanted('chrome') && browser('Chrome',chrome),
  wanted('firefox') && browser('Firefox',firefox),
  wanted('colors') && command('Colors',process.execPath,['--test','palette.mjs']),
  wanted('notes') && command('gitgud notes','python3',['-B','notes_test.py']),
]);
server.close();
console.log(failed ? 'Something failed.' : 'All good.');
process.exit(failed ? 1 : 0);
