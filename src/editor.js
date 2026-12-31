'use strict';

const editor = (() => {
  const byId = id => document.getElementById(id);
  const groups = document.querySelectorAll('[data-group]');
  const history = byId('history');
  const profiles = byId('profileSelect');
  const storageKey = 'incott.0207.backups.v1';
  let group = 'home', source = null, profile = null, raw = null, writable = false;
  const titles = { keys:'按键分配', performance:'回报率与灵敏度', lights:'主灯与指示灯', advanced:'传感器与电源', restore:'板载配置与备份' };
  let submit, selectedKey = 0;

  function note(message, error = false) {
    byId('notice').textContent = message;
    byId('notice').hidden = !message;
    byId('notice').classList.toggle('error', error);
  }
  function node(tag, text) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function select(options, value) {
    const input = node('select');
    for (const [v,label] of Object.entries(options)) input.add(new Option(label,v));
    if (!Object.hasOwn(options,value)) input.add(new Option(`未识别 (${value})`,value));
    input.value = value;
    return input;
  }
  function button(label, action) {
    const b = node('button',label);
    b.type = 'button';
    b.onclick = async () => {
      try { await action(); } catch (error) { note(error.message,true); }
    };
    return b;
  }
  function slider(name, min, max, value, step = 1) {
    const input = node('input');
    Object.assign(input,{type:'range',min,max,step,value});
    input.setAttribute('aria-label',name);
    return input;
  }
  const lightFields=[160,179,78];
  function lightKey(){return 'incott.0207.light.previous.'+profile}
  async function rememberLight(){
    const value=JSON.stringify(lightFields.map(a=>Array.from(raw.slice(a,a+(a===160?7:2)))));
    await persistSetting(lightKey(),value);
    if(localStorage.getItem(lightKey())!==value)throw Error('无法保存灯光备份，已停止');
  }
  function lightOptions(){
    const wrap=node('div');wrap.className='lightOptions';
    const mode=raw[160],motion=raw[179];
    const title=node('h3','移动时的灯光');
    const state=node('span',motion===1?'移动时熄灯':motion===0?'移动时保留灯效':'未识别');
    state.className='lightState';wrap.append(title);
    const intro=node('small',mode===4?'主灯已关闭，请先选择一种灯效。':
      '当前为「'+(settings.modes[mode]||'未知')+'」。'+(motion===1?'移动时自动熄灯，停下后恢复。':'移动时也会保留主灯效果。'));
    const line=node('div');line.className='lightActions';
    const move=settings.fields(raw).find(f=>f.address===179);
    async function run(items,title,reset=false){
      const steps=[];
      for(const [a,next] of items){
        if(!lightFields.includes(a)||settings.same(raw.slice(a,a+next.length),next))continue;
        steps.push(settings.change(raw,a,next));
      }
      if(!steps.length){render();note('当前设置已符合要求，无需重复写入。');return}
      if(!confirm('配置 #'+(profile+1)+' · '+title+'\n'+steps.map(x=>x.summary.split('\n')[0]).join('\n')+'\n仅修改上列灯光设置，确认应用？'))return;
      if(!reset)await rememberLight();
      submit({lighting:steps,title});
    }
    const keep=button('移动时也亮',()=>run([[179,move.encode(0)]],'保留当前灯效'));
    keep.id='keepLight';keep.disabled=motion===0||mode===4;
    const idle=button('启用静态灯光',()=>{
      const [speeds,levels]=settings.lightTables(mode);
      const speed=speeds.indexOf(raw[164]),level=levels.indexOf(raw[165]);
      if(speed<0||level<0)throw Error('当前速度或亮度未识别，请先手动应用流光模式。');
      const flow=settings.light(raw,0,settings.rgb(raw.slice(161,164)),speed,level);
      return run([[160,flow],[179,move.encode(1)]],'静止时流光，移动时熄灯');
    });
    idle.id='idleFlow';idle.disabled=mode===0&&motion===1;
    const reset=button('重置灯光',()=>{
      const saved=JSON.parse(localStorage.getItem(lightKey())||'null');
      if(!saved){render();note('已撤销未应用的灯光调整，保留鼠标当前设置。');return}
      return run(lightFields.map((a,i)=>[a,Uint8Array.from(saved[i])]),'恢复上次修改前的灯光',true);
    });
    reset.id='resetLight';
    const available=localStorage.getItem(lightKey());
    function paint(b,active,name,description){
      const icon=node('span');
      icon.className='lightIcon';
      icon.setAttribute('aria-hidden','true');
      icon.innerHTML='<svg viewBox="0 0 24 24">'+(active?'<circle cx="12" cy="12" r="9"/><path d="M7.5 12l3 3 6-6"/>':'<path d="M12 2v10M6.5 5.5a9 9 0 1 0 11 0"/>')+'</svg>';
      const copy=node('span');copy.className='lightCopy';
      copy.append(node('strong',(active||b.disabled?'':'启用')+name),node('span',description));
      b.replaceChildren(icon,copy);
      b.setAttribute('aria-pressed',String(active));
      if(active)b.append(node('b','已启用'));
    }
    paint(keep,motion===0&&mode!==4,'移动时也亮',mode===4?'请先开启主灯':'移动时保留当前灯效');
    paint(idle,mode===0&&motion===1,'静态灯光','静止时流光，移动时熄灯');
    title.append(reset);line.append(keep,idle);
    reset.title=available?'恢复当前配置上次修改前的灯光':'撤销未应用的灯光调整';
    if(mode===4||motion!==0&&!(mode===0&&motion===1))wrap.append(intro);
    wrap.append(line);
    return wrap;
  }
  function lightInputs(row) {
    const mode = select(settings.modes,raw[160]);
    const color = node('input');
    color.type = 'color';
    color.value = settings.rgb(raw.slice(161,164));
    const [speeds, lights] = settings.lightTables(raw[160]);
    const speed = slider('速度',1,10,Math.max(1,speeds.indexOf(raw[164])+1));
    const light = slider('亮度',1,10,Math.max(1,lights.indexOf(raw[165])+1));
    const preview = node('div');
    preview.className = 'preview';
    const image = node('img');
    image.src = 'mouse.png';
    image.alt = '灯效预览';
    preview.append(node('div'),image,node('small','效果示意 · 不会实时写入'));
    const controls = node('div');
    row.append(preview,controls);
    const hex = node('output'), speedLabel = node('output'), brightness = node('output');
    for (const [name,input,out] of [['模式',mode],['颜色',color,hex],['速度',speed,speedLabel],['亮度',light,brightness]]) {
      const label = node('label',name);
      label.append(input);
      if (out) label.append(out);
      controls.append(label);
    }
    function update() {
      const effect = +mode.value;
      color.disabled = ![1,2,5].includes(effect);
      speed.disabled = [2,4].includes(effect);
      light.disabled = effect === 4;
      hex.textContent = color.disabled ? '自动' : color.value.toUpperCase();
      speedLabel.textContent = speed.disabled ? '—' : `${speed.value} / 10`;
      brightness.textContent = light.disabled ? '—' : `${light.value} / 10`;
      preview.dataset.effect = effect;
      preview.style.setProperty('--color',color.value);
      preview.style.setProperty('--period',`${5.4 - Number(speed.value)*0.45}s`);
      preview.style.setProperty('--intensity',String(Number(light.value)/10));
    }
    controls.oninput = update;
    update();
    return () => settings.light(raw,+mode.value,color.value,+speed.value-1,+light.value-1);
  }
  function segments(field,row) {
    const group = node('div');
    group.className = 'segments';
    group.setAttribute('role','group');
    group.setAttribute('aria-label',field.name);
    let value = String(field.value);
    for (const [v,name] of Object.entries(field.options).reverse()) {
      const choice = button(name,() => {
        value = v;
        for (const item of group.children) item.setAttribute('aria-pressed',String(item === choice));
      });
      choice.setAttribute('aria-pressed',String(v === value));
      group.append(choice);
    }
    row.classList.add('rate');
    row.append(group);
    return () => field.encode(value);
  }
  function dpiRows(fields) {
    const shelf = node('div');
    shelf.className = 'dpiRows';
    shelf.append(node('h3','DPI 与指示色'),node('small','X / Y 同步，范围 50–12800，步长 50。数值与颜色分别应用。'));
    for (let i=0; i<6; i++) {
      const dpi = fields.find(f => f.address === 12+4*i);
      const color = fields.find(f => f.address === 44+4*i);
      const row = node('div');
      row.className = 'dpiRow';
      const title = node('b',`0${i+1}`);
      title.append(node('small',i === raw[4] ? '当前' : i >= raw[2] ? '停用' : ''));
      const bar = slider(dpi.name,50,12800,dpi.value,50);
      const number = node('input');
      Object.assign(number,{type:'number',min:'50',max:'12800',step:'50',value:dpi.value});
      number.setAttribute('aria-label',dpi.name+' 数值');
      const picker = node('input');
      picker.type='color';
      picker.value = color.value;
      picker.setAttribute('aria-label',color.name);
      picker.oninput = () => row.style.setProperty('--swatch',picker.value);
      picker.oninput();
      const applyDpi = button('应用 DPI',() => submit(settings.change(raw,dpi.address,dpi.encode(number.value))));
      const applyColor = button('应用颜色',() => submit(settings.change(raw,color.address,color.encode(picker.value))));
      applyDpi.setAttribute('aria-label','应用'+dpi.name);
      applyColor.setAttribute('aria-label','应用'+color.name);
      bar.oninput = () => { number.value = bar.value; };
      number.oninput = () => { if (number.value && number.validity.valid) bar.value = number.value; };
      if (dpi.current[0] !== dpi.current[1] || dpi.current[2] !== 0) {
        number.value = '';
        number.placeholder = '特殊编码';
        bar.disabled = number.disabled = applyDpi.disabled = true;
      }
      row.append(title,bar,number,applyDpi,picker,applyColor);
      shelf.append(row);
    }
    return shelf;
  }
  function fieldRow(field) {
    const row = node('div');
    row.className = 'setting';
    const label = node('label',field.name);
    row.append(label);
    let get;
    if (field.options === 'light') {
      row.classList.add('light');
      label.remove();
      get = lightInputs(row);
    } else if (field.address === 0) {
      get = segments(field,row);
    } else {
      const input = select(field.options,field.value);
      label.append(input);
      get = () => field.encode(input.value);
    }
    const apply = button('应用',async () => { const next=get();if(settings.same(field.current,next)){note('当前设置已生效，无需重复应用。');return} const change = settings.change(raw,field.address,next);if(lightFields.includes(field.address))await rememberLight(); if(field.address === 169 && change.next[0] === 0 && !confirm('0 ms 尚未实机验证，可能产生意外双击。请先备份配置。确定写入并读回核对吗？')) return; submit(change); });
    apply.setAttribute('aria-label',`应用${field.name}`);
    row.append(apply);
    return row;
  }

  function backups() {
    const entries = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(entries)) throw Error('本机备份格式错误');
    return entries;
  }
  async function backup(data, index) {
    const entries = backups();
    entries.unshift({ date:new Date().toISOString(), profile:index, data:Array.from(data) });
    const json = JSON.stringify(entries.slice(0,40));
    await persistSetting(storageKey,json);
    if (localStorage.getItem(storageKey) !== json) throw Error('无法验证本机备份');
    showHistory();
  }
  function compare() {
    const box = byId('diff');
    box.replaceChildren();
    if (!source) return;
    box.append(button('下载所选备份',() => save('incott-0207-backup.bin',source,'application/octet-stream')));
    if (!raw || !writable) return;
    let count = 0;
    for (const field of settings.fields(raw)) {
      const target = source.slice(field.address,field.address+field.size);
      if (settings.same(target,field.current)) continue;
      count++;
      const row = node('div');
      row.className = 'setting';
      try {
        const plan = settings.change(raw,field.address,target);
        row.append(node('span',plan.summary.split('\n')[0]), button('恢复此项',() => submit(plan)));
      } catch (error) { row.append(node('small',`${field.name} · ${error.message}`)); }
      box.append(row);
    }
    if (!count) box.append(node('small','备份与当前可编辑参数一致。'));
  }
  function showHistory() {
    history.replaceChildren(new Option('选择本机备份',''));
    try {
      const items = backups();
      items.forEach((item,i) => {
        if (profile !== null && item.profile !== profile) return;
        const option = new Option(`#${item.profile+1} · ${new Date(item.date).toLocaleString()}`,i);
        history.add(option);
        if (source && settings.same(source,item.data)) option.selected = true;
      });
      history.onchange = () => {
        byId('import').value = '';
        source = null;
        try {
          if (history.value !== '') {
            const data = items[history.value].data;
            if (data.length !== 190 || !data.every(n => Number.isInteger(n) && n>=0 && n<=255)) throw Error('备份数据异常');
            source = Uint8Array.from(data);
            protocol.decode(source,'3395');
          }
        } catch (error) { source = null; note(error.message,true); }
        compare();
      };
    } catch (error) { note(`无法读取本机备份：${error.message}`,true); }
    compare();
  }
  byId('import').onchange = async event => {
    const input = event.target;
    const file = input.files[0];
    source = null;
    history.value = '';
    compare();
    if (!file) return;
    try {
      if (file.size !== 190) throw Error('只支持本工具导出的 190 字节 BIN');
      const data = new Uint8Array(await file.arrayBuffer());
      if (input.files[0] !== file) return;
      protocol.decode(data,'3395');
      source = data;
      compare();
    } catch (error) { note(error.message,true); }
  };

  const map = byId('keyMap');
  function render() {
    byId('home').hidden = group !== 'home';
    byId('settingsPanel').hidden = group === 'home';
    if (group === 'home') return;
    byId('sectionTitle').textContent = titles[group];
    const fields = byId('fields');
    fields.replaceChildren();
    byId('bindings').hidden = byId('profileBar').hidden = byId('restoreArea').hidden = group !== 'restore';
    byId('editor').hidden = group === 'restore';
    map.hidden = group !== 'keys';
    map.querySelectorAll('button').forEach(b => b.remove());
    if (group === 'restore') return showHistory();
    if (!raw) {
      const tips = { performance:'回报率 · DPI 档位与颜色', keys:'点击鼠标上的按键更改映射', lights:'主灯效果 · RGB 调色 · 速度与亮度', advanced:'LOD · 消抖 · 休眠时间 · 直线修正 · 波纹控制' };
      const empty = node('div');
      empty.className = 'empty';
      empty.append(node('h3',tips[group]),node('span','请连接鼠标并读取配置后查看。'));
      fields.append(empty);
      return;
    }
    const active = settings.fields(raw).filter(f => f.group === group);
    if (group === 'keys') {
      active.forEach((f,i) => {
        const pin = button(f.name,() => { selectedKey = i; render(); });
        pin.setAttribute('aria-pressed',String(selectedKey === i));
        map.append(pin);
      });
      const keyRow=fieldRow(active[selectedKey]);
      fields.append(node('h3','按键功能'),keyRow,node('small','前侧键、后侧键和滚轮按下可绑定板载宏。至少保留一个左键。'));
      window.attachKeyMacro?.(keyRow,active[selectedKey],selectedKey,profile);
    } else {
      for (const f of active) if (!['dpi','color'].includes(f.options)) fields.append(fieldRow(f));
      if(group==='lights')fields.append(lightOptions());
      if (group === 'performance') {
        fields.append(node('small','减少档数前请先切换到要保留的档位。'),dpiRows(active));
      }
      if (group === 'advanced') fields.append(node('small','0 ms 为实验选项，可能导致意外双击。建议先备份，如有异常请恢复原值。'));
    }
  }
  function navigate(tab) {
    group = tab.dataset.group;
    for (const t of groups) t.setAttribute('aria-pressed',String(tab === t));
    byId('pageTitle').textContent = tab.textContent;
    note('');
    render();
    window.scrollTo(0,0);
  }
  for (const tab of groups) tab.onclick = () => navigate(tab);
  for (const link of document.querySelectorAll('[data-link]')) {
    link.onclick = () => document.querySelector(`[data-group="${link.dataset.link}"]`).click();
  }
  for (let i=0; i<4; i++) profiles.add(new Option(`#${i+1}`,i));
  profiles.onchange = async () => {
    const target = +profiles.value;
    if (target === profile) return note('已经是当前配置。');
    if (!writable || !submit) return;
    await submit({ profile:target, summary:`切换配置文件：#${profile+1} → #${target+1}` });
    if(profile!==null)profiles.value=profile;
  };
  function load(data, index, onSubmit) {
    if (profile !== index || !data) {
      source = null;
      byId('import').value = '';
    }
    raw = data;
    profile = index;
    
    writable = !!onSubmit;
    submit = onSubmit;
    byId('access').textContent = writable ? `0207 无线 · 配置 #${index+1}` : data ? '当前设备只读' : '读取配置后解锁 · 仅限 0207 无线版';
    render();
  }
  function lock(busy) {
    profiles.disabled=byId('editor').disabled=busy || !writable;
    byId('restoreArea').inert = busy;
  }
  render();
  profiles.value = '0';
  return { load, lock, backup, note };
})();
