'use strict';
(()=>{
const modal=document.createElement('dialog');modal.id='macroDialog';
modal.setAttribute('aria-labelledby','studioTitle');
modal.innerHTML=`
<div class="studioTop">
 <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M2 16h6l4-11 7 22 5-11h6" stroke-width="3"/></svg>
 <h2 id="studioTitle">宏编辑器</h2>
 <select id="slot" aria-label="宏编号"></select>
 <button id="dismiss" title="关闭并保留草稿" aria-label="关闭并保留草稿"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
</div>
<div class="studioBody">
 <div class="track">
  <div class="trackTools"><button id="record">开始录制</button>
   <button id="undo"><svg viewBox="0 0 24 24"><path d="M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12"/></svg>撤销一组</button>
   <button id="clearSteps">清空</button>
  </div>
  <div id="capture" tabindex="0" hidden></div>
  <div class="trackHead"><span>动作序列</span><span id="total"></span></div>
  <div id="timeline" aria-label="动作序列，右键可插入鼠标动作"></div>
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
<div class="studioFoot"><button id="resetEdit" title="还原到本次编辑前的状态">重置</button><span>完成后，在按键旁点「保存到鼠标」</span><button id="saveEdit" class="primary">完成编辑</button></div>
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
function changed(){dirty=true;msg.textContent='尚未写入鼠标'}

const modeOf=b=>b.mode??(b.loop?1:0);
const defaults=()=>({name:'',color:'#31c9fc',standard:false,delay:25,mode:0,count:3});
let meta=Array.from({length:8},defaults),context=null,baseline=null;
const pref=()=>meta[sel.selectedIndex],names=['执行一遍','按住循环，松开停止','旧模式，请重新选择','执行指定次数'];
const modePaths=['M6 4v16l12-8zM21 4v16','M3 10V8a4 4 0 0 1 4-4h12l-3-3m3 3-3 3M21 14v2a4 4 0 0 1-4 4H5l3 3m-3-3 3-3',null,'M9 3 6 21M18 3l-3 18M3 9h18M2 15h18'];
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
function beginEdit(binding){
 context=binding;baseline=structuredClone({sets,meta,binding,dirty});
 showHead();render();modal.showModal();
}
q('#resetEdit').onclick=()=>{
 stop();const i=sel.selectedIndex;sets[i]=structuredClone(baseline.sets[i]);meta[i]=structuredClone(baseline.meta[i]);
 if(context?.id===i+1){for(const k of Object.keys(context))delete context[k];Object.assign(context,baseline.binding)}
 changed();showHead();render();
};
q('#saveEdit').onclick=async()=>{
 stop();msg.textContent='请点击对应按键旁的「保存到鼠标」。未写入的编辑在退出后丢失。';modal.close();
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
 count.oninput=()=>update(assign);count.onchange=()=>count.value=number();
 box.append(menu,countRow,note);draw();return {box,assign,number};
}
async function sendBoard(i,remove,inline=null){
 const result=q('#boardResult'),title=['后侧键','前侧键','滚轮中键'][i],p=profile;
 const say=(s,error=false)=>{result.hidden=false;result.textContent=title+' · '+s;result.classList.toggle('problem',error);if(inline)inline.textContent=result.textContent};
 if(busy||pending||recording||p===null||bank()!==p||!boardData)return say('请先连接并读取当前配置',true);
 const binding=profiles[p][i];
 if(!remove&&modeOf(binding)===2)return say('旧模式不支持板载写入，请重新选择播放方式',true);
 if(!remove&&sets[binding.id-1]?.length>68)return say('每个板载宏最多 68 个动作，请缩短后再保存',true);
 if(!remove&&!sets[binding.id-1]?.length)return say('请先录制动作',true);
 if(remove&&!confirm('恢复'+title+'的默认功能？宏编辑记录将保留。'))return;
 const library=structuredClone({profiles,macros:sets,meta});
 busy=true;document.body.inert=true;controls('正在备份并核对板载宏…');say('正在处理，请勿切换配置或拔出接收器');

 try{

  msg.textContent='';

  const reply=await desktop.call('board',{profile:p,button:i,remove,library});
  if(!remove){dirty=false;try{await desktop.call('save',library)}catch(e){msg.textContent='板载写入成功，编辑记录未更新：'+e.message}}
  say('配置 #'+(p+1)+' · '+reply);
 }catch(e){say(e.message,true)}
 finally{
  try{if(channel)await readDevice()}
  finally{busy=false;document.body.inert=false;controls();rows();if(inline)status(result.textContent)}
 }
}

function rows(){
 const box=q('#bindingRows');box.replaceChildren();
 q('#banks').textContent='配置 #'+(bank()+1)+(profile===bank()?' · 当前使用':profile===null?' · 离线编辑':' · 仅编辑，点击上方「切换配置」后生效');
 profiles[bank()].forEach((binding,i)=>{
 const line=document.createElement('div');line.className='bindLine';
 const name=document.createElement('strong');name.textContent=['后侧键 · 后退','前侧键 · 前进','滚轮按下'][i];
 const pick=document.createElement('select');pick.setAttribute('aria-label',name.textContent+' 分配宏');
 pick.add(new Option('保留原功能',0));
 sets.forEach((s,j)=>pick.add(new Option(label(j)+(meta[j].name?' '+meta[j].name:'')+' · '+(s.length?s.length+' 个动作':'空'),j+1)));
 pick.value=binding.id;
 const mode=document.createElement('select');mode.setAttribute('aria-label',name.textContent+' 播放方式');
 const opts=playback(mode,binding,assign=>{assign();changed()});
 mode.disabled=!binding.id;
 if(!binding.id){opts.box.querySelector('label').hidden=true;opts.box.querySelector('small').hidden=true}
 pick.onchange=()=>{binding.id=Number(pick.value);defaultMode(binding.id,binding);changed();rows()};

 const edit=document.createElement('button');edit.textContent=binding.id?'编辑':'新建';
 edit.onclick=()=>{let idx=binding.id-1;
 if(idx<0){idx=sets.findIndex((s,j)=>!s.length&&!profiles.some(p=>p.some(b=>b.id===j+1)));
 if(idx<0){msg.textContent='请先从列表中选择一个宏';return}
 binding.id=idx+1;defaultMode(binding.id,binding);changed();rows()}
 sel.selectedIndex=idx;beginEdit(binding)};
 const board=document.createElement('div');board.className='boardActions';
 const slot=[3,4,2][i],offset=96+4*slot,connected=profile!==null&&bank()===profile&&boardData;
 const mapped=connected&&boardData[offset]===6&&boardData[offset+1]===slot;
 if(mapped)name.textContent=['后侧键','前侧键','滚轮按下'][i];
 const stateLabel=document.createElement('span');stateLabel.className='boardTag';
 stateLabel.textContent=mapped?'板载 · '+(boardData[offset+2]===254?'按住循环':boardData[offset+2]+' 次'):connected?'':'未连接此配置';
 name.append(stateLabel);
 const write=document.createElement('button');write.className='primary boardSave';write.textContent='保存到鼠标';
 write.disabled=!connected||!binding.id;write.onclick=()=>sendBoard(i,false);
 board.append(write);
 if(mapped){const clear=document.createElement('button');clear.textContent='恢复原键';clear.onclick=()=>sendBoard(i,true);board.append(clear)}
 line.append(name,pick,opts.box,edit,board);box.append(line);
 });
}
picker.onchange=rows;
let boardData=null;
window.macroProfile=(p,raw)=>{
 boardData=raw||null;
 if(p===profile){rows();return}
 profile=p;if(p!==null)picker.value=p;rows();
};
window.macroDisconnect=()=>{msg.textContent='设备已断开，重新连接后可写入宏'};
let pairs=[],pendingKeys=new Map(),selected=null;
const inserts=new WeakMap(),bar=q('#insertBar'),place=q('#insertPlace');
function choose(pair){
 selected=pair;
 for(const el of timeline.querySelectorAll('.actionStep')){
  const active=!!pair&&Number(el.dataset.group)===pair.num;
  el.classList.toggle('chosen',active);el.setAttribute('aria-pressed',String(active));
 }
 bar.hidden=recording||!pair;place.hidden=q('#unselect').hidden=!pair;
 if(!pair)q('#groupName').textContent='追加动作';
 if(pair)q('#groupName').textContent='第 '+pair.num+' 组 · '+keys[seq()[pair.first].k];
 q('#editMsg').textContent='';
}
function mark(row,s,i){
 let pair;
 if(s.down){
  pair={num:pairs.length+1,first:i,last:null};
  pairs.push(pair);pendingKeys.set(s.k,pair);
 }else{
  pair=pendingKeys.get(s.k);pendingKeys.delete(s.k);
  if(!pair)return;
  pair.last=i;
 }
 row.dataset.group=pair.num;
 const badge=document.createElement('span');badge.className='pairBadge';badge.textContent='第 '+pair.num+' 组';
 row.prepend(badge);row.setAttribute('aria-label',badge.textContent+' '+row.title);
 row.tabIndex=recording?-1:0;row.setAttribute('role','button');row.setAttribute('aria-pressed','false');
 row.onclick=()=>{if(!recording)choose(selected===pair?null:pair)};
 row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}};
}
function insertClick(k){
 hideMenu();
 if(recording)return;
 const steps=seq();
 if(steps.length>66){q('#editMsg').textContent='当前宏已达到 68 个动作的上限';return}
 const at=!selected?steps.length:place.value==='before'?selected.first:place.value==='inside'?selected.first+1:selected.last+1;
 let heldHere=false;
 for(const step of steps.slice(0,at))if(step.k===k)heldHere=step.down;
 if(heldHere){q('#editMsg').textContent=keys[k]+'在这里已经按下，请选松开后的位置。';return}
 const down={k,down:true,ms:at?100:0},up={k,down:false,ms:50};
 const next=steps[at],old=next?.ms;
 if(at===0&&next)next.ms=100;
 steps.splice(at,0,down,up);
 if(!inserts.has(steps))inserts.set(steps,[]);
 inserts.get(steps).push({down,next,old,head:at===0});
 changed();render();
 const target=pairs.find(p=>p.first===at);
 choose(target);place.value='after';
 timeline.querySelector('.chosen')?.scrollIntoView({block:'nearest'});
}
q('#insertLeft').prepend(glyph(1));q('#insertRight').prepend(glyph(2));
q('#insertLeft').onclick=()=>insertClick(1);
q('#insertRight').onclick=()=>insertClick(2);
q('#unselect').onclick=()=>choose(null);
function undoPair(){
 const steps=seq(),history=inserts.get(steps);
 const item=history?.pop(),at=item?steps.indexOf(item.down):-1;
 if(at>=0){
  steps.splice(at,2);
  if(item.head&&item.next)item.next.ms=item.old;
 }else{
  const p=pairs.find(x=>x.last===steps.length-1);
  if(!p)return;
  steps.splice(p.last,1);steps.splice(p.first,1);
  if(!p.first&&steps.length)steps[0].ms=0;
 }
 changed();render();
}

function summary(){q('#total').textContent=pairs.length+' 组 · '+seq().length+' 个动作 · '+seq().reduce((n,x,i)=>n+(i&&pref().standard?pref().delay:x.ms),0)+' 毫秒'}
function glyph(k){
 const icon=document.createElement('span');icon.className='deviceIcon';icon.setAttribute('aria-hidden','true');
 if([1,2,4].includes(k)){
 const part=k===1?'M5 16V9l5-5h3v12Z':k===2?'M27 16V9l-5-5h-3v12Z':'M14 6h4v10h-4Z';
 icon.innerHTML='<svg viewBox="0 0 32 38"><path d="M3 9 10 2h12l7 7v18l-7 9H10l-7-9ZM3 18h26M16 2v16" stroke-width="2"/><path d="'+part+'" fill="currentColor"/><path d="m12 26 4 3 4-3"/></svg>';
 const side=document.createElement('small');side.textContent=({1:'左',2:'右',4:'中'})[k];icon.append(side);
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
 tag.innerHTML='<svg viewBox="0 0 16 16"><path d="M8 2v12M3 9l5 5 5-5"/></svg>'+(s.down?'按下':'松开');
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
 summary();q('#undo').disabled=q('#clearSteps').disabled=!seq().length||recording;
}
const clickMenu=document.createElement('div');
clickMenu.id='clickMenu';clickMenu.hidden=true;clickMenu.setAttribute('role','group');clickMenu.setAttribute('aria-label','追加鼠标动作');
modal.append(clickMenu);
function hideMenu(){clickMenu.hidden=true}
for(const k of [1,2]){
 const b=document.createElement('button');b.type='button';b.textContent='添加'+keys[k];b.prepend(glyph(k));
 b.onclick=()=>insertClick(k);
 clickMenu.append(b);
}
const startRec=document.createElement('button');startRec.textContent='录制按键';startRec.onclick=()=>{hideMenu();rec.click()};clickMenu.append(startRec);
timeline.tabIndex=0;
timeline.oncontextmenu=e=>{
 e.preventDefault();if(recording)return;
 const hit=e.target.closest('.actionStep');
 choose(hit?pairs[Number(hit.dataset.group)-1]:null);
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
 if(down&&seq().length+held.size>=67){stop();q('#editMsg').textContent='已到录制上限';return}
 if(down)held.add(k);else held.delete(k);
 const s={k,down,ms:last===null?0:Math.min(65535,Math.max(0,Math.round(time-last)))};
 last=time;if(!seq().length)timeline.replaceChildren();seq().push(s);changed();append(s,seq().length-1);summary();timeline.scrollTop=timeline.scrollHeight;
}
function mode(on){
 if(on)inserts.delete(seq());recording=on;cap.hidden=!on;rec.classList.toggle("recOn",on);rec.textContent=on?'停止录制':'开始录制';cap.textContent=on?'正在录制 · 在此区域操作，按 Esc 停止':'开始录制后，在这里点击鼠标或按键盘';
 cap.classList.toggle('active',on);sel.disabled=on||modal.hasAttribute('data-inline');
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
modal.oncancel=e=>{if(recording){e.preventDefault();stop()}};
modal.onclose=()=>{stop();rows()};q('#dismiss').onclick=()=>{stop();modal.close()};
sel.onchange=()=>{showHead();render()};
q('#clearSteps').onclick=()=>{if(confirm('清空该编号的动作？所有使用此宏的配置都会受影响。')){inserts.delete(seq());seq().length=0;changed();render()}};
q('#undo').onclick=undoPair;

window.attachKeyMacro=(row,field,index,number)=>{
 const input=row.querySelector('select'),button=row.querySelector('button');
 const slot=[-1,-1,2,0,1,-1][index];
 if(slot<0||profile!==number||profile===null)return;
 const wrap=document.createElement('div');wrap.className='directMacro';
 const info=document.createElement('small');info.setAttribute('role','status');
 const line=document.createElement('div');line.className='directLine';
 const play=document.createElement('select');play.setAttribute('aria-label','宏播放方式');
 const binding=profiles[number]?.[slot]||{id:0,loop:true},original=button.onclick;
 const opts=playback(play,binding,()=>refresh());
 const edit=document.createElement('button');edit.type='button';
 line.append(opts.box,edit);wrap.append(line,info);
 row.classList.add('withMacro');row.append(wrap);
 if(field.value!==index){
 line.hidden=true;info.textContent='要绑定板载宏，请先将此键恢复为「'+field.options[index]+'」。';return;
 }

 const options=document.createElement('optgroup');options.label='板载宏 · 配置 #'+(number+1);
 input.append(options);
 function fill(id){
 options.replaceChildren();
 sets.forEach((s,j)=>options.append(new Option(label(j)+(meta[j].name?' '+meta[j].name:'')+' · '+(s.length?s.length+' 个动作':'空'),'m'+(j+1))));
 if(id)input.value='m'+id;
 }
 const selected=()=>input.value.startsWith('m')?Number(input.value.slice(1)):0;
 function refresh(){
 const id=selected();line.hidden=!id;
 button.textContent=id?'保存到鼠标':'应用';
 if(id){
 const count=sets[id-1].length;
 edit.textContent=count?'编辑宏':'录制宏';
 info.textContent=!count?'请先录制动作，再保存到鼠标。':'写入当前按键，退出客户端后仍然生效。';
 }else info.textContent='下拉选择板载宏或普通按键功能。';

 }
 fill(0);
 input.onchange=()=>{const id=selected();if(id){play.value=modeOf(meta[id-1]);opts.box.querySelector('input').value=meta[id-1].count||3;play.onchange()}refresh()};
 edit.onclick=async()=>{
 const id=selected();sel.selectedIndex=id-1;
 if(!row.isConnected)return;
 modal.setAttribute('data-inline','');const temp={id,mode:+play.value,count:opts.number()};sel.disabled=true;
 modal.addEventListener('close',()=>{modal.removeAttribute('data-inline');sel.disabled=false;play.value=temp.mode;play.onchange();const n=opts.box.querySelector('input');n.value=temp.count;n.oninput();fill(id);refresh()},{once:true});
 beginEdit(temp);
 };
 button.onclick=async()=>{
 const id=selected();
 if(!id)return original();
 if(profile!==number||!row.isConnected)return;
 if(!play.value){info.textContent='请先选择播放方式';return}
 if(id&&!sets[id-1].length){edit.click();return}
 button.disabled=true;
 try{
 picker.value=number;binding.id=id;opts.assign();changed();rows();
 await sendBoard(slot,false,info);


 }finally{button.disabled=false}
 };
 refresh();
};

const open=q('#openMacro');
open.onclick=async()=>{beginEdit(profiles[bank()].find(b=>b.id===sel.selectedIndex+1)||null)};
q('#bindings').inert=true;
desktop.call('load').then(value=>{
 if(Array.isArray(value)){value.forEach((s,i)=>{sets[i]=s;for(const p of profiles)p[i]={id:s.length?i+1:0,loop:false}});msg.textContent='已导入旧版宏，保存后生效'}
 else if(value){sets=value.macros;profiles=value.profiles;if(value.meta?.length===8)meta=value.meta}
 rows();q('#bindings').inert=false;
}).catch(e=>msg.textContent=e.message);
})();
