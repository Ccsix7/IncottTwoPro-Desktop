'use strict';
(()=>{
const modal=document.createElement('dialog');modal.id='macroDialog';
modal.setAttribute('aria-labelledby','studioTitle');
const arrowIcon='<svg aria-hidden="true" viewBox="0 0 24 24"><path stroke-width="2.4" d="M12 3v17m-7-7 7 7 7-7"/></svg>';
modal.innerHTML=`
<div class="studioTop">
 <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M2 16h6l4-11 7 22 5-11h6" stroke-width="3"/></svg>
 <h2 id="studioTitle">宏编辑器</h2>
 <select id="slot" aria-label="宏编号"></select>
 <select id="editTarget" aria-label="分配按键"><option value="-1">选择触发按键</option><option value="0">后侧键</option><option value="1">前侧键</option><option value="2">滚轮中键</option></select>
 <button id="dismiss" title="取消编辑" aria-label="取消编辑"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
</div>
<div class="studioBody">
 <div class="track">
  <div class="trackTools"><button id="record">开始录制</button>
   <button id="undo"><svg viewBox="0 0 24 24"><path d="M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12"/></svg>撤销一组</button>
   <button id="deleteStep" disabled title="只删除选中的一个动作 (Delete)" aria-keyshortcuts="Delete"><svg viewBox="0 0 24 24"><path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/></svg>删除</button>
   <button id="clearSteps">清空</button>
  </div>
  <div id="capture" tabindex="0" hidden></div>
  <div class="trackHead"><span>动作序列</span><span id="total"></span></div>
  <div id="timeline" aria-label="动作序列，右键可插入鼠标动作"></div>
  <div class="arrowLegend"><span class="press">${arrowIcon}</span>按下<span class="release">${arrowIcon}</span>松开</div>
  <div id="insertBar" hidden><strong id="groupName"></strong>
   <select id="insertPlace" aria-label="插入位置"><option value="after">组后插入</option><option value="before">组前插入</option><option value="inside">按住期间插入</option></select>
   <button id="insertLeft">左键</button><button id="insertRight">右键</button><button id="unselect">取消选择</button>
  </div>
  <div id="editMsg" role="status"></div>
 </div>
 <div class="studioPrefs">
  <label for="macroName">宏名称</label>
  <div class="nameBox"><input type="color" id="macroColor" aria-label="宏颜色" title="宏颜色"><input id="macroName" maxlength="22" placeholder="输入宏名称"></div>
  <div class="playTitle">播放方式<label>次数<input id="repeats" type="number" min="1" max="253" aria-label="执行次数"></label></div>
  <div id="typeIcons"></div><div id="typeHint"></div>
  <label class="delayToggle"><input id="standard" type="checkbox">使用标准延迟</label>
  <label class="delayLine">动作间隔<input type="number" min="0" max="65535" id="delayValue" aria-label="标准延迟毫秒">毫秒</label>
  <div id="delayHint"></div>
 </div>
</div>
<div class="studioFoot"><button id="resetEdit" title="还原到本次编辑前的状态">重置</button><span id="finishHint"></span><button id="saveEdit" class="primary">完成编辑</button></div>
`;
document.body.append(modal);
const q=s=>document.querySelector(s),sel=q('#slot'),cap=q('#capture'),timeline=q('#timeline'),msg=q('#macroMsg'),rec=q('#record');
const keys={1:'鼠标左键',2:'鼠标右键',4:'鼠标中键',8:'退格键',9:'制表键',13:'回车键',16:'上档键 Shift',17:'控制键 Ctrl',18:'交替键 Alt',20:'大写锁定',32:'空格键',33:'上一页',34:'下一页',35:'行尾键',36:'行首键',37:'方向左',38:'方向上',39:'方向右',40:'方向下',45:'插入键',46:'删除键',106:'小键盘乘',107:'小键盘加',109:'小键盘减',110:'小数点',111:'小键盘除',186:'分号',187:'等号',188:'逗号',189:'减号',190:'句号',191:'斜杠',192:'反引号',219:'左方括号',220:'反斜杠',221:'右方括号',222:'单引号'};
for(let k=48;k<91;k++)if(k<=57||k>=65)keys[k]='键盘 '+String.fromCharCode(k);
for(let k=96;k<=105;k++)keys[k]='小键盘 '+(k-96);
for(let k=112;k<=123;k++)keys[k]='功能键 F'+(k-111);

let sets=Array.from({length:8},()=>[]), profiles=Array.from({length:4},()=>Array.from({length:3},()=>({id:0,loop:true})));
let recording=false,last=null,held=new Set(),dirty=false,profile=null;
const picker=q('#profileSelect'), bank=()=>Number(picker.value), seq=()=>sets[sel.selectedIndex];
const label=i=>'宏 #'+(i+1);
sets.forEach((_,i)=>sel.add(new Option(label(i),i)));
function changed(){dirty=true}

const modeOf=b=>b.mode??(b.loop?1:0);
const defaults=()=>({name:'',color:'#31c9fc',standard:false,delay:25,mode:0,count:3});
let meta=Array.from({length:8},defaults),context=null,baseline=null;
const pref=()=>meta[sel.selectedIndex],names=['执行一遍','按住循环，松开停止','旧模式，请重新选择','执行指定次数'];
const modePaths=['M5 6.5Q5 4 7 5.2l9 5.5q2 1.3 0 2.6l-9 5.5Q5 20 5 17.5ZM20 5v14','M3 11a6 6 0 0 1 6-6h10m-3-3 3 3-3 3M21 13a6 6 0 0 1-6 6H5m3 3-3-3 3-3',null,'M9 3 6 21M18 3l-3 18M3 9h18M2 15h18'];
function targetMode(){return context?.id===sel.selectedIndex+1?context:pref()}
function showType(){
 const b=targetMode(),m=modeOf(b);
 q('#typeIcons').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.mode)===m)));
 q('#repeats').hidden=m!==3;q('#repeats').value=b.count||3;
 q('#typeHint').textContent=names[m]+(b===pref()?' · 新绑定默认值':' · 当前按键');
}
modePaths.forEach((path,i)=>{
 if(i===2)return;const btn=document.createElement('button');btn.dataset.mode=i;btn.title=names[i];btn.setAttribute('aria-label',names[i]);
 btn.innerHTML='<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+['执行一遍','按住循环','','指定次数'][i];
 btn.onclick=()=>{const b=targetMode();b.mode=i;b.loop=i===1;b.count=b.count||3;changed();showType()};
 q('#typeIcons').append(btn);
});
q('#repeats').onchange=e=>{targetMode().count=Math.min(253,Math.max(1,Math.round(+e.target.value||1)));changed();showType()};
function showHead(){
 const m=pref();
 q('#macroName').value=m.name||label(sel.selectedIndex);
 q('#macroColor').value=m.color;modal.style.setProperty('--macroInk',m.color);
 q('#standard').checked=m.standard;q('#delayValue').value=m.delay;
 q('#delayHint').textContent=m.standard?'所有动作使用相同间隔':'当前正使用录制的输入延迟';
 showType();
}
q('#macroName').oninput=e=>{pref().name=e.target.value.trim();changed()};
q('#macroColor').oninput=e=>{pref().color=e.target.value;modal.style.setProperty('--macroInk',e.target.value);changed()};
q('#standard').onchange=e=>{pref().standard=e.target.checked;changed();showHead();render()};
q('#delayValue').onchange=e=>{pref().delay=Math.max(0,Math.min(65535,Math.round(+e.target.value||0)));changed();showHead();render()};
const buttonNames=['后侧键','前侧键','滚轮中键'];
const target=q('#editTarget');
const newBank=()=>({macros:structuredClone(sets),meta:structuredClone(meta)});
let banks=Array.from({length:4},newBank),active=0,boardData=null,ready=false,editing=null;
function useBank(n){
 active=n;picker.value=n;sets=banks[n].macros;meta=banks[n].meta;
}
useBank(0);
function mapped(i){
 const slot=[3,4,2][i],off=96+slot*4;
 return boardData?.[off]===6&&boardData[off+1]===slot;
}
function enabled(){return ready&&profile===active&&bank()===active&&!!boardData}
function library(){return structuredClone({profiles,macros:sets,meta,banks})}
function clearResult(){q('#boardResult').hidden=true;msg.textContent=''}
function editorTarget(i){
 const id=sel.selectedIndex+1;
 target.options[0].textContent=enabled()?'选择触发按键':'离线编辑';target.options[0].disabled=enabled();target.value=String(i);
 const b=profiles[active][i];
 context=b?structuredClone(b.id===id?b:{id,mode:pref().mode,count:pref().count,loop:pref().mode===1}):null;
 baseline.binding=structuredClone(context);
 const linked=profiles[active].flatMap((b,j)=>(b.id===id&&mapped(j))||j===i?[buttonNames[j]]:[]);
 q('#finishHint').textContent=i<0?(enabled()?'请选择触发按键，完成后自动写入板载':'离线编辑只保留草稿，连接后请分配按键'):('完成后自动写入配置 #'+(active+1)+' · '+linked.join('、'));
 showHead();
}
function openSlot(i){
 baseline=structuredClone({steps:seq(),pref:pref()});dirty=false;
 editorTarget(i);render();
}
function beginEdit(i=-1,idx=sel.selectedIndex,inline=false){
 if(!ready||busy||pending||syncNeeded){rows();return}
 clearResult();
 editing={profile:active,inline,fixed:i>=0,idx};
 sel.selectedIndex=idx;sel.disabled=i>=0;target.disabled=i>=0||!enabled();
 openSlot(i>=0?i:profiles[active].findIndex(b=>b.id===idx+1&&enabled()));
 modal.showModal();
}
function undoDraft(){
 if(!editing)return;
 sets[editing.idx]=baseline.steps;meta[editing.idx]=baseline.pref;dirty=false;
}
function cancelEdit(){
 stop();undoDraft();editing=null;modal.close();rows();
}
target.onchange=()=>editorTarget(+target.value);
q('#resetEdit').onclick=()=>{
 stop();sets[editing.idx]=structuredClone(baseline.steps);meta[editing.idx]=structuredClone(baseline.pref);
 context=structuredClone(baseline.binding);dirty=false;showHead();render();
};
q('#saveEdit').onclick=async()=>{
 stop();const i=+target.value,id=sel.selectedIndex+1;
 if(!editing||editing.profile!==active)return;
 if(incomplete()){q('#editMsg').textContent=incomplete();return}
 if(i<0&&enabled()){q('#editMsg').textContent='请在上方选择触发按键。';target.focus();return}
 if(i>=0&&!enabled()){q('#editMsg').textContent='当前配置已变化，未写入。请重连后再编辑。';return}
 if(i>=0&&!seq().length){q('#editMsg').textContent='请录制动作。要取消绑定，请使用「恢复原键」。';return}
 if(busy||pending||syncNeeded){q('#editMsg').textContent='设备正在同步，请稍后再完成。';return}
 const inline=editing.inline;
 if(i<0){
  try{await desktop.call('save',library())}catch(e){q('#editMsg').textContent=e.message;return}
  msg.textContent='已保留在本配置宏库，分配按键后自动写入板载。';
  dirty=false;editing=null;modal.close();rows();return;
 }
 const changedSteps=JSON.stringify(seq())!==JSON.stringify(baseline.steps)||pref().standard!==baseline.pref.standard||pref().delay!==baseline.pref.delay;
 const also=profiles[active].flatMap((b,j)=>changedSteps&&j!==i&&b.id===id&&mapped(j)?[j]:[]);
 const next=structuredClone(context);
 const original=baseline;
 editing=null;modal.close();
 await sendBoard(i,next,inline,also,original);
};
function defaultMode(id,b){if(!id)return;const m=meta[id-1];Object.assign(b,{mode:m.mode,loop:m.mode===1,count:m.count})}
const addBtn=document.createElement('button');addBtn.id='plusAction';addBtn.title='添加动作';addBtn.setAttribute('aria-label','添加动作');addBtn.textContent='＋';
addBtn.onclick=()=>{
 const r=addBtn.getBoundingClientRect();timeline.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left,clientY:r.bottom+5}));
};

function playback(menu,b,update){
 const box=document.createElement('div');box.className='playOptions';
 const count=document.createElement('input');count.type='number';count.min=1;count.max=253;count.step=1;count.value=b.count||3;
 count.setAttribute('aria-label','执行次数');
 const countRow=document.createElement('label');countRow.append('执行',count,'次');
 const note=document.createElement('small');note.textContent='请选择板载播放方式';
 ['按一次，执行一遍','按住循环，松开停止',null,'按一次，执行指定次数'].forEach((t,i)=>{if(t)menu.add(new Option(t,i))});
 menu.value=modeOf(b);
 function draw(){countRow.hidden=menu.value!=='3';note.hidden=menu.value!==''}
 function number(){return Math.max(1,Math.min(253,Math.round(+count.value||1)))}
 function assign(){b.mode=Number(menu.value);b.loop=b.mode===1;b.count=number()}
 menu.onchange=()=>{draw();update(assign)};
 count.onchange=()=>{count.value=number();update(assign)};count.onkeydown=e=>{if(e.key==='Enter')count.blur()};
 box.append(menu,countRow,note);draw();return {box,assign,number};
}
async function sendBoard(i,next,inline=false,also=[],original=null){
 const p=active,remove=!next,indices=[i,...also];
 const result=q('#boardResult'),title=indices.map(j=>buttonNames[j]).join('、');
 const say=(s,error=false)=>{
  result.hidden=false;result.textContent='配置 #'+(p+1)+' · '+title+' · '+s;
  result.classList.toggle('problem',error);
  if(inline)status(result.textContent,error);
 };
 if(!enabled()||busy||pending||recording||syncNeeded){rows();return say('设备未就绪，未写入，请核对当前配置。',true)}
 if(remove&&!confirm('恢复'+title+'的默认功能？宏编辑记录将保留。')){rows();return}
 const data=library();data.profiles[p][i]=next||{id:0,loop:true,mode:1,count:3};
 busy=true;document.body.inert=true;controls('正在写入板载宏…');
 msg.textContent='';say('正在自动写入，请勿切换配置或拔出接收器');
 let done=0,reply='',error='';
 const version=generation,updated=snapshot?.slice();let refresh=!updated;
 try{
  for(const j of indices){
   if(profile!==p||active!==p)throw Error('配置已变化，已停止写入');
   const ack=await desktop.call('board',{profile:p,button:j,remove,library:data});
   reply=ack.message||ack;
   if(updated&&ack.mapping?.length===4)updated.set(ack.mapping,96+4*[3,4,2][j]);
   else refresh=true;
   done++;profiles[p][j]=data.profiles[p][j];
  }
 }catch(e){error=(done?'部分按键已写入。':'')+e.message}
 finally{
  if(!done&&original){
   banks[p].macros[next.id-1]=original.steps;banks[p].meta[next.id-1]=original.pref;
   error+=' 本次编辑未保存。';
  }
  if(done){
   try{await desktop.call('save',library());dirty=false}
   catch(e){error+=' 板载已修改，编辑记录保存失败：'+e.message}
  }
  try{
   if(channel&&generation===version){
    if(error||refresh||syncNeeded||currentProfile!==p||!activeIdentity)await readDevice();
    else display(updated,p,activeIdentity);
   }
  }catch(e){error+=' 读取失败：'+e.message}
  finally{
   busy=false;document.body.inert=false;controls();rows();
   if(profile===p||error)say(error||(done>1?'关联按键均已收到应答，未读回核对':reply),!!error);
  }
 }
}
function assignMacro(i,id,inline=false){
 if(!enabled()||busy||pending){rows();return}
 if(!id){
  if(mapped(i))return sendBoard(i,null,inline);
  rows();return;
 }
 if(!sets[id-1].length||meta[id-1].mode===2)return beginEdit(i,id-1,inline);
 const next={id};defaultMode(id,next);return sendBoard(i,next,inline);
}
function editButton(i,inline=false){
 const id=profiles[active][i].id;
 const idx=id?id-1:sets.findIndex((s,j)=>!s.length&&!profiles[active].some(b=>b.id===j+1));
 if(idx<0){status('宏库已满，请从列表中选择已有宏。',true);return}
 beginEdit(i,idx,inline);
}
function bindingControls(i,inline=false){
 const binding=profiles[active][i],draft=structuredClone(binding);
 const mode=document.createElement('select');mode.setAttribute('aria-label',buttonNames[i]+' 播放方式');
 const opts=playback(mode,draft,assign=>{assign();sendBoard(i,draft,inline)});
 const edit=document.createElement('button');edit.textContent=binding.id?'编辑':'新建';
 edit.onclick=()=>editButton(i,inline);
 mode.disabled=!binding.id||!mapped(i);
 if(!binding.id||!mapped(i)){opts.box.querySelector('label').hidden=true;opts.box.querySelector('small').hidden=true}
 return {edit,box:opts.box};
}
function macroLabel(s,j){return label(j)+(meta[j].name?' '+meta[j].name:'')+' · '+(s.length?s.length+' 个动作':'空')}
function rows(){
 const box=q('#bindingRows');box.replaceChildren();box.inert=!enabled();
 q('#banks').textContent='配置 #'+(active+1)+(enabled()?' · 当前使用':' · 未连接，暂不可写入');
 profiles[active].forEach((binding,i)=>{
  const line=document.createElement('div');line.className='bindLine';
  const name=document.createElement('strong');name.textContent=buttonNames[i];
  const pick=document.createElement('select');pick.setAttribute('aria-label',name.textContent+' 分配宏');
  pick.add(new Option('保留原功能',0));
  sets.forEach((s,j)=>pick.add(new Option(macroLabel(s,j),j+1)));
  const has=mapped(i),actual=boardData?.[98+4*[3,4,2][i]];
  if(has&&!binding.id)pick.add(new Option('板载宏 · 无编辑记录',-1,true,true));
  else pick.value=has?binding.id:0;
  pick.onchange=()=>{if(+pick.value>=0)assignMacro(i,+pick.value)};
  const {edit,box:options}=bindingControls(i);
  if(binding.id&&!has)edit.textContent='编辑并绑定';
  const state=document.createElement('span');state.className='boardTag';
  state.textContent=has?'板载 · '+(actual===254?'按住循环':actual===255?'旧版模式':actual+' 次'):!enabled()?'未连接':binding.id?'仅有编辑记录':'原按键';
  name.append(state);
  const board=document.createElement('div');board.className='boardActions';
  if(has){const clear=document.createElement('button');clear.textContent='恢复原键';clear.onclick=()=>sendBoard(i,null);board.append(clear)}
  line.append(name,pick,options,edit,board);box.append(line);
 });
}
window.macroProfile=(p,raw)=>{
 if(p!==profile){
  if(editing){cancelEdit();status('设备配置已变化，已取消本次编辑。',true)}
  clearResult();
 }
 profile=p;boardData=raw||null;
 if(p!==null)useBank(p);
 rows();
};
window.macroDisconnect=()=>{msg.textContent='设备已断开，重新连接后可写入宏'};
let pairs=[],pendingKeys=new Map(),selected=null;
const inserts=new WeakMap(),bar=q('#insertBar'),place=q('#insertPlace');
let selectedIndex=-1;
function incomplete(){
 const pair=pairs.find(p=>p.last===null);
 if(!pair)return '';
 const s=seq()[pair.first];
 return '第 '+(pair.first+1)+' 步的'+keys[s.k]+'缺少'+(s.down?'松开':'按下')+'，请补齐或删除该动作。';
}
function choose(pair,index=pair?.first??-1){
 selected=pair;selectedIndex=index;
 q('#deleteStep').disabled=recording||index<0;
 for(const el of timeline.querySelectorAll('.actionStep')){
  const active=Number(el.dataset.index)===index;
  el.classList.toggle('chosen',active);el.setAttribute('aria-pressed',String(active));
 }
 bar.hidden=recording||!pair;place.hidden=q('#unselect').hidden=!pair;
 if(!pair)q('#groupName').textContent='追加动作';
 if(pair)q('#groupName').textContent=keys[seq()[index].k]+(seq()[index].down?'按下':'松开');
 q('#editMsg').textContent=recording?'':incomplete();
}
function mark(row,s,i){
 let pair;
 if(s.down){
  pair={num:pairs.length+1,first:i,last:null};
  pairs.push(pair);pendingKeys.set(s.k,pair);
 }else{
  pair=pendingKeys.get(s.k);pendingKeys.delete(s.k);
  if(pair)pair.last=i;
  else{pair={num:pairs.length+1,first:i,last:null};pairs.push(pair)}
 }
 row.dataset.index=i;row.dataset.group=pair.num;
 const badge=document.createElement('span');badge.className='pairBadge';badge.textContent='第 '+pair.num+' 组';
 row.prepend(badge);row.title=badge.textContent+' · '+row.title;row.setAttribute('aria-label',row.title);
 row.tabIndex=recording?-1:0;row.setAttribute('role','button');row.setAttribute('aria-pressed','false');
 row.onclick=()=>{if(!recording)choose(selectedIndex===i?null:pair,selectedIndex===i?-1:i)};
 row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}};
}
function insertClick(k,down=null){
 hideMenu();
 if(recording)return;
 const steps=seq(),error=text=>{q('#editMsg').textContent=text};
 let at=!selected?steps.length:place.value==='before'?selected.first:place.value==='inside'?selected.first+1:(selected.last??selected.first)+1;
 if(selected&&selected.last===null&&steps[selected.first].k===k&&down!==null&&steps[selected.first].down!==down)
  at=selected.first+(down?0:1);
 const prev=steps.slice(0,at).reverse().find(s=>s.k===k),following=steps.slice(at).find(s=>s.k===k);
 if(down===false&&!prev?.down)return error('请先在这个位置之前添加'+keys[k]+'按下。');
 if(down!==false&&prev?.down&&!following?.down)return error(keys[k]+'在这里已经按下，请先添加松开。');
 if(down===true&&following?.down)return error('下一步已有同键按下，请在松开后添加。');
 if(down===false&&following&&!following.down)return error('这组动作已有松开。');
 const additions=down===null?[{k,down:true,ms:at?100:0},{k,down:false,ms:50}]:[{k,down,ms:at?(down?100:50):0}];
 let remaining=0;
 const heldKeys=new Set();
 for(const s of [...steps.slice(0,at),...additions,...steps.slice(at)]){
  if(s.down===heldKeys.has(s.k))remaining++;
  if(s.down)heldKeys.add(s.k);else heldKeys.delete(s.k);
 }
 remaining+=heldKeys.size;
 if(steps.length+additions.length+remaining>68)return error('板载宏最多 68 个动作，需预留松开的位置。');
 const next=steps[at],old=next?.ms;
 if(at===0&&next)next.ms=100;
 steps.splice(at,0,...additions);
 if(!inserts.has(steps))inserts.set(steps,[]);
 inserts.get(steps).push({first:additions[0],length:additions.length,next,old,head:at===0});
 changed();render();
 const pair=pairs.find(p=>p.first===at||p.last===at);
 choose(pair,at);place.value='after';
 timeline.querySelectorAll('.actionStep')[at]?.scrollIntoView({block:'nearest'});
}
q('#insertLeft').prepend(glyph(1));q('#insertRight').prepend(glyph(2));
q('#insertLeft').onclick=()=>insertClick(1);
q('#insertRight').onclick=()=>insertClick(2);
q('#unselect').onclick=()=>choose(null);
function deleteStep(){
 if(recording||selectedIndex<0||!seq()[selectedIndex])return;
 hideMenu();
 const steps=seq(),index=selectedIndex;
 const [removed]=steps.splice(index,1);
 const firstMs=steps[0]?.ms;
 if(index===0&&steps.length)steps[0].ms=0;
 if(!inserts.has(steps))inserts.set(steps,[]);
 inserts.get(steps).push({removed,index,firstMs});
 changed();render();timeline.focus({preventScroll:true});
}
q('#deleteStep').onclick=deleteStep;
modal.addEventListener('keydown',e=>{
 if(e.key!=='Delete'||e.repeat||recording||selectedIndex<0||e.target.closest('input,select,textarea,[contenteditable]'))return;
 e.preventDefault();deleteStep();
});
function undoPair(){
 const steps=seq(),history=inserts.get(steps);
 const item=history?.pop(),at=item?steps.indexOf(item.first):-1;
 if(item?.removed){
  if(!item.index&&steps.length)steps[0].ms=item.firstMs;
  steps.splice(item.index,0,item.removed);
 }else if(at>=0){
  steps.splice(at,item.length);
  if(item.head&&item.next)item.next.ms=item.old;
 }else{
  const p=pairs.find(x=>(x.last??x.first)===steps.length-1);
  if(!p)return;
  if(p.last!==null)steps.splice(p.last,1);steps.splice(p.first,1);
  if(!p.first&&steps.length)steps[0].ms=0;
 }
 changed();render();
}

function summary(){q('#total').textContent=pairs.length+' 组 · '+seq().length+' 个动作 · '+seq().reduce((n,x,i)=>n+(i&&pref().standard?pref().delay:x.ms),0)+' 毫秒'}
function glyph(k){
 const icon=document.createElement('span');icon.className='deviceIcon';icon.setAttribute('aria-hidden','true');
 if([1,2,4].includes(k)){
 const half='M3 27.5V23C3 10 11 2 22.8 2v8a5 5 0 0 0-4 5v7a5 5 0 0 0 4 5v2Z';
 const part=button=>button===k?'#50ceff':'#e3eaf2';
 icon.innerHTML=`<svg viewBox="0 0 48 68">
  <path fill="#e3eaf2" d="M3 30Q24 33 45 30v13C45 59 37 66 24 66S3 59 3 43Z"/>
  <path fill="${part(1)}" d="${half}"/>
  <path transform="translate(48 0) scale(-1 1)" fill="${part(2)}" d="${half}"/>
  <rect x="21.2" y="12" width="5.6" height="13" rx="2.8" fill="${k===4?'#50ceff':'#8396a9'}"/>
 </svg>`;
 }else{
 const text=({8:'⌫',9:'Tab',13:'↵',16:'Shift',17:'Ctrl',18:'Alt',20:'Caps',32:'空格',33:'PgUp',34:'PgDn',35:'End',36:'Home',37:'←',38:'↑',39:'→',40:'↓',45:'Ins',46:'Del'})[k]||keys[k].replace(/^(键盘 |功能键 |小键盘)/,'');
 const key=document.createElement('span');key.className='keyCap';key.textContent=text;
 if(text.length>1)key.classList.add('wideKey');icon.append(key);
 }
 return icon;
}
function append(s,i){
 const unit=document.createElement('div');unit.className='unit';timeline.append(unit);
 if(i){
 const gap=document.createElement('label');gap.className='duration';
 const input=document.createElement('input'),unitText=document.createElement('span');
 input.type='number';input.min=0;input.max=65535;input.disabled=recording||pref().standard;input.setAttribute('aria-label','第 '+(i+1)+' 步之前的间隔');
 function format(){const ms=pref().standard?pref().delay:s.ms;input.value=ms>=1000?ms/1000:ms;unitText.textContent=ms>=1000?'秒':'毫秒';input.style.width=Math.max(40,String(input.value).length*10+6)+'px'}
 format();
 input.onfocus=()=>{input.value=s.ms;unitText.textContent='毫秒';input.style.width=Math.max(40,String(s.ms).length*10+6)+'px';input.select()};
 input.oninput=()=>{s.ms=Math.min(65535,Math.max(0,Math.round(+input.value||0)));changed();summary()};
 input.onblur=format;input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
 gap.title=pref().standard?'当前使用标准延迟':'与上一步的间隔，点击编辑毫秒数';gap.append(input,unitText);unit.append(gap);
 }
 const row=document.createElement('div');row.className='actionStep '+(s.down?'isDown':'isUp');
 const tag=document.createElement('b');tag.className=s.down?'press':'release';
 tag.innerHTML=arrowIcon;
 row.title=keys[s.k]+' · '+(s.down?'按下':'松开');
 row.append(glyph(s.k),tag);mark(row,s,i);unit.append(row);
}
function render(){
 timeline.replaceChildren();pairs=[];pendingKeys.clear();choose(null);place.value="after";seq().forEach(append);
 if(!seq().length){
  const empty=document.createElement('div');empty.className='trackEmpty';
  empty.innerHTML='<svg viewBox="0 0 90 48"><path d="M1 24h15m6-9v18m8-25v32m8-21v10m8-16v22m8-31v40m8-31v22m8-15v8m6-4h13" stroke-width="3"/></svg><b>'+(recording?'等待输入':'还没有动作')+'</b><span>'+(recording?'在上方录制区按键或点击鼠标':'开始录制，或右键添加鼠标动作')+'</span>';
  timeline.append(empty);
 }
 if(!recording)timeline.append(addBtn);
 if(!recording)choose(null);
 const lastEdit=inserts.get(seq())?.at(-1);
 q('#undo').lastChild.textContent=lastEdit?.removed?'撤销删除':lastEdit?.length===1?'撤销一步':'撤销一组';
 summary();q('#clearSteps').disabled=!seq().length||recording;q('#undo').disabled=recording||(!seq().length&&!lastEdit?.removed);
}
const clickMenu=document.createElement('div');
clickMenu.id='clickMenu';clickMenu.hidden=true;clickMenu.setAttribute('role','group');clickMenu.setAttribute('aria-label','追加鼠标动作');
modal.append(clickMenu);
function hideMenu(){clickMenu.hidden=true}
for(const k of [1,2]){
 const b=document.createElement('button');b.type='button';b.textContent=keys[k].slice(2)+'单击';b.prepend(glyph(k));
 b.onclick=()=>insertClick(k);
 clickMenu.append(b);
}
for(const k of [1,2]){
 for(const down of [true,false]){
  const b=document.createElement('button');b.type='button';b.className='singleAction';
  const arrow=document.createElement('span');arrow.className=down?'press':'release';arrow.innerHTML=arrowIcon;
  b.append(glyph(k),keys[k].slice(2)+(down?'按下':'松开'),arrow);
  b.onclick=()=>insertClick(k,down);clickMenu.append(b);
 }
}
const startRec=document.createElement('button');startRec.textContent='录制按键';startRec.onclick=()=>{hideMenu();rec.click()};clickMenu.append(startRec);
const removeOne=document.createElement('button');removeOne.id='removeOne';removeOne.textContent='删除此动作';removeOne.onclick=deleteStep;
timeline.tabIndex=0;
timeline.oncontextmenu=e=>{
 e.preventDefault();if(recording)return;
 const hit=e.target.closest('.actionStep');
 choose(hit?pairs[Number(hit.dataset.group)-1]:null,hit?+hit.dataset.index:-1);
 if(hit)clickMenu.append(removeOne);else removeOne.remove();
 clickMenu.hidden=false;
 const box=modal.getBoundingClientRect(),anchor=timeline.getBoundingClientRect();
 const x=e.clientX||anchor.left+20,y=e.clientY||anchor.top+20;
 clickMenu.style.left=Math.max(box.left+8,Math.min(x,box.right-clickMenu.offsetWidth-22))+'px';
 clickMenu.style.top=Math.max(box.top+8,Math.min(y,box.bottom-clickMenu.offsetHeight-8))+'px';
 clickMenu.firstElementChild.focus({preventScroll:true});
};
document.addEventListener('pointerdown',e=>{if(!clickMenu.contains(e.target))hideMenu()},true);
document.addEventListener('focusin',e=>{if(!clickMenu.contains(e.target))hideMenu()});
modal.addEventListener('cancel',e=>{if(!clickMenu.hidden){e.preventDefault();hideMenu();timeline.focus({preventScroll:true})}});
modal.addEventListener('close',hideMenu);
modal.addEventListener('scroll',hideMenu,true);
window.addEventListener('blur',hideMenu);
window.addEventListener('resize',hideMenu);

function push(k,down,time){
 if(!recording||!keys[k]||down===held.has(k))return;
 if(down&&pendingKeys.has(k)){q('#editMsg').textContent=keys[k]+'已按下，请先松开。';return}
 if(down&&seq().length+pendingKeys.size>=67){stop();q('#editMsg').textContent='已到录制上限';return}
 if(down)held.add(k);else held.delete(k);
 const s={k,down,ms:last===null?0:Math.min(65535,Math.max(0,Math.round(time-last)))};
 last=time;if(!seq().length)timeline.replaceChildren();seq().push(s);changed();append(s,seq().length-1);summary();timeline.scrollTop=timeline.scrollHeight;
}
function mode(on){
 if(on)inserts.delete(seq());recording=on;cap.hidden=!on;rec.classList.toggle("recOn",on);rec.textContent=on?'停止录制':'开始录制';cap.textContent=on?'正在录制 · 在此区域操作，按 Esc 停止':'开始录制后，在这里点击鼠标或按键盘';
 cap.classList.toggle('active',on);sel.disabled=on||!!editing?.fixed;target.disabled=on||!!editing?.fixed||!enabled();
 render();timeline.scrollTop=timeline.scrollHeight;
}
function stop(){if(!recording)return;const time=performance.now();for(const k of [...held].reverse())push(k,false,time);mode(false)}
rec.onclick=async()=>{if(recording){stop();return}
 try{if(!modal.open)return;last=seq().length?performance.now():null;mode(true);cap.focus();q('#editMsg').textContent=''}catch(e){msg.textContent=e.message}};
cap.oncontextmenu=e=>e.preventDefault();
const mouse=e=>[1,4,2][e.button];
cap.onmousedown=e=>{if(recording){e.preventDefault();cap.focus();push(mouse(e),true,e.timeStamp)}};
window.addEventListener('mouseup',e=>{if(recording)push(mouse(e),false,e.timeStamp)},true);
cap.onkeydown=e=>{if(!recording)return;e.preventDefault();if(e.key==='Escape'){stop();return}if(!e.repeat&&!e.metaKey)push(e.keyCode,true,e.timeStamp)};
window.addEventListener('keyup',e=>{if(recording&&held.has(e.keyCode)){e.preventDefault();push(e.keyCode,false,e.timeStamp)}},true);
cap.onblur=e=>{if(e.relatedTarget!==rec)stop()};rec.onblur=e=>{if(recording&&e.relatedTarget!==cap)stop()};
window.addEventListener('blur',stop);
modal.oncancel=e=>{if(e.defaultPrevented)return;e.preventDefault();if(recording)stop();else cancelEdit()};
modal.onclose=()=>{if(!modal.open&&editing){stop();undoDraft();editing=null}rows()};q('#dismiss').onclick=cancelEdit;
sel.onchange=()=>{
 const idx=sel.selectedIndex;
 if(dirty&&!confirm('切换宏编号会放弃本次未完成的编辑，继续吗？')){sel.selectedIndex=editing.idx;return}
 undoDraft();editing.idx=idx;openSlot(profiles[active].findIndex(b=>b.id===idx+1&&enabled()));
};
q('#clearSteps').onclick=()=>{if(confirm('清空该编号的动作？完成编辑前可重置。')){inserts.delete(seq());seq().length=0;changed();render()}};
q('#undo').onclick=undoPair;

window.attachKeyMacro=(row,field,index,number)=>{
 const i=[-1,-1,2,0,1,-1][index];
 if(i<0||!enabled()||active!==number)return;
 const input=row.querySelector('select'),button=row.querySelector('button');
 const wrap=document.createElement('div');wrap.className='directMacro';row.classList.add('withMacro');row.append(wrap);
 const info=document.createElement('small');wrap.append(info);
 const has=mapped(i),id=profiles[active][i].id;
 if(field.value!==index&&!has){info.textContent='绑定板载宏前，请先恢复该键默认功能。';return}
 const group=document.createElement('optgroup');group.label='板载宏 · 配置 #'+(number+1);
 sets.forEach((s,j)=>group.append(new Option(macroLabel(s,j),'m'+(j+1))));
 input.append(group);
 if(has){
  button.hidden=true;
  for(const o of input.options)if(!o.value.startsWith('m')&&+o.value!==index)o.disabled=true;
  if(id)input.value='m'+id;
  else input.selectedOptions[0].textContent='板载宏 · 无编辑记录';
  const line=document.createElement('div');line.className='directLine';
  const parts=bindingControls(i,true);
  const restore=document.createElement('button');restore.textContent='恢复原键';restore.onclick=()=>sendBoard(i,null,true);
  line.append(parts.box,parts.edit,restore);wrap.prepend(line);
 }
 info.textContent='选择宏或完成编辑后自动写入当前板载配置。';
 input.onchange=()=>{
  const v=input.value;
  if(v.startsWith('m')||has){
   input.value=has?(id?'m'+id:field.value):field.value;
   assignMacro(i,v.startsWith('m')?+v.slice(1):0,true);
  }
 };
};
q('#openMacro').onclick=()=>beginEdit();
q('#bindings').inert=true;
desktop.call('load').then(value=>{
 if(Array.isArray(value)){
  value.forEach((s,i)=>{sets[i]=s;for(const p of profiles)if(i<3)p[i]={id:s.length?i+1:0,loop:false}});
  banks=Array.from({length:4},newBank);
 }else if(value){
  sets=value.macros;profiles=value.profiles;if(value.meta?.length===8)meta=value.meta;
  banks=value.banks||Array.from({length:4},newBank);
 }
 ready=true;useBank(profile??0);rows();q('#bindings').inert=false;
}).catch(e=>msg.textContent=e.message);
})();
