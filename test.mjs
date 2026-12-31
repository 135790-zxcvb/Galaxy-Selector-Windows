import assert from 'node:assert/strict';
import vm from 'node:vm';
import {bundle} from './bundle.mjs';
import {validPage} from './launch.mjs';
import {readFile} from 'node:fs/promises';
const page={type:'page',url:'app://-/index.html',id:'test',webSocketDebuggerUrl:'ws://127.0.0.1:4500/devtools/page/test'};
assert(validPage(page,4500));assert(!validPage(page,4501));assert(!validPage({...page,url:'https://example.org/'},4500));
class Node {
  constructor(){Object.assign(this,{dataset:{},style:{},kids:[],selectors:{},events:{},isConnected:true});}
  appendChild(n){this.kids.push(n);return n}
  append(...n){this.kids.push(...n)}
  attachShadow(){return this.shadowRoot=new Node()}
  set innerHTML(s){this.kids=[];this.firstChild={};this.lastChild={}}
  querySelector(s){return this.selectors[s]??=new Node()}
  querySelectorAll(){return this.kids}
  setAttribute(n,v){this[n]=v}
  getAttribute(n){return this[n]}
  getContext(t){return t==='webgl2'?new Proxy({},{get:(_,k)=>()=>k!=='getExtension'?true:null}):null}
  getBoundingClientRect(){return {width:324,height:324,left:0,right:700,top:600}}
  getClientRects(){return [1]}
  addEventListener(k,f){this.events[k]=f}
  removeEventListener(k,f){if(this.events[k]===f)delete this.events[k]}
  closest(){return null}
  matches(){return true}
  remove(){this.isConnected=false}
  focus(){} setPointerCapture(){} releasePointerCapture(){}
}
const nav=new Node(),btn=new Node(),doc=new Node(),win=new Node();
nav.matches=s=>s.startsWith('nav')||s.includes('nav[');
const product={mode:'codex',onModeSelect(){}};
nav.firstElementChild={__reactFiber$test:{memoizedProps:product}};
doc.querySelectorAll=s=>s.startsWith('nav')?[nav]:s.startsWith(':is(')?[btn]:[];
doc.body=new Node();doc.createElement=()=>new Node();
const calls=[];
const p={models:['6-luna','6.1-terra','6.2-sol','6.3-astra'].map(id=>({model:'gpt-'+id,supportedReasoningEfforts:['low','high','max','ultra','persistent'].map(reasoningEffort=>({reasoningEffort}))})),model:'gpt-6.3-astra',reasoningEffort:'high',serviceTierOptions:[{value:null},{value:'priority'}],onSelectServiceTier(v){p.selectedServiceTier=v},onSelectModel(id,e){calls.push([id,e]);if(e!=='ultra'){p.model=id;p.reasoningEffort=e}}};
btn.__reactFiber$test={memoizedProps:p};
class Observer{observe(){}disconnect(){}}
const maps=[];
const context=vm.createContext({atob,Response,createImageBitmap:(blob,opt)=>{maps.push([blob.size,opt.premultiplyAlpha,opt.colorSpaceConversion]);return {}},console,window:win,document:doc,MutationObserver:Observer,ResizeObserver:Observer,innerWidth:900,innerHeight:800,getComputedStyle:()=>({visibility:'visible'}),requestAnimationFrame:()=>1,cancelAnimationFrame(){},performance,queueMicrotask,setInterval:()=>1,clearInterval(){}});
const src=await bundle();
for(const name of ['luna','terra'])assert(src.includes(await readFile('surfaces/'+name+'-material.webp','base64')));
const install=()=>assert.equal(vm.runInContext(src,context),'installed');
const click=(shiftKey=false,type='click',button=0)=>{let hit=false;win.events[type]({type,button,target:{closest:()=>btn},shiftKey,preventDefault(){hit=true},stopImmediatePropagation(){}});return hit};
install();
for(const type of ['pointerdown','mousedown','click']){
  assert(!click(true,type));assert(!click(false,type,2));
  assert(click(false,type),'missed '+type);
}
const status=()=>win[Symbol.for('gms.desktop.sandbox.v1')].status();
assert.match(status(),/按钮 1.*已就绪.*面板已打开/);
assert(click());assert.match(status(),/面板未打开/);
assert(click());

const host=doc.body.kids.at(-1),root=host.shadowRoot.kids.at(-1);
const find=s=>root.querySelector('.gms-'+s);
const panel=find('popover');
assert.equal(panel.inert,false);
assert.match(host.style.cssText,/pointer-events:none/);
assert.match(host.shadowRoot.kids[0].textContent,/gms-popover\[data-open="false"\] \*\s*\{\s*pointer-events: none !important/);
function verifyClosed(){
  assert.equal(panel.inert,true);
  assert.equal(panel.dataset.open,'false');
  assert.equal(find('submodels').inert,true);
  const input=new Node();
  input.closest=()=>null;
  for(const type of ['pointerdown','mousedown','click']){
    win.events[type]({type,button:0,target:input,preventDefault(){assert.fail('blocked input')}});
  }
  assert(click());assert.equal(panel.inert,false);
}
assert(click());verifyClosed();
doc.events.pointerdown({composedPath:()=>[new Node()]});verifyClosed();
const canvas=find('canvas');
let captured=false;
canvas.setPointerCapture=()=>{captured=true};
canvas.hasPointerCapture=()=>captured;
canvas.releasePointerCapture=()=>{captured=false};
canvas.events.pointerdown({button:0,pointerId:9,clientX:155});
assert(captured);
doc.events.keydown({key:'Escape',preventDefault(){}});
assert(!captured);verifyClosed();
assert.equal(calls.length,0);
console.log('PASS: closed panel, outside click, Escape during drag, input event passthrough, reopen');
const fire=async node=>{node.events.click();await Promise.resolve()};
await fire(find('speed-btn'));assert.equal(p.selectedServiceTier,'priority');
await fire(find('infinity-btn'));assert.equal(p.reasoningEffort,'persistent');
await fire(find('infinity-btn'));assert.equal(p.reasoningEffort,'high');
await fire(find('levels-group').kids.at(-1));assert.equal(find('effort-title').textContent,'High');
const cv=find('canvas'),ev={pointerId:1,button:0,clientX:154};
const count=calls.length;
cv.events.pointerdown(ev);cv.events.pointermove({...ev,clientX:100});cv.events.pointermove({...ev,clientX:70});
assert.equal(calls.length,count);cv.events.pointerup({...ev,clientX:70});await Promise.resolve();assert.equal(calls.length,count+1);
doc.events.keydown({key:'ArrowLeft',shiftKey:true,preventDefault(){}});await Promise.resolve();
assert.equal(p.model,'gpt-6.2-sol');assert.equal(find('infinity-btn').style.display,'none');
p.onBeforeSelectModel=()=>false;
await fire(find('levels-group').kids[1]);assert.equal(p.reasoningEffort,'low');
install();assert(!host.isConnected);
p.open=true;assert(!click(false,'pointerdown'));assert.match(status(),/原生菜单已展开/);p.open=false;
p.modelOptionsDisabled=true;assert(!click());p.modelOptionsDisabled=false;
product.mode='work';install();assert(!click());product.mode='chat';install();assert(!click());
win[Symbol.for('gms.desktop.sandbox.v1')].dispose();assert(!win.events.click);
await new Promise(r=>setTimeout(r,60));
assert.equal(maps.length,2);assert(maps.every(([size,a,b])=>size>500000&&a==='none'&&b==='none'));
console.log('PASS: page filter, embedded materials, simulated picker, tier, persistent, declined Ultra, drag, family, veto, reinstall, disabled, Work/Chat, removal');
