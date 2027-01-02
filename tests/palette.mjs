// Every theme, and a thousand custom backgrounds, must keep text readable and rank bands distinct.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {test} from 'node:test';

const source = fs.readFileSync(path.join(import.meta.dirname,'../cf-night.user.js'),'utf8');
const between = (a,b) => { const i = source.indexOf(a), j = source.indexOf(b,i); assert.ok(i >= 0 && j > i,`"${a}" moved`); return source.slice(i,j); };
const {themes,palette,light,blend,bands} = new Function(between('  const themes = {','  let theme =') + between('  function light(hex)','  function themeCSS') +
  between('  function blend(','  function timerColors') + between('  const bands = [','  const bandAt') + 'return {themes,palette,light,blend,bands}')();

const contrast = (a,b) => { const [x,y] = [light(a),light(b)].sort((p,q) => q-p); return (x+.05)/(y+.05); };
const oklab = hex => {
  const [r,g,b] = [1,3,5].map(i => { const v = parseInt(hex.slice(i,i+2),16)/255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4; });
  const l = Math.cbrt(.4122*r+.5363*g+.0515*b), m = Math.cbrt(.2119*r+.6807*g+.1074*b), s = Math.cbrt(.0883*r+.2817*g+.63*b);
  return [.2105*l+.7936*m-.0041*s, 1.978*l-2.4286*m+.4506*s, .0259*l+.7828*m-.8087*s];
};
const distance = (a,b) => Math.hypot(...oklab(a).map((v,i) => v-oklab(b)[i]));
const text = ['fg','sub','link','visited','title','ok','bad','keyword','str','type','lit','gray','green','cyan','blue','violet','orange','admin',
  ...Array.from({length:13},(_,i) => 'sky-'+i)];
// A custom background close to a band's own hue brings bands together, and a very saturated one
// dulls the hover, so custom ones get lower limits.
function check(background, apart = .06, lift = .025) {
  const p = palette(background), least = (name,color,surface,limit = 4.49) =>
    assert.ok(contrast(color,surface) >= limit,`${background}: ${name} has contrast ${contrast(color,surface).toFixed(2)}`);
  for (const surface of ['bg','box','band','deep','pass','fail','hover','focus'])
    for (const name of text) least(`${name} on ${surface}`,p[name],p[surface]);
  least('red on a hovered row',p['red-hover'],p.hover);
  const above = oklab(p.hover)[0]-oklab(p.band)[0];
  assert.ok(above > lift,`${background}: a hovered row is only ${above.toFixed(3)} brighter than the stripes around it`);
  least('red on bg',p.red,p.bg); least('red on box',p['red-box'],p.box); least('red on a selected row',p['red-tint'],p.focus);
  const solid = bands.filter(b => b[1] !== 'lgm').map(b => [b[0],blend(p.box,b[2],b[3])]);
  // Bands above gray must look about equally bright.
  const bright = solid.slice(1).map(([,color]) => oklab(color)[0]);
  assert.ok(Math.max(...bright)-Math.min(...bright) < .16,`${background}: one band is much brighter than another`);
  solid.slice(1).forEach(([from,color],i) => assert.ok(distance(color,solid[i][1]) > apart,
    `${background}: the band from ${from} is only ${distance(color,solid[i][1]).toFixed(3)} from the one below`));
}
for (const [name,[background]] of Object.entries(themes)) test(name,() => check(background));
test('1000 custom backgrounds',() => {
  for (let i = 0, seed = 3; i < 1000; i++) { seed = seed*48271 % 2147483647; check('#' + (seed % 0x1000000).toString(16).padStart(6,'0'),.045,.015); }
});
