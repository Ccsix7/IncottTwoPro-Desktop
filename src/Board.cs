using System;
using System.IO;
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
 readonly Receiver hid;
 readonly string folder;
 readonly BlockingCollection<byte[]> replies=new BlockingCollection<byte[]>();
 public Board(Receiver h,string root){hid=h;folder=Path.Combine(root,"板载宏备份");}
 public void Receive(byte[] b){if(b[1]!=10)replies.Add(b);}
 int profile,slot,key,addr;
 byte[] Ask(int cmd,int address=0,byte[] data=null){
 var f=new byte[17];f[0]=8;f[1]=(byte)cmd;f[3]=(byte)(address>>8);f[4]=(byte)address;
 if(cmd==8)f[5]=10;
 else if(cmd==7){f[5]=(byte)data.Length;data.CopyTo(f,6);}
 else if(cmd==1){f[5]=8;var rnd=new Random();for(int i=6;i<10;i++)f[i]=(byte)rnd.Next(1,101);}
 else Require(cmd==14||cmd==3,"无效请求");
 f[16]=Sum(f,0);Thread.Sleep(cmd==7?25:15);
 hid.Send(f,false,cmd==7?slot:-1).GetAwaiter().GetResult();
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
 void WriteKey(byte[] data){
 Same();Ask(7,key,data);Thread.Sleep(420);Same();
 Require(Ask(8,key).Take(4).SequenceEqual(data),"按键读回不一致");
 }
 void WriteBody(byte[] data){
 Same();
 for(int i=0;i<data.Length;i+=10)Ask(7,addr+i,data.Skip(i).Take(10).ToArray());
 Thread.Sleep(680);Same();
 Require(Read(addr,data.Length).SequenceEqual(data),"宏内容读回不一致");
 }
 static byte[] Empty(){var b=new byte[36];b[32]=85;return b;}
 static int Length(byte[] b){return 36+5*b[31];}
 static bool Owned(byte[] b,int profile){
 if(b[31]<1||b[31]>68||b[0]>30||b[0]%2!=0)return false;
 return Encoding.Unicode.GetString(b,1,b[0])=="INCOTT-"+(profile+1)&&Sum(b.Take(Length(b)-3).ToArray(),31)==0;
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
 int repeat=Repeat(binding);var seq=req.library.Resolve(binding.id);
 Require(!seq.Any(s=>s.k==4&&slot==2),"不能用滚轮中键触发包含中键的宏");
 body=Encode(seq,profile+1);next=Map(6,slot,repeat);
 }
 Require(Ask(3)[0]==1,"请移动鼠标唤醒后重试");
 var id=Ask(1);Require(id[4]==2&&id[5]==7,"仅支持 0207 无线版");Same();
 var cfg=Read(0,190);var before=Read(addr,384);Same();
 var old=cfg.Skip(key).Take(4).ToArray();
 bool owned=Owned(before,profile),vacant=Vacant(before);
 bool mapped=old[0]==6&&old[1]==slot&&Sum(old,0)==0;
 Require((owned||vacant)&&(old.SequenceEqual(normal)||(mapped&&owned)),"该键或宏槽已有其他映射，请保留原设置。每个物理键的宏槽可能跨配置共用。");
 Require(!req.remove||owned,"此键没有本客户端写入的板载宏");
 Require(Ask(8,key).Take(4).SequenceEqual(old)&&Read(addr,40).SequenceEqual(before.Take(40)),"读取期间数据变化");
 if(next.SequenceEqual(old)&&body.SequenceEqual(before.Take(body.Length)))return "已核对，鼠标中的内容相同";
 Directory.CreateDirectory(folder);
 string path=Path.Combine(folder,DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+"-P"+(profile+1)+"-K"+slot);
 File.WriteAllBytes(path+".bin",cfg);File.WriteAllBytes(path+".dat",before);
 Require(File.ReadAllBytes(path+".bin").SequenceEqual(cfg)&&File.ReadAllBytes(path+".dat").SequenceEqual(before),"备份失败");
 bool touched=false;
 try{
 if(mapped)WriteKey(normal);
 touched=true;WriteBody(body);
 var expected=(byte[])before.Clone();body.CopyTo(expected,0);
 Require(Read(addr,384).SequenceEqual(expected),"宏槽核对失败");
 if(!req.remove)WriteKey(next);
 var final=(byte[])cfg.Clone();next.CopyTo(final,key);
 Require(Read(0,190).SequenceEqual(final),"配置核对失败");Same();
 return req.remove?"已恢复原按键，板载宏已清除":"已保存到鼠标并读回核对，可退出客户端";
 }catch(Exception ex){
 try{
 Same();var now=Ask(8,key).Take(4);
 Require(now.SequenceEqual(normal)||now.SequenceEqual(old)||now.SequenceEqual(next),"映射发生变化");
 if(!now.SequenceEqual(normal))WriteKey(normal);
 if(touched)WriteBody(owned?before.Take(Length(before)).ToArray():Empty());
 if(mapped)WriteKey(old);
 Require(Read(0,190).SequenceEqual(cfg),"恢复未确认");
 }catch(Exception failure){throw new Exception(ex.Message+"。恢复未确认，请重新读取。"+failure.Message+"，备份 "+path);}
 throw new Exception(ex.Message+"，已恢复原按键");
 }
 }
}
