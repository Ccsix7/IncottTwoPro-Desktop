using System;
using System.Linq;
using System.Text;
using System.Threading;
using System.Collections.Concurrent;
class BoardRequest { public int profile{get;set;} public int button{get;set;} public bool remove{get;set;} public Library library{get;set;} }
class Board {
 const int Hold=254;
 static void Require(bool ok,string why){if(!ok)throw new Exception(why);}
 static byte Sum(byte[] b,int start){return unchecked((byte)(85-b.Skip(start).Sum(x=>(int)x)));}
 static byte[] Map(int type,int code,int count){
 var b=new byte[]{(byte)type,(byte)code,(byte)count,0};b[3]=Sum(b,0);return b;
 }
 static int Usage(int k){
 if(k>=65&&k<=90)return k-61;
 if(k>=49&&k<=57)return k-19;
 if(k>=112&&k<=123)return k-54;
 if(k>=97&&k<=105)return k-8;
 switch(k){
 case 48:return 39;case 13:return 40;case 27:return 41;case 8:return 42;case 9:return 43;case 32:return 44;
 case 189:return 45;case 187:return 46;case 219:return 47;case 221:return 48;case 220:return 49;
 case 186:return 51;case 222:return 52;case 192:return 53;case 188:return 54;case 190:return 55;case 191:return 56;
 case 20:return 57;case 45:return 73;case 36:return 74;case 33:return 75;case 46:return 76;case 35:return 77;case 34:return 78;
 case 39:return 79;case 37:return 80;case 40:return 81;case 38:return 82;
 case 111:return 84;case 106:return 85;case 109:return 86;case 107:return 87;case 96:return 98;case 110:return 99;
 default:throw new Exception("板载模式不支持键码 "+k);
 }}
 public static byte[] Encode(Step[] steps,int repeat){
 Require(steps.Length>0&&steps.Length<=68,"请录制 1–68 个动作。按下和松开各算一个动作。");
 var b=new byte[36+5*steps.Length];b[31]=(byte)steps.Length;
 for(int i=0;i<steps.Length;i++){
 var s=steps[i];int k=s.k,j=32+i*5,delay=i+1<steps.Length?steps[i+1].ms:10;
 Require(delay>=0&&delay<=65535,"单段间隔不能超过 65535 毫秒");
 int kind=k==1||k==2||k==4?4:k>=16&&k<=18?0:1;
 b[j]=(byte)((s.down?128:64)+kind);
 b[j+1]=(byte)(kind==4?k:kind==1?Usage(k):k==16?2:k==17?1:4);
 b[j+3]=(byte)(delay>>8);b[j+4]=(byte)delay;
 }
 b[b.Length-4]=Sum(b,31);byte[] name=Encoding.Unicode.GetBytes("INCOTT-"+repeat);
 b[0]=(byte)name.Length;name.CopyTo(b,1);return b;
 }
 readonly Func<string,bool> confirmLegacy;
 readonly Receiver hid;
 readonly BlockingCollection<byte[]> replies=new BlockingCollection<byte[]>();
 public Board(Receiver h,Func<string,bool> confirm=null){confirmLegacy=confirm;hid=h;}
 public void Receive(byte[] b){if(b[1]!=10)replies.Add(b);}
 int profile,slot,key,addr;
 public byte[] Mapping {get;private set;}
 // Keep every byte that might be overwritten, and the old record for validation.
 byte[] ReadRecord(int length){
  var head=Read(addr,40);
  int n=head[31]>68?384:Math.Max(40,Math.Max(length,Length(head)));
  if(n==40)return head;
  var data=new byte[n];head.CopyTo(data,0);
  for(int i=40;i<n;i+=10){int offset=Math.Min(i,n-10);Ask(8,addr+offset).CopyTo(data,offset);}
  return data;
 }
 byte[] Ask(int cmd,int address=0,byte[] data=null,bool restoring=false){
 var f=new byte[17];f[0]=8;f[1]=(byte)cmd;f[3]=(byte)(address>>8);f[4]=(byte)address;
 if(cmd==8)f[5]=10;
 else if(cmd==7){f[5]=(byte)data.Length;data.CopyTo(f,6);}
 else if(cmd==1){f[5]=8;var rnd=new Random();for(int i=6;i<10;i++)f[i]=(byte)rnd.Next(1,101);}
 else Require(cmd==14||cmd==3,"无效请求");
 f[16]=Sum(f,0);Thread.Sleep(cmd==7?25:15);
 hid.Send(f,false,cmd==7?slot:-1,restoring).GetAwaiter().GetResult();
 byte[] b;
 while(replies.TryTake(out b,1500)){
 if(b[1]!=cmd||b[3]!=f[3]||b[4]!=f[4])continue;
 Require(b[2]==0&&Sum(b,0)==0&&b[5]==(f[5]==0?1:f[5]),"接收器响应无效");
 var v=b.Skip(6).Take(b[5]).ToArray();
 Require(cmd!=7||v.SequenceEqual(data),"写入应答与发送内容不符");return v;
 }
 throw new Exception("设备响应超时，请移动鼠标唤醒");
 }
 void Same(){Require(Ask(14)[0]==profile,"当前配置已变化，请重读");}
 byte[] Read(int start,int n){
 var bytes=new byte[n];for(int i=0;i<n;i+=10){int offset=Math.Min(i,n-10);Ask(8,start+offset).CopyTo(bytes,offset);}
 return bytes;
 }
 void WriteKey(byte[] data,bool restoring=false){
 Same();Ask(7,key,data,restoring);Thread.Sleep(420);Same();

 }
 void WriteBody(byte[] data){
 Same();
 for(int i=0;i<data.Length;i+=10)Ask(7,addr+i,data.Skip(i).Take(10).ToArray());
 Thread.Sleep(680);Same();

 }
 static byte[] Empty(){var b=new byte[36];b[32]=85;return b;}
 static int Length(byte[] b){return 36+5*b[31];}
 static bool Owned(byte[] b,int profile){
 if(b[31]<1||b[31]>68||b[0]>30||b[0]%2!=0)return false;
 return Encoding.Unicode.GetString(b,1,b[0])=="INCOTT-"+(profile+1)&&Sum(b.Take(Length(b)-3).ToArray(),31)==0;
 }
 // Numeric names and paired mouse/keyboard events from the original 0207 software.
 static bool Legacy(byte[] b){
  if(b.Length<40||b[0]!=2||b[1]<49||b[1]>57||b.Skip(2).Take(29).Any(x=>x!=0))return false;
  if(b[31]<2||b[31]>68||Sum(b.Take(Length(b)-3).ToArray(),31)!=0)return false;
  if(b.Skip(Length(b)-3).Take(3).Any(x=>x!=0))return false;
  var held=new System.Collections.Generic.HashSet<int>();
  for(int j=32;j<32+5*b[31];j+=5){
   int kind=b[j]&63,action=b[j]>>6,k=b[j+1];
   if(b[j+2]!=0||(action!=1&&action!=2))return false;
   if(!(kind==4&&(k==1||k==2||k==4)||kind==1&&k>=4&&k<=115))return false;
   int code=kind*256+k;
   if(!(action==2?held.Add(code):held.Remove(code)))return false;
  }
  return held.Count==0;
 }
 static bool Vacant(byte[] b){return b.All(x=>x==255)||b.Take(36).SequenceEqual(Empty());}
 public static int Repeat(Binding b){
 switch(b.mode??(b.loop?1:0)){
 case 0:return 1;
 case 1:return Hold;
 case 3:Require(b.count>=1&&b.count<=253,"板载次数范围为 1–253");return b.count;
 default:throw new Exception("请重新选择支持的板载播放方式");
 }}
 public string Run(BoardRequest req){
 profile=req.profile;Require(profile>=0&&profile<4&&req.button>=0&&req.button<3,"无效配置");
 slot=new[]{3,4,2}[req.button];key=96+4*slot;addr=0x300+384*slot;
 var normal=Map(1,1<<slot,0);byte[] next=normal,body=Empty();
 if(!req.remove){
 req.library.Check();var binding=req.library.profiles[profile][req.button];
 Require(binding.id>0,"请先为该按键选择宏");
 int repeat=Repeat(binding);var seq=req.library.Resolve(binding.id,profile);
 Require(!seq.Any(s=>s.k==4&&slot==2),"不能用滚轮中键触发包含中键的宏");
 body=Encode(seq,profile+1);next=Map(6,slot,repeat);
 }
 Require(Ask(3)[0]==1,"请移动鼠标唤醒后重试");
 var id=Ask(1);Require(id[4]==2&&id[5]==7,"仅支持 0207 无线版");Same();
 var cfg=Read(96,64);var before=ReadRecord(body.Length);Same();
 var old=cfg.Skip(key-96).Take(4).ToArray();
 bool owned=Owned(before,profile),vacant=Vacant(before);
 bool mapped=old[0]==6&&old[1]==slot&&Sum(old,0)==0;
 bool legacy=Legacy(before);
 Require((owned||vacant||legacy)&&(old.SequenceEqual(normal)||(mapped&&(owned||legacy))),
  "该键或宏槽已有其他映射，内容无法确认，已保留原设置。");
 Require(!Enumerable.Range(0,16).Any(i=>i!=slot&&cfg[4*i]==6&&cfg[4*i+1]==slot),
  "当前配置有其他按键引用该宏槽，已取消写入。");
 Require(!req.remove||mapped&&(owned||legacy),"当前按键没有可恢复的板载宏");
 if(legacy){
  var keyName=new[]{"后侧键","前侧键","滚轮中键"}[req.button];
  var text="配置 #"+(profile+1)+" · "+keyName+"\n\n检测到旧宏「"+(char)before[1]+"」，共 "+before[31]+" 个动作，"+
   (mapped?"当前已绑定。":"当前未绑定。")+"\n不创建备份，将直接"+(req.remove?"恢复原键并清除此槽。":"用本次编辑替换此槽。")+
   "\n\n是否继续？";
  Require(confirmLegacy!=null&&confirmLegacy(text),"已取消替换，原宏未改动");
  Require(Ask(3)[0]==1,"鼠标已休眠，请唤醒后重试");
  Same();
  Require(Read(96,64).SequenceEqual(cfg)&&Read(addr,before.Length).SequenceEqual(before),"确认期间设备内容变化，已取消");
 }
 Same();
 Mapping=next;
 bool sameBody=body.SequenceEqual(before.Take(body.Length));
 if(next.SequenceEqual(old)&&sameBody)return "设置没有变化，无需写入";
 bool touched=false;
 try{
 if(!sameBody){
  if(mapped)WriteKey(normal);
  touched=true;WriteBody(body);
 }
 if(!req.remove)WriteKey(next);
 else if(sameBody)WriteKey(normal);
 return req.remove?"接收器已应答，已发送恢复原键指令":"接收器已应答，未读回核对";
 }catch(Exception ex){
 try{
 Same();var now=Ask(8,key).Take(4);
 Require(now.SequenceEqual(normal)||now.SequenceEqual(old)||now.SequenceEqual(next),"映射发生变化");
 if(!now.SequenceEqual(normal))WriteKey(normal);
 if(touched)WriteBody(before);
 if(mapped)WriteKey(old,true);
 Require(Read(96,64).SequenceEqual(cfg)&&(!touched||Read(addr,before.Length).SequenceEqual(before)),"恢复未确认");Same();
 }catch(Exception failure){throw new Exception(ex.Message+"。恢复未确认，请重新读取。"+failure.Message);}
 throw new Exception(ex.Message+"，已恢复原按键");
 }
 }
}
