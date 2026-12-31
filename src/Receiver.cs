using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
class Receiver:IDisposable {
 [DllImport("cfgmgr32",CharSet=CharSet.Unicode)]static extern int CM_Get_Device_Interface_ListW(ref Guid g,string id,[Out]char[] data,int length,int flags);
 [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)]static extern SafeFileHandle CreateFile(string path,uint access,uint share,IntPtr sa,uint mode,uint flags,IntPtr template);
 [DllImport("hid")]static extern bool HidD_GetPreparsedData(SafeFileHandle h,out IntPtr pp);
 [DllImport("hid")]static extern bool HidD_FreePreparsedData(IntPtr pp);
 [DllImport("hid")]static extern int HidP_GetCaps(IntPtr pp,[Out]ushort[] caps);
 [DllImport("hid")]static extern int HidP_GetValueCaps(int kind,[Out]byte[] caps,ref ushort count,IntPtr pp);
 [DllImport("hid")]static extern bool HidD_SetFeature(SafeFileHandle h,byte[] b,int length);
 [DllImport("kernel32")]static extern bool CancelIoEx(SafeFileHandle h,IntPtr p);
 SafeFileHandle tx; FileStream rx; bool verified;
 public Action<byte[]> Report;
 public Action Lost;
 static SafeFileHandle OpenPath(string s,uint mode,uint flags=0){return CreateFile(s,mode,3,IntPtr.Zero,3,flags,IntPtr.Zero);}
 static bool Match(string path,int kind){
 using(var h=OpenPath(path,0)){
 IntPtr pp;if(h.IsInvalid||!HidD_GetPreparsedData(h,out pp))return false;
 try{
 var c=new ushort[32];if(HidP_GetCaps(pp,c)!=0x110000||c[0]!=(kind==2?2:0)||c[1]!=(kind==2?0xff02:0xff01)||c[2+kind]!=17)return false;
 ushort n=64;var data=new byte[72*64];
 if(HidP_GetValueCaps(kind,data,ref n,pp)==0x110000)for(int i=0;i<n;i++){
 int j=i*72;if(data[j+2]==(kind==2?8:9)&&BitConverter.ToUInt16(data,j+18)*BitConverter.ToUInt16(data,j+20)==128)return true;}
 return false;
 }finally{HidD_FreePreparsedData(pp);}
 }}
 public void Open(){
 Dispose();
 var g=new Guid("4d1e55b2-f16f-11cf-88cb-001111000030");var a=new char[131072];
 if(CM_Get_Device_Interface_ListW(ref g,null,a,a.Length,0)!=0)throw new Exception("无法枚举接收器");
 var paths=new string(a).Split(new[]{'\0'},StringSplitOptions.RemoveEmptyEntries).Where(x=>x.ToLowerInvariant().StartsWith(@"\\?\hid#vid_25a7&pid_fa7c&mi_01&")).ToArray();
 var writes=paths.Where(x=>Match(x,2)).ToArray();var reads=paths.Where(x=>Match(x,0)).ToArray();
 if(writes.Length!=1||reads.Length!=1)throw new Exception("请只插入一个 25A7:FA7C 无线接收器。匹配接口 "+writes.Length+" / "+reads.Length);
 tx=OpenPath(writes[0],0xc0000000);var input=OpenPath(reads[0],0x80000000,0x40000000);
 if(tx.IsInvalid||input.IsInvalid){input.Dispose();Dispose();throw new Exception("无法打开无线接收器，请先关闭其他驱动");}
 rx=new FileStream(input,FileAccess.Read,17,true);Listen(rx);
 }
 async void Listen(FileStream f){
 try{while(rx==f){byte[] b=new byte[17];int n=await f.ReadAsync(b,0,b.Length);
 if(rx!=f)return;if(n!=17)break;
 if(b[0]!=9)continue;
 if(b[1]==1)verified=b[2]==0&&b[5]==8&&b[10]==2&&b[11]==7&&(b.Sum(x=>(int)x)&255)==85;
 Report(b);
 }}catch(Exception){}
 if(rx==f){Dispose();Lost();}
 }
 public async Task Send(byte[] frame,bool test,int boardSlot=-1,bool restoring=false){
 if(tx==null||frame.Length!=17||frame[0]!=8||(frame.Sum(x=>(int)x)&255)!=85)throw new Exception("无效设备或帧");
 int cmd=frame[1];
 bool update=cmd==7||cmd==16;
 if(update&&(!verified||test))throw new Exception("设备身份未确认，已阻止写入");
 if(cmd==7&&boardSlot>=0){
 int addr=frame[3]*256+frame[4],n=frame[5],offset=addr-(0x300+384*boardSlot);
 bool key=addr==96+4*boardSlot&&n==4&&((frame[6]==6&&frame[7]==boardSlot&&frame[8]>0&&(frame[8]<=254||restoring))||(frame[6]==1&&frame[7]==(1<<boardSlot)&&frame[8]==0))&&(frame.Skip(6).Take(4).Sum(x=>(int)x)&255)==85;
 if(boardSlot<2||boardSlot>4||!(key||(offset>=0&&offset%10==0&&n>0&&n<=10&&offset+n<=384)))throw new Exception("超出板载宏范围");
 }else if(cmd==7&&(!(new[]{2,4,7}).Contains((int)frame[5])||frame[3]!=0||frame[4]+frame[5]>181))throw new Exception("参数越界");
 if(cmd==16&&frame[6]>3)throw new Exception("配置编号无效");
 if(!update&&!new[]{1,3,4,8,14}.Contains(cmd))throw new Exception("未知指令");
 var handle=tx;
 if(!await Task.Run(()=>HidD_SetFeature(handle,frame,17)))throw new Exception("接收器发送失败");
 }
 public void Dispose(){
 verified=false;var f=rx;rx=null;if(f!=null){CancelIoEx(f.SafeFileHandle,IntPtr.Zero);f.Dispose();}
 if(tx!=null)tx.Dispose();tx=null;
 }
}
