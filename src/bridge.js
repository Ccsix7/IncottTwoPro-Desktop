'use strict';
const desktop=(()=>{
 let id=0;const tasks=new Map(),hid=new EventTarget(),dev=new EventTarget();
 function call(action,data=null){return new Promise((resolve,reject)=>{
 const n=++id;tasks.set(n,{resolve,reject});window.chrome.webview.postMessage({id:n,action,data});
 })}
 window.chrome.webview.addEventListener('message',({data:m})=>{
 if(m.report){dev.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:9,data:new DataView(Uint8Array.from(m.report.slice(1)).buffer)}));return}
 if(m.lost){dev.opened=false;hid.dispatchEvent(Object.assign(new Event('disconnect'),{device:dev}));return}
 const p=tasks.get(m.id);if(!p)return;tasks.delete(m.id);if(m.error)p.reject(Error(m.error));else p.resolve(m.value);
 });
 function collection(usagePage,usage,kind,reportId){
 const c={usagePage,usage,inputReports:[],outputReports:[],featureReports:[],children:[]};
 c[kind+'Reports'].push({reportId,items:[{reportSize:8,reportCount:16}]});return c;
 }
 Object.assign(dev,{vendorId:0x25a7,productId:0xfa7c,productName:'因科特 2.4G 无线接收器',opened:false,
 collections:[collection(0xff02,2,'feature',8),collection(0xff01,0,'input',9)],
 async open(){await call('open');this.opened=true},async close(){this.opened=false;await call('close')},
 sendFeatureReport(r,b){return call('send',[r,...b])}});
 hid.requestDevice=async()=>[dev];
 return {hid,call};
})();

async function persistSetting(key,value){
 await desktop.call('setting',[key,value]);
 localStorage.setItem(key,value);
}
