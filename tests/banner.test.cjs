const {test} = require('bun:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const base = path.join(__dirname,'..','extension');
const tenant = require('./fixture.cjs');

function createFixture({getPrefs, fixedWrapper = false, stuckAtTop = false} = {}) {
  const made = new Map(), attrs = new Map(), listeners = new Map();
  function element(key) {
    if (!made.has(key)) made.set(key,{
      hidden:false, disabled:false, classList:{add(){},toggle(){}},
      style:{getPropertyValue(k){return this[k] ?? '';},setProperty(k,v){this[k]=v;}}, dataset:{}, isConnected:true,
      focus(){}, remove(){this.isConnected=false;}, append(){}, getBoundingClientRect:()=>({height:40}),
      addEventListener(event,fn){listeners.set(key+event,fn);},
      setAttribute(k,v){attrs.set(key+k,v);},
      attachShadow:()=>({querySelector:element,addEventListener(){}})
    });
    return made.get(key);
  }
  const body={firstChild:null, prepend(el){el.isConnected=true;el.nextSibling=null;this.firstChild=el;}};
  const rect = (top,height) => ({top,height,bottom:top+height});
  const wrapper = fixedWrapper ? {
    style:{top:'0px'}, parentElement:body, position:'fixed',
    getBoundingClientRect(){return rect(parseFloat(this.style.top),48);}
  } : null;
  const top = () => wrapper ? wrapper.getBoundingClientRect().top : stuckAtTop ? 0 : 40;
  const header={style:{},parentElement:wrapper ?? body, getBoundingClientRect:()=>rect(top(),48),
    before(el){el.isConnected=true;el.nextSibling=this;body.firstChild=null;}};
  const a={header,account:{parentElement:header,getBoundingClientRect:()=>rect(top()+5,34)},domain:'a.example.com',name:'A'}, b={...a,domain:'b.example.com',name:'B'};
  let live=a;
  const store={}, writes=[], windows = {};
  const sandbox={
    URL, queueMicrotask, console, location:{origin:'https://portal.azure.com',href:'https://portal.azure.com/'},
    AzureTenantBanner:{...tenant,read:()=>live},
    CSSStyleSheet: class {replaceSync(){}}, getComputedStyle:el=>({position:el.position ?? 'static',top:el.style?.top ?? 'auto'}),
    MutationObserver:class {observe(){}}, ResizeObserver:class {observe(){}},
    window:{innerHeight:800,addEventListener:(event,fn)=>{windows[event]=fn;}},
    document:{body,documentElement:{},createElement:tag=>tag==='div'?element('host'):{
      classList:{add(){}},style:{},dataset:{},setAttribute(k,v){this[k]=v;},
      addEventListener(_key,fn){this.click=fn; element('swatch'+this.title).choose=fn;}
    },addEventListener(){}},
    chrome:{storage:{onChanged:{addListener(){}},local:{
      get:getPrefs || (async()=>({...store})),
      set:async values=>{writes.push('set');Object.assign(store,values);},
      remove:async key=>{writes.push('delete');delete store[key];}
    }}}
  };
  vm.runInNewContext(fs.readFileSync(path.join(base,'banner.js'),'utf8'),sandbox);
  return {a,b,body,wrapper,store,writes,attrs,element,press:key=>listeners.get(key+'click')(),
    changeDirectory(next) {live=next; windows.hashchange();},
    changeScope(hash) {sandbox.location.href='https://portal.azure.com/'+hash; windows.hashchange();}};
}
const flush = () => new Promise(setImmediate);

test('mock portal controls, profile storage, and a stale settings panel', async () => {
  const {a,b,store,writes,attrs,element,press,changeDirectory}=createFixture();
  await flush();
  assert.equal(element('.manage').textContent,'登録');
  press('.manage');
  element('.name').value='本番'; element('swatch黄黒縞').choose();
  press('.save'); await flush();
  assert.equal(store[tenant.key+a.domain].style,'stripe');
  assert.equal(attrs.get('.managearia-expanded'),'false');
  assert.equal(element('.manage').textContent,'管理');
  press('.manage'); changeDirectory(b);
  assert.ok(element('.save').disabled && element('.remove').disabled);
  changeDirectory(a);
  assert.ok(element('.save').disabled && element('.remove').disabled);
  press('.save'); press('.remove');
  assert.deepEqual(writes,['set']);
  press('.close'); press('.manage'); press('.remove'); await flush();
  assert.equal(element('.manage').textContent,'登録');
  assert.deepEqual(writes,['set','delete']);
  changeDirectory({...a,domain:null});
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.ok(element('.manage').disabled);
  changeDirectory(null);
  assert.equal(element('host').isConnected,false);
});


test('late local settings from A cannot revive A color after the same account moves to B', async () => {
  const pending=Promise.withResolvers();
  const {a,b,element,changeDirectory}=createFixture({getPrefs:()=>pending.promise});
  changeDirectory({...a,domain:null});
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.bar').style.backgroundColor,'');
  changeDirectory(b);
  assert.equal(element('.readout code').textContent,b.domain);
  pending.resolve({[tenant.key+a.domain]:{name:'A production',style:'#C62828'}});
  await flush();
  assert.equal(element('.badge').textContent,'○ 未登録');
  assert.equal(element('.bar').style.backgroundColor,'');
  assert.equal(element('.alias').textContent,'');
  changeDirectory(a);
  assert.equal(element('.bar').style.backgroundColor,'#C62828');
});

test('fallback shows a verified directory without a known header and turns gray as soon as it is unknown', async () => {
  const {a,b,body,element,press,changeDirectory,writes}=createFixture({
    getPrefs:async()=>({[tenant.key+'a.example.com']:{name:'A production',style:'#C62828'}})
  });
  await flush();
  changeDirectory({...a,header:null});
  assert.equal(body.firstChild,element('host'));
  assert.equal(element('.readout code').textContent,a.domain);
  assert.equal(element('.bar').style.backgroundColor,'#C62828');
  press('.manage');
  changeDirectory({...a,header:null,domain:null});
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.bar').style.backgroundColor,'');
  assert.ok(element('.save').disabled && element('.remove').disabled);
  press('.save'); press('.remove');
  assert.deepEqual(writes,[]);
  changeDirectory(b);
  assert.equal(element('host').nextSibling,b.header);
  assert.equal(element('.readout code').textContent,b.domain);
  assert.equal(element('.bar').style.backgroundColor,'');
});

test('a directory navigation grays out the old DOM even before it is replaced', async () => {
  const {a,b,element,changeScope,changeDirectory}=createFixture({
    getPrefs:async()=>({[tenant.key+'a.example.com']:{name:'A production',style:'#C62828'}})
  });
  await flush();
  assert.equal(element('.bar').style.backgroundColor,'#C62828');
  changeScope('#@b.example.com/home');
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.equal(element('.bar').style.backgroundColor,'');
  changeDirectory(b);
  assert.equal(element('.readout code').textContent,b.domain);
  assert.notEqual(element('.readout code').textContent,a.domain);
  assert.equal(element('.bar').style.backgroundColor,'');
});

test('an unlabeled fixed toolbar wrapper moves down by the banner height and is restored on removal', async () => {
  const {a,wrapper,body,element,changeDirectory}=createFixture({fixedWrapper:true});
  await flush();
  changeDirectory({...a,header:null});
  assert.equal(body.firstChild,element('host'));
  assert.equal(wrapper.style.top,'40px');
  assert.equal(element('host').style.getPropertyValue('--azure-banner-top'),'');
  changeDirectory(null);
  assert.equal(wrapper.style.top,'0px');
});
test('a toolbar that cannot move gets precedence over the banner', async () => {
  const {a,element,changeDirectory}=createFixture({stuckAtTop:true});
  await flush();
  changeDirectory(a);
  assert.equal(element('host').style.getPropertyValue('--azure-banner-top'),'48px');
});
