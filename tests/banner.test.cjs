const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const base = path.join(__dirname,'..','extension');
const tenant = require('../extension/tenant.js');

test('mock portal controls, profile storage, and a stale settings panel', async () => {
  const made = new Map(), attrs = new Map(), listeners = new Map();
  function element(key) {
    if (!made.has(key)) made.set(key,{
      hidden:false, disabled:false, classList:{add(){},toggle(){}}, style:{}, dataset:{}, isConnected:true,
      focus(){}, remove(){this.isConnected=false;}, append(){}, getBoundingClientRect:()=>({height:40}),
      addEventListener(event,fn){listeners.set(key+event,fn);},
      setAttribute(k,v){attrs.set(key+k,v);},
      attachShadow:()=>({querySelector:element,addEventListener(){}})
    });
    return made.get(key);
  }
  const header={style:{},before(el){el.isConnected=true;el.nextSibling=this;}};
  const a={header,account:{},domain:'a.example.com',name:'A'}, b={...a,domain:'b.example.com',name:'B'};
  let live=a;
  const store={}, writes=[], windows = {};
  const sandbox={
    URL, queueMicrotask, console, location:{origin:'https://portal.azure.com',href:'https://portal.azure.com/'},
    AzureTenantBanner:{...tenant,read:()=>live},
    CSSStyleSheet: class {replaceSync(){}}, getComputedStyle:()=>({position:'static'}),
    MutationObserver:class {observe(){}}, ResizeObserver:class {observe(){}},
    window:{addEventListener:(event,fn)=>{windows[event]=fn;}},
    document:{documentElement:{},createElement:tag=>tag==='div'?element('host'):{
      classList:{add(){}},style:{},dataset:{},setAttribute(k,v){this[k]=v;},
      addEventListener(_key,fn){this.click=fn; element('swatch'+this.title).choose=fn;}
    },addEventListener(){}},
    chrome:{storage:{onChanged:{addListener(){}},local:{
      get:async()=>({...store}),
      set:async values=>{writes.push('set');Object.assign(store,values);},
      remove:async key=>{writes.push('delete');delete store[key];}
    }}}
  };
  vm.runInNewContext(fs.readFileSync(path.join(base,'banner.js'),'utf8'),sandbox);
  await new Promise(setImmediate);
  const press = key => listeners.get(key+'click')();
  assert.equal(element('.manage').textContent,'登録');
  press('.manage');
  element('.name').value='本番'; element('swatch黄黒縞').choose();
  press('.save'); await new Promise(setImmediate);
  assert.equal(store[tenant.key+a.domain].style,'stripe');
  assert.equal(attrs.get('.managearia-expanded'),'false');
  assert.equal(element('.manage').textContent,'管理');
  press('.manage'); live=b; windows.hashchange();
  assert.ok(element('.save').disabled && element('.remove').disabled);
  live=a; windows.hashchange();
  assert.ok(element('.save').disabled && element('.remove').disabled);
  press('.save'); press('.remove');
  assert.deepEqual(writes,['set']);
  press('.close'); press('.manage'); press('.remove'); await new Promise(setImmediate);
  assert.equal(element('.manage').textContent,'登録');
  assert.deepEqual(writes,['set','delete']);
  live={...a,domain:null}; windows.hashchange();
  assert.equal(element('.badge').textContent,'？ 未確認');
  assert.ok(element('.manage').disabled);
  live=null; windows.hashchange();
  assert.equal(element('host').isConnected,false);
});
