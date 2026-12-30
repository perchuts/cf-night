// Minimal drivers for Chrome (DevTools protocol) and Firefox (WebDriver BiDi), with real input events.
// Each uses a throwaway profile, never yours. Firefox runs the script isolated from the page, as Tampermonkey does.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = import.meta.dirname, sleep = ms => new Promise(r => setTimeout(r,ms));
async function connect(url) {
  const ws = new WebSocket(url), waiting = new Map(), listeners = [];
  await new Promise((ok,no) => { ws.onopen = ok; ws.onerror = () => no(Error('Could not connect to the browser.')); });
  let last = 0;
  ws.onmessage = ({data}) => {
    const m = JSON.parse(data);
    if (m.id == null) return listeners.forEach(f => f(m));
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) => new Promise((ok,no) => {
    waiting.set(++last, m => m.error ? no(Error(`${method}: ${m.message || m.error.message}`)) : ok(m.result));
    ws.send(JSON.stringify({id:last, method, params}));
  });
  return {send, listeners};
}
// Prints "<something> ws://..." on stderr when ready.
function launch(command, args, ready, env) {
  const child = spawn(command,args,{detached:true, stdio:['ignore','ignore','pipe'], env:{...process.env,...env}});
  return new Promise((ok,no) => {
    let log = '';
    child.on('error',no);
    child.stderr.on('data', d => { const m = (log += d).match(ready); if (m) ok({url:m[1], child}); });
    setTimeout(() => no(Error(`${command} did not start: ${log.slice(-300)}`)),40000).unref();
  });
}
async function stop(child, profile) {
  try { process.kill(-child.pid); } catch { /* Already closed. */ }
  await sleep(700);
  fs.rmSync(profile,{recursive:true, force:true, maxRetries:6, retryDelay:250});
}
const json = code => `(async () => JSON.stringify(await (${code})))()`;
const shared = (run, screenshot) => ({
  run,
  // Colors at points given in CSS pixels, read back from a real screenshot.
  pixels: async points => run(`(async () => { const i = new Image(); i.src = 'data:image/png;base64,${await screenshot()}'; await i.decode();
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
    const x = c.getContext('2d'), k = i.naturalWidth/innerWidth; x.drawImage(i,0,0);
    return ${JSON.stringify(points)}.map(([a,b]) => [...x.getImageData(Math.round(a*k),Math.round(b*k),1,1).data].slice(0,3)); })()`),
});

export async function chrome(site) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(),'cf-night-chrome-'));
  const {url,child} = await launch('google-chrome',['--headless=new','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','about:blank'],/listening on (ws:\S+)/);
  const list = await (await fetch(`http://${new URL(url).host}/json`)).json();
  const {send,listeners} = await connect(list.find(t => t.type === 'page').webSocketDebuggerUrl), errors = [];
  listeners.push(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || 'error'); });
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:940, height:470, deviceScaleFactor:1.25, mobile:false});
  const run = async code => {
    const r = await send('Runtime.evaluate',{expression:json(code), awaitPromise:true, returnByValue:true});
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || 'evaluation failed');
    return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
  };
  let at = [0,0], held = 0;
  const mouse = (type, more = {}) => send('Input.dispatchMouseEvent',{type, x:at[0], y:at[1], modifiers:more.alt ? 1 : 0,
    button:type === 'mouseMoved' && !held ? 'none' : 'left', buttons:held, clickCount:more.count || (type === 'mouseMoved' ? 0 : 1)});
  const codes = {Enter:13, Escape:27, ArrowLeft:37, ArrowRight:39};
  return {
    name:'Chrome', errors, ...shared(run, async () => (await send('Page.captureScreenshot',{format:'png'})).data),
    open: async where => { await send('Page.navigate',{url:`${site}${where}${where.includes('?') ? '&' : '?'}inline`}); await sleep(330); },
    move: async (x,y) => { at = [x,y]; await mouse('mouseMoved'); },
    down: async more => { held = 1; await mouse('mousePressed',more); }, up: async more => { held = 0; await mouse('mouseReleased',more); },
    double: async () => { for (const count of [1,2]) { await mouse('mousePressed',{count}); await mouse('mouseReleased',{count}); } },
    key: async (key, {alt,ctrl,shift} = {}) => {
      const letter = key.length === 1, event = {key, code:letter ? 'Key'+key.toUpperCase() : key,
        windowsVirtualKeyCode:codes[key] || key.toUpperCase().charCodeAt(0), modifiers:(alt ? 1 : 0) + (ctrl ? 2 : 0) + (shift ? 8 : 0)};
      await send('Input.dispatchKeyEvent',{type:'rawKeyDown',...event}); await send('Input.dispatchKeyEvent',{type:'keyUp',...event});
    },
    type: text => send('Input.insertText',{text}),
    close: () => stop(child,profile),
  };
}

export async function firefox(site) {
  const snap = path.join(os.homedir(),'snap/firefox/common');  // The only place a snap can read.
  const profile = fs.mkdtempSync(path.join(fs.existsSync(snap) ? snap : os.tmpdir(),'cf-night-firefox-'));
  const extension = path.join(profile,'cf-night-extension');
  fs.mkdirSync(extension);
  fs.copyFileSync(path.join(here,'shim.js'),path.join(extension,'shim.js'));
  fs.copyFileSync(path.join(here,'../cf-night.user.js'),path.join(extension,'cf-night.user.js'));
  fs.writeFileSync(path.join(extension,'manifest.json'),JSON.stringify({manifest_version:2, name:'cf-night-test', version:'1.0',
    browser_specific_settings:{gecko:{id:'cf-night@test.local'}},
    content_scripts:[{matches:['http://127.0.0.1/*'], js:['shim.js','cf-night.user.js'], run_at:'document_start'}]}));
  const {url,child} = await launch('firefox',['--headless','--no-remote','--profile',profile,'--remote-debugging-port=0'],/BiDi listening on (ws:\S+)/,
    {MOZ_HEADLESS_WIDTH:'940', MOZ_HEADLESS_HEIGHT:'600'});
  const {send,listeners} = await connect(url+'/session'), errors = [];
  listeners.push(m => { if (m.method === 'log.entryAdded' && m.params.level === 'error') errors.push(m.params.text); });
  await send('session.new',{capabilities:{}});
  await send('session.subscribe',{events:['log.entryAdded']});
  await send('webExtension.install',{extensionData:{type:'path', path:extension}});
  const {context} = (await send('browsingContext.getTree')).contexts[0];
  const run = async code => {
    const r = await send('script.evaluate',{expression:json(code), target:{context}, awaitPromise:true});
    if (r.type === 'exception') throw Error(r.exceptionDetails.text);
    return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
  };
  const act = (type, id, actions, more = {}) => send('input.performActions',{context, actions:[{type, id, actions,...more}]});
  const pointer = action => act('pointer','mouse',[action],{parameters:{pointerType:'mouse'}});
  const special = {Enter:'\uE007', Escape:'\uE00C', ArrowLeft:'\uE012', ArrowRight:'\uE014', alt:'\uE00A', ctrl:'\uE009', shift:'\uE008'};
  const press = (type, value) => act('key','keys',[{type, value}]);
  return {
    name:'Firefox', errors, ...shared(run, async () => (await send('browsingContext.captureScreenshot',{context})).data),
    open: async where => { await send('browsingContext.navigate',{context, url:site+where, wait:'complete'}); await sleep(330); },
    move: (x,y) => pointer({type:'pointerMove', x:Math.round(x), y:Math.round(y)}),
    down: async more => { if (more?.alt) await press('keyDown',special.alt); await pointer({type:'pointerDown', button:0}); },
    up: async more => { await pointer({type:'pointerUp', button:0}); if (more?.alt) await press('keyUp',special.alt); },
    double: () => act('pointer','mouse',['pointerDown','pointerUp','pointerDown','pointerUp'].map(type => ({type, button:0})),{parameters:{pointerType:'mouse'}}),
    key: async (key, held = {}) => {
      const mods = Object.keys(held).filter(k => held[k]).map(k => special[k]), value = special[key] || key;
      await act('key','keys',[...mods.map(value => ({type:'keyDown',value})),{type:'keyDown',value},{type:'keyUp',value},
        ...mods.reverse().map(value => ({type:'keyUp',value}))]);
    },
    type: text => act('key','keys',[...text].flatMap(value => [{type:'keyDown',value},{type:'keyUp',value}])),
    close: () => stop(child,profile),
  };
}
