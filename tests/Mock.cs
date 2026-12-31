using System;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
class Receiver{
 public Board board;
 public byte[] mem=Enumerable.Repeat((byte)255,4100).ToArray();
 public byte active=2;
 public int writes;
 public bool fault;
 public Task Send(byte[] f,bool test,int slot,bool restoring=false){
 var b=(byte[])f.Clone();b[0]=9;int a=b[3]*256+b[4];
 switch(b[1]){
 case 1:b[10]=2;b[11]=7;break;
 case 14:b[5]=1;b[6]=active;break;
 case 3:b[5]=1;b[6]=1;break;
 case 8:Array.Copy(mem,a,b,6,b[5]);break;
 case 7:if(slot!=3||!(a==108||a>=1920&&a+b[5]<=2304))throw new Exception("bounds");
 Array.Copy(b,6,mem,a,b[5]);writes++;if(fault&&a==1930){fault=false;throw new Exception("simulated");}break;
 }
 b[16]=0;b[16]=(byte)(85-b.Sum(x=>(int)x));board.Receive(b);return Task.FromResult(0);
 }
 static void Main(){
 var r=new Receiver();r.board=new Board(r);
 new byte[]{1,8,0,76}.CopyTo(r.mem,108);
 var lib=new Library{macros=Enumerable.Range(0,8).Select(i=>new Step[0]).ToArray(),
 profiles=Enumerable.Range(0,4).Select(i=>Enumerable.Range(0,3).Select(j=>new Binding()).ToArray()).ToArray()};
 lib.macros[0]=new[]{new Step{k=65,down=true},new Step{k=65,down=false,ms=20}};
 lib.profiles[2][0]=new Binding{id=1,loop=true};
 var q=new BoardRequest{profile=2,button=0,library=lib};
 Console.WriteLine(r.board.Run(q));if(r.mem[110]!=254||r.mem[1956]!=20)throw new Exception("format");
 int n=r.writes;Console.WriteLine(r.board.Run(q));if(n!=r.writes)throw new Exception("repeat");
 lib.macros[0][1].ms=48;lib.profiles[2][0].mode=3;lib.profiles[2][0].count=5;
 Console.WriteLine(r.board.Run(q));if(r.mem[110]!=5||r.mem[1956]!=48)throw new Exception("update");
 r.fault=true;lib.macros[0][1].ms=35;try{r.board.Run(q);throw new Exception("no fault");}catch(Exception e){if(!e.Message.Contains("simulated"))throw;Console.WriteLine(e.Message);}
 if(r.mem[110]!=5||r.mem[1956]!=48)throw new Exception("rollback");
 q.remove=true;Console.WriteLine(r.board.Run(q));if(r.mem[1951]!=0||r.mem[108]!=1||r.mem[109]!=8)throw new Exception("remove");
 // Two profiles can have different sequences for macro #1.
 lib.banks=Enumerable.Range(0,4).Select(i=>new MacroBank{
  macros=lib.macros.Select(a=>a.Select(x=>new Step{k=65+i,down=x.down,ms=x.ms}).ToArray()).ToArray(),
  meta=Enumerable.Range(0,8).Select(j=>new MacroMeta{standard=true,delay=50+i,count=1}).ToArray()
 }).ToArray();
 var json=new JavaScriptSerializer();
 q.library=json.Deserialize<Library>(json.Serialize(lib));
 q.remove=false;r.board.Run(q);
 if(r.mem[1953]!=6||r.mem[1956]!=52)throw new Exception("bank 3");
 var save=r.mem;n=r.writes;
 r.active=1;q.profile=1;q.library.profiles[1][0]=new Binding{id=1,mode=0};
 try{r.board.Run(q);throw new Exception("shared slot accepted");}
 catch(Exception e){if(!e.Message.Contains("宏槽已有"))throw;}
 if(r.writes!=n)throw new Exception("overwrote another profile");
 r.mem=Enumerable.Repeat((byte)255,4100).ToArray();
 new byte[]{1,8,0,76}.CopyTo(r.mem,108);r.board.Run(q);
 if(r.mem[1953]!=5||r.mem[1956]!=51||r.mem[110]!=1)throw new Exception("bank 2");
 r.active=2;r.mem=save;q.profile=2;n=r.writes;r.board.Run(q);
 if(r.writes!=n||r.mem[1953]!=6||r.mem[110]!=5)throw new Exception("profile isolation");
 Console.WriteLine("PASS");
 }}

