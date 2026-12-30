// Stand-ins for the userscript manager. Settings start from ?gm={json}. What the script saves or
// sends is mirrored on <html data-gm data-requests>, where the tests can read it from the page.
const mem = JSON.parse(new URLSearchParams(location.search).get('gm') || '{}');
const menu = {}, requests = [];
const mirror = () => Object.assign(document.documentElement.dataset, {gm:JSON.stringify(mem), requests:JSON.stringify(requests)});
const GM_addStyle = css => {
  const style = document.createElement('style');
  style.textContent = css;
  (document.head || document.documentElement).append(style);
};
const GM_getValue = (key, fallback) => key in mem ? mem[key] : fallback;
const GM_setValue = (key, value) => { mem[key] = value; mirror(); };
const GM_registerMenuCommand = (name, run) => { menu[name] = run; };
const GM_setClipboard = text => { mem.clipboard = text; mirror(); };
const GM_xmlhttpRequest = ({method, url, headers, data, onload}) => {
  requests.push({method, url, headers, data:JSON.parse(data)});
  mirror();
  const {ping, mode} = JSON.parse(data);
  const reply = mem.refuse && !ping ? {status:422, body:{error:mem.refuse}}
    : {status:200, body:ping ? {ok:true} : {ok:true, mode:mode === 'auto' ? 'vc' : mode.replace('start-','')}};
  setTimeout(() => onload({status:reply.status, responseText:JSON.stringify(reply.body)}),20);
};
const unsafeWindow = window.wrappedJSObject || window;
document.addEventListener('test-menu', () => menu[document.documentElement.dataset.menu]());
// The script's dialogs use closed shadow roots. Open them so the tests can look inside.
const attach = Element.prototype.attachShadow;
Element.prototype.attachShadow = function(options) { return attach.call(this,{...options, mode:'open'}); };
