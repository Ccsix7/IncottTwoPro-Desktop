using System;
using System.Linq;
using System.Collections.Generic;

class Step{public int k{get;set;} public bool down{get;set;} public int ms{get;set;}}
class Binding{public int id{get;set;}public bool loop{get;set;}public int? mode{get;set;}public int count{get;set;}}
class MacroMeta{public string name{get;set;} public string color{get;set;} public bool standard{get;set;}public int delay{get;set;}public int mode{get;set;}public int count{get;set;}}
class MacroBank {
 public MacroMeta[] meta{get;set;}
 public Step[][] macros{get;set;}
}
class Library{
 public MacroBank[] banks{get;set;}
 public MacroMeta[] meta{get;set;}
 public Step[] Resolve(int id,int profile){
 if(id==0)return new Step[0];
 var a=(banks==null?macros:banks[profile].macros)[id-1];
 var options=banks==null?meta:banks[profile].meta;
 if(options==null||!options[id-1].standard)return a;
 return a.Select((s,i)=>new Step{k=s.k,down=s.down,ms=i==0?0:options[id-1].delay}).ToArray();
 }
 public Step[][] macros{get;set;}
 public Binding[][] profiles{get;set;}
 public void Check(){
 if(macros.Length!=8||profiles.Length!=4)throw new Exception("宏配置格式错误");
 if(meta!=null&&(meta.Length!=8||meta.Any(x=>x==null||x.delay<0||x.delay>600000||x.mode<0||x.mode>3||x.count<1||x.count>9999)))throw new Exception("宏参数无效");
 Engine.Validate(macros);
 if(banks!=null){
  if(banks.Length!=4||banks.Any(b=>b==null||b.meta==null))throw new Exception("宏库不完整");
  foreach(var bank in banks)new Library{macros=bank.macros,meta=bank.meta,profiles=profiles}.Check();
 }
 foreach(var p in profiles)if(p.Length!=3||p.Any(x=>x.id<0||x.id>8||x.mode<0||x.mode>3||(x.mode==3&&(x.count<1||x.count>9999))))throw new Exception("按键绑定错误");
 }
}
static class Engine {

 public static void Validate(Step[][] a){
 if(a==null||a.Length!=8)throw new Exception("按键列表不完整");
 foreach(var seq in a){
 var set=new HashSet<int>();if(seq.Length>500)throw new Exception("每个按键最多 500 个动作");
 foreach(var s in seq){
 int k=s.k;
 if(!(k==1||k==2||k==4||k==8||k==9||k==13||k==16||k==17||k==18||k==20||k==32||(k>=33&&k<=40)||k==45||k==46||(k>=48&&k<=57)||(k>=65&&k<=90)||(k>=96&&k<=123)||(k>=186&&k<=192)||(k>=219&&k<=222))||s.ms<0||s.ms>600000)throw new Exception("按键或间隔超出范围");
 if(!(s.down?set.Add(k):set.Remove(k)))throw new Exception("按下、松开必须配对");
 }if(set.Count>0)throw new Exception("存在未松开的按键");
 }}
}
