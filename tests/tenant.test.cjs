const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const tenant = require('../extension/tenant.js');

const header = {};
function node(innerText, options = {}) {
  return {
    innerText,
    closest(selector) { return selector.includes('fxs-topbar') ? header : options.hidden ? {} : null; },
    contains(other) { return options.child === other; },
    getClientRects() { return options.detached ? [] : [1]; }
  };
}
function read(...nodes) {
  global.document = {querySelectorAll: () => nodes};
  global.getComputedStyle = () => ({visibility:'visible'});
  return tenant.read();
}
after(() => { delete global.document; delete global.getComputedStyle; });

test('nothing is mounted when there is no visible account', () => {
  assert.equal(read(), null);
  assert.equal(read(node('Directory: A (a.example.com)', {hidden:true})), null);
});
test('explicit EN and JA account fields return directory domain, never email', () => {
  const a = read(node('user@other.example.com\nCurrent directory: Team One (A.Example.com)'));
  const b = read(node('ディレクトリ：本番部門\nプライマリ ドメイン：corp.example.com'));
  assert.equal(a.domain, 'a.example.com'); assert.equal(a.name, 'Team One');
  assert.equal(b.domain, 'corp.example.com'); assert.equal(b.name, '本番部門');
});
test('naked strings, stale hidden accounts and ambiguous or invalid evidence cannot select a color', () => {
  assert.equal(read(node('Jane\njane@prod.example.com\nprod.example.com')).domain, null);
  assert.equal(read(node('Directory: A (a.example.com)\nPrimary domain: b.example.com')).domain, null);
  assert.equal(read(node('Directory: fake (jane@a.example.com)')).domain, null);
  assert.equal(read(node('Directory: A (a.example.com)'), node('Directory: B (b.example.com)')).domain, null);
  assert.equal(read(node('Directory: A (a.example.com)', {hidden:true}), node('Loading…')).domain, null);
});
test('nested matching account elements are one account', () => {
  const child = node('Account');
  assert.equal(read(node('Directory: A (a.example.com)', {child}), child).domain, 'a.example.com');
});
test('an edit is bound to an observed account and directory, not its display name', () => {
  const original = read(node('Directory: A (a.example.com)'));
  assert.ok(tenant.same(original,{...original, name:'Renamed'}));
  assert.equal(tenant.same(original,{...original,domain:'b.example.com'}),false);
  assert.equal(tenant.same(original,{...original,account:{}}),false);
  assert.equal(tenant.same(original,null),false);
});
test('stripe is in the same selectable presets as colors; validate preferences', () => {
  assert.deepEqual(tenant.presets.at(-1), ['黄黒縞','stripe']);
  assert.ok(tenant.valid({style:'stripe',name:'Prod'}));
  assert.ok(tenant.valid({style:'#ff00FF',name:''}));
  assert.ok(!tenant.valid({style:'red;display:none',name:''}));
  assert.equal(tenant.foreground('#C62828'),'#fff');
  assert.equal(tenant.foreground('#F9A825'),'#000');
});
test('MV3 requests storage only and can run only on HTTPS Azure Portal', () => {
  const m=JSON.parse(fs.readFileSync(new URL('../extension/manifest.json', 'file://' + __filename)));
  assert.equal(m.manifest_version,3);
  assert.deepEqual(m.permissions,['storage']);
  assert.deepEqual(m.content_scripts[0].matches,['https://portal.azure.com/*']);
  assert.ok(!m.host_permissions && !m.background && !m.externally_connectable);
  const s=fs.readFileSync(new URL('../extension/banner.js', 'file://' + __filename),'utf8');
  assert.doesNotMatch(s,/\bfetch\s*\(|XMLHttpRequest|document\.cookie|chrome\.storage\.sync/);
});
