const {test, afterAll} = require('bun:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const tenant = require('./fixture.cjs');

const header = {};
// A Portal account button; `shown:false` means it is not rendered (display:none or hidden).
function button({shown = true, hasHeader = true, label = 'Account: user@leaked.example.com'} = {}) {
  return {ariaLabel:label, innerText:'user@leaked.example.com',
    closest(selector) { return selector.includes('fxs-topbar') ? (hasHeader ? header : null) : null; },
    getClientRects() { return shown ? [1] : []; }};
}
function node(innerText, {kind = 'tenant', hidden = false, hasHeader = true, label = 'Account: Test', control = null} = {}) {
  const className = 'fxs-avatarmenu-' + kind;
  const parent = {ariaLabel: label};
  return {
    className, innerText, parent,
    matches(selector) { return selector === '.' + className; },
    closest(selector) {
      if (selector.includes('fxs-topbar')) return hasHeader ? header : null;
      if (selector.includes('button')) return control;
      return hidden ? {} : null;
    },
    getClientRects() { return [1]; }
  };
}
function read(...nodes) {
  global.document = {querySelectorAll: selector => {
    const selectors = selector.split(',').map(s => s.trim());
    return nodes.filter(el => selectors.some(s => el.matches(s)));
  }};
  global.getComputedStyle = () => ({visibility:'visible'});
  return tenant.read();
}
afterAll(() => { delete global.document; delete global.getComputedStyle; });

test('nothing is mounted when there is no visible account', () => {
  assert.equal(read(), null);
  assert.equal(read(node('A (a.example.com)', {hidden:true})), null);
  assert.equal(read(node('A (a.example.com)', {kind:'unrelated'})), null);
});
test('a visible account button with hidden account text keeps an unverified banner (responsive Portal)', () => {
  const control = button();
  const narrow = read(node('A (a.example.com)', {hidden:true, control}), node('user@a.example.com', {kind:'username', hidden:true, control}));
  assert.equal(narrow.account, control);
  assert.equal(narrow.header, header);
  assert.equal(narrow.domain, null, 'hidden text, email and aria-label never verify a domain');
  assert.equal(narrow.name, '');
  assert.equal(tenant.same(read(node('A (a.example.com)', {control})), narrow), false);
});
test('no banner without a visible Portal account control', () => {
  assert.equal(read(node('A (a.example.com)', {hidden:true, control:button({shown:false})})), null);
  assert.equal(read(node('A (a.example.com)', {hidden:true})), null);
  assert.equal(read(node('A (a.example.com)', {kind:'unrelated', hidden:true, control:button()})), null);
});
test('dedicated tenant field works with Account: Test and without a known header', () => {
  const username = node('user@other.example.com',{kind:'username'});
  const account = node('Team One (A.Example.com)',{hasHeader:false});
  const a = read(username, account);
  const b = read(node('本番部門（corp.example.com）'));
  assert.equal(a.header, null);
  assert.equal(a.account, account);
  assert.equal(a.domain, 'a.example.com'); assert.equal(a.name, 'Team One');
  assert.equal(b.domain, 'corp.example.com'); assert.equal(b.name, '本番部門');
});
test('unverified, hidden and conflicting directory evidence cannot select a color', () => {
  assert.equal(read(node('user@prod.example.com',{kind:'username'})).domain, null);
  assert.equal(read(node('prod.example.com')).domain, null);
  assert.equal(read(node('fake (jane@a.example.com)')).domain, null);
  assert.equal(read(node('A (a.example.com) B (b.example.com)')).domain, null);
  assert.equal(read(node('A (a.example.com)'), node('B (b.example.com)')).domain, null);
  assert.equal(read(node('A (a.example.com)', {hidden:true}), node('Loading…')).domain, null);
  assert.equal(read(node('A (a.example.com)', {hidden:true}), node('B (b.example.com)')).domain, 'b.example.com');
});
test('an edit is bound to an observed account and directory, not its display name', () => {
  const original = read(node('A (a.example.com)'));
  assert.ok(tenant.same(original,{...original, name:'Renamed'}));
  assert.equal(tenant.same(original,{...original,domain:'b.example.com'}),false);
  assert.equal(tenant.same(original,{...original,account:{}}),false);
  assert.equal(tenant.same(original,null),false);
});
test('stripe is in the same selectable presets as colors; validate preferences', () => {
  assert.deepEqual(tenant.presets.at(-1), ['colorStripe','stripe']);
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
