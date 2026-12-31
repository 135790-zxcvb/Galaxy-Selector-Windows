// Uses the upstream Galaxy Model Selector's composer selectors and committed Fiber pattern.
function installGalaxy(){
  const key=Symbol.for('gms.desktop.sandbox.v1');
  window[key]?.dispose();
  const selector=':is([data-codex-composer-root] button[data-composer-navigation-target="reasoning"],button[data-codex-intelligence-trigger],:is([data-rail-home-surface="local-thread"],[data-rail-home-surface="client-local-thread"]) button[data-composer-navigation-target="reasoning"]):not([data-chatgpt-composer] *,[data-rail-home-surface="chatgpt-thread"] *,[data-app-shell-focus-area="right-panel"] *,[data-app-shell-active-page="false"] *)';
  let enabled=false, anchor, ui, host, sig, timer, failed=false;
  let reason='等待点击', error='', last='未点击';
  function skip(why){reason=why;}
  function status(){
    try {
      const nodes=[...document.querySelectorAll(selector)].filter(showing);
      const states=nodes.map(n=>read(n)?'已就绪':reason);
      const open=ui?.root.querySelector('.gms-popover').dataset.open==='true';
      return ['Galaxy 1.1.1',enabled?'Codex 已识别':'未识别为 Codex','按钮 '+nodes.length,...states,'最近事件 '+last,open?'面板已打开':'面板未打开',error].filter(Boolean).join(' | ');
    }catch(e){return '检测异常 '+e.name;}
  }
  const tier=v=>v==null||v==='standard'?'default':v==='priority'?'fast':v;
  const showing=n=>n?.isConnected && n.getClientRects().length && getComputedStyle(n).visibility==='visible';
  const modal=()=>[...document.querySelectorAll('[aria-modal="true"],[role="alertdialog"]')].some(showing);
  function read(node){
    if(!enabled)return skip('模式未激活');
    if(failed)return skip('面板异常');
    if(modal())return skip('存在原生对话框');
    if(!showing(node)||!node.matches(selector)||node.disabled||node.closest('[inert],[aria-disabled="true"]'))return skip('按钮不可用');
    let f=committedFiber(node), p;
    for(let i=0;f&&i<120;i++,f=f.return){
      const q=f.memoizedProps;
      if(Array.isArray(q?.models)&&typeof q.onSelectModel==='function'){p=q;break;}
    }
    if(!p)return skip('未找到原生模型回调');
    if(p.open)return skip('原生菜单已展开');
    if(p.disabled||p.daybreak?.isSaving||p.daybreak?.disabled||p.menuFooter!=null||p.modelOptionsDisabled||p.reasoningEffortDisabled)return skip('原生选择受限');
    const hidden=new Set(p.hiddenModelIds||[]), models=[];
    for(const o of p.modelOptions??p.models.map(model=>({model}))){
      const m=o.model;
      if(!m?.model||m.hidden||hidden.has(m.model)||o.disabledReason!=null||o.disabled||m.disabled)continue;
      const name=m.displayName||m.model, label=m.model+' '+name;
      const family=label.toLowerCase().match(/\b(luna|terra|sol|astra)\b/)?.[1];
      if(!family)continue;
      const persistent=family==='astra'&&/\b6[.-]3\b/.test(label);
      const efforts=(m.supportedReasoningEfforts||[]).filter(e=>!e?.disabled&&e?.disabledReason==null)
        .map(e=>typeof e==='string'?e:e.reasoningEffort)
        .filter(e=>EFFORT_ORDER.includes(e)||(persistent&&e==='persistent'));
      if(!efforts.some(e=>e!=='persistent'))continue;
      models.push({model:m.model,displayName:name,family,supportedReasoningEfforts:efforts,
        contextWindow:m.contextWindow,defaultReasoningEffort:efforts.includes(m.defaultReasoningEffort)?m.defaultReasoningEffort:efforts[0]});
    }
    const m=models.find(o=>o.model===p.model), effort=p.reasoningEffort??node.dataset.selectedReasoningEffort;
    if(!m)return skip('当前模型或档位列表未匹配');
    if(!m.supportedReasoningEfforts.includes(effort))return skip('当前推理档位未匹配');
    const allowed=p.models.find(x=>x.model===p.model)?.serviceTiers;
    const options=p.serviceTierOptionsLoading||typeof p.onSelectServiceTier!=='function'?[]:
      (p.serviceTierOptions||[]).filter(t=>!t.disabled&&t.disabledReason==null&&['default','fast','ultrafast'].includes(tier(t.value))&&
        (t.value==null||!allowed||allowed.some(a=>tier(a.id)===tier(t.value))));
    return {p,options,data:{models,model:p.model,reasoningEffort:effort,selectedServiceTier:tier(p.selectedServiceTier),tiers:options.map(t=>tier(t.value))}};
  }
  function clear(){
    clearInterval(timer);ui?.destroy();host?.remove();host=ui=anchor=sig=null;
  }
  function fail(e){error='组件异常 '+e?.name;failed=true;clear();console.warn('Galaxy: native picker restored',e?.message);}
  function position(){
    const r=anchor.getBoundingClientRect(), w=328;
    host.style.left=Math.max(w+4,Math.min(innerWidth-6,r.right))+'px';
    host.style.top=Math.max(w+14,Math.min(innerHeight-4,r.top))+'px';
  }
  function refresh(force=false){
    try{
      if(!ui)return;
      if(ui.root.querySelector('.gms-popover').dataset.open!=='true'){clearInterval(timer);return;}
      const v=read(anchor);
      if(!v){
        clear();return;
      }
      position();
      const next=JSON.stringify(v.data);
      if(force||sig!==next){ui.update(v.data);sig=next;}
    }catch(e){fail(e);}
  }
  function send(id,effort,speed){
    try{
      const v=read(anchor);
      if(!v||JSON.stringify(v.data)!==sig)return refresh(true);
      const {p,options,data}=v;
      if(speed!==undefined){
        const choice=options.find(t=>tier(t.value)===speed);
        if(choice)p.onSelectServiceTier(choice.value);
      }else if(data.models.some(m=>m.model===id&&m.supportedReasoningEfforts.includes(effort))&&p.onBeforeSelectModel?.(id)!==false){
        p.onSelectModel(id,effort);
        if(id!==data.model)p.onSelectModelOption?.();
      }
    }catch(e){fail(e);}
    finally{queueMicrotask(()=>refresh(true));}
  }
  function click(e){
    if(!enabled||e.shiftKey||e.altKey||e.metaKey||e.ctrlKey||failed||(e.button!=null&&e.button!==0))return;
    if(e.type==='keydown'&&(!['Enter',' ','ArrowDown'].includes(e.key)||e.repeat||e.isComposing))return;
    try{
      const node=e.target.closest?.(selector);
      if(!node)return;
      last=e.type||'click';
      if(innerWidth<340||innerHeight<350){last+=' 窗口太小';return;}
      const v=read(node);
      if(!v){last+=' '+reason;return;}
      if(e.type==='pointerdown'||e.type==='mousedown'){
        e.preventDefault();e.stopImmediatePropagation();return;
      }
      if(anchor===node&&ui?.root.querySelector('.gms-popover').dataset.open==='true'){
        ui.close();e.preventDefault();e.stopImmediatePropagation();return;
      }
      if(anchor!==node)clear();

      anchor=node;
      if(!ui){
        host=document.createElement('div');host.id='gms-desktop';
        host.style.cssText='all:initial;pointer-events:none;position:fixed;z-index:2147483000;width:0;height:0;';
        document.body.append(host);
        const shadow=host.attachShadow({mode:'open'}), style=document.createElement('style');
        style.textContent='button{font:inherit;cursor:pointer}'+styles+'\n *{box-sizing:border-box} .gms-pill{display:none} .gms-root{position:absolute;right:0;bottom:0} .gms-speed-btn:disabled{opacity:.4;cursor:default}';
        shadow.append(style);
        ui=createGalaxySelector(shadow,{...v.data,onSelectModel:send,onSelectServiceTier:s=>send(null,null,s)});
      }
      if(!ui.root.querySelector('.gms-canvas').getContext('webgl2')){error='WebGL 2 不可用';clear();return;}
      sig=JSON.stringify(v.data);position();ui.update(v.data);ui.open();last+=' 已打开天体面板';error='';
      clearInterval(timer);timer=setInterval(refresh,180);
      e.preventDefault();e.stopImmediatePropagation();
    }catch(err){fail(err);}
  }
  const stop=watchCodexMode(on=>{enabled=on;if(!on)clear();});
  const types=['pointerdown','mousedown','click','keydown'];
  for(const type of types)window.addEventListener(type,click,true);
  window[key]={status,dispose(){stop();clear();for(const type of types)window.removeEventListener(type,click,true);delete window[key];}};
  return 'installed';
}
