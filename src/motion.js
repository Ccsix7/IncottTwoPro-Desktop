'use strict';
(()=>{
 const el=id=>document.getElementById(id), root=document.documentElement;
 const button=el('motionSwitch'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let preference=localStorage.getItem('ui-motion');
 function sync(){
  const active=preference===null?!reduced.matches:preference==='on';
  root.dataset.motion=active?'on':'off';button.setAttribute('aria-pressed',String(active));button.disabled=false;
  button.title=active?'关闭客户端动效':'开启客户端动效（仅本软件）';
  if(!active)document.getAnimations().forEach(a=>a.cancel());
 }
 button.onclick=async()=>{
  const next=root.dataset.motion==='on'?'off':'on';
  try{await persistSetting('ui-motion',next);preference=next;sync()}catch(e){status(e.message,true)}
 };
 reduced.onchange=sync;sync();
 const animate=(node,frames,duration=215,delay=0)=>{
  if(!node||root.dataset.motion==='off'||document.hidden||el('capture').classList.contains('active'))return;
  node.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.75,.24,1)',fill:'backwards'});
 };
 const enter=(node,delay)=>animate(node,[{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],245,delay);
 function home(){
  [document.querySelector('.hero'),...document.querySelectorAll('.stats button'),document.querySelector('.stagePanel')].forEach((n,i)=>enter(n,i*38));
 }
 home();
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.group){
   if(b.dataset.group==='home')home();else enter(el('settingsPanel'));
   enter(el('pageTitle'));
  }
  if(b.closest('#keyMap'))enter(el('fields'));
  if(b.closest('.segments'))animate(b,[{opacity:.6},{opacity:1}]);
  if(b.id==='read'||b.id==='battery')animate(b.querySelector('svg'),[{rotate:'0deg'},{rotate:'360deg'}],500);
 });
 const watch=(node,cb,options={childList:true})=>new MutationObserver(cb).observe(node,options);
 function slider(s){s.style.setProperty('--position',100*(+s.value-Number(s.min))/(Number(s.max)-Number(s.min)||1)+'%')}
 function bars(){el('fields').querySelectorAll('input[type=range]').forEach(slider)}
 watch(el('fields'),bars);el('fields').addEventListener('input',bars);
 watch(el('power'),()=>{const v=parseInt(el('power').textContent);root.style.setProperty('--power',(Number.isFinite(v)?v:0)+'%')});
 for(const id of ['connection','dpi','rate','profile','status','boardResult','macroMsg','notice']){
  const n=el(id);watch(n,()=>{if(n.textContent)animate(n,[{opacity:.4},{opacity:1}],260)});
 }
 watch(el('macroDialog'),()=>{if(el('macroDialog').open)animate(el('macroDialog'),[{opacity:0,scale:'.99'},{opacity:1,scale:'1'}],185)},{attributes:true,attributeFilter:['open']});
 el('tools').addEventListener('toggle',()=>{if(el('tools').open)enter(el('log'))});
})();
