using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using System.Reflection;
class Message{public int id{get;set;}public string action{get;set;}public object data{get;set;}}
class Client:Window {
 WebView2 web=new WebView2();CoreWebView2 core;Receiver hid=new Receiver();
 JavaScriptSerializer json=new JavaScriptSerializer();
 string root=AppDomain.CurrentDomain.BaseDirectory;
 const string home="https://incott.local/index.html";
 bool test,leaving,closingUI,checkStarted;Board board; ProfileStore store; bool inspect=Environment.GetCommandLineArgs().Contains("--settings-check");
 [System.Runtime.InteropServices.DllImport("dwmapi.dll")]static extern int DwmSetWindowAttribute(IntPtr h,int attr,ref int value,int size);
 public Client(bool check){
 Background=System.Windows.Media.Brushes.Black;
 SourceInitialized+=delegate{var hwnd=new System.Windows.Interop.WindowInteropHelper(this).Handle;int dark=1,color=0x10100d;DwmSetWindowAttribute(hwnd,20,ref dark,4);DwmSetWindowAttribute(hwnd,35,ref color,4);};
 test=check;Title="因科特 Two Pro  ·  鼠标控制台 0.2（非官方）";Width=1170;Height=800;MinWidth=820;MinHeight=610;
 WindowStartupLocation=WindowStartupLocation.CenterScreen;Content=web;
 if(test||inspect){ShowInTaskbar=false;Opacity=0;}
 Loaded+=async delegate{try{await Start();}catch(Exception ex){Fail(ex.ToString());}};
 Closing+=async(o,e)=>{if(board!=null||leaving){e.Cancel=true;return;}if(store==null||store.Browser==null)return;
 e.Cancel=true;leaving=true;closingUI=true;Hide();hid.Dispose();web.Dispose();
 var owner=store;await Task.Yield();await Task.Run(()=>owner.Cleanup());store=null;leaving=false;Close();};
 Closed+=delegate{if(store!=null){hid.Dispose();web.Dispose();}};
 }
 void Fail(string msg){
 if(closingUI)return;
 if(test||inspect)File.WriteAllText(Path.Combine(root,"check.log"),msg);
 else MessageBox.Show(msg,"启动出错");Close();
 }
 void Post(object o){if(!closingUI&&web.CoreWebView2!=null)core.PostWebMessageAsJson(json.Serialize(o));}
 async Task Start(){
 store=new ProfileStore(root,test);
 var env=await CoreWebView2Environment.CreateAsync(null,store.Folder);
 await web.EnsureCoreWebView2Async(env);core=web.CoreWebView2;
 store.Browser=System.Diagnostics.Process.GetProcessById((int)core.BrowserProcessId);
 if(!store.Import)await core.AddScriptToExecuteOnDocumentCreatedAsync(store.InitScript());
 web.DefaultBackgroundColor=System.Drawing.Color.Black;var st=core.Settings;st.AreDefaultContextMenusEnabled=false;st.AreDevToolsEnabled=false;st.AreBrowserAcceleratorKeysEnabled=false;
 st.IsStatusBarEnabled=false;st.IsZoomControlEnabled=false;st.IsBuiltInErrorPageEnabled=false;st.AreHostObjectsAllowed=false;
 core.NewWindowRequested+=(o,e)=>e.Handled=true;
 core.NavigationStarting+=(o,e)=>{if(e.Uri!=home)e.Cancel=true;};
 core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
 core.WebResourceRequested+=(o,e)=>{
 var url=e.Request.Uri;
 if(url.StartsWith("blob:"))return;
 string name=url.StartsWith("https://incott.local/")?new Uri(url).AbsolutePath.TrimStart('/'):"";
 var asm=Assembly.GetExecutingAssembly();
 if(!asm.GetManifestResourceNames().Contains(name)){e.Response=env.CreateWebResourceResponse(null,404,"Missing","");return;}
 string mime=name.EndsWith(".woff2")?"font/woff2":name.EndsWith(".png")?"image/png":name.EndsWith(".js")?"text/javascript":name.EndsWith(".css")?"text/css":"text/html";
 var ms=new MemoryStream();using(var s=asm.GetManifestResourceStream(name))s.CopyTo(ms);ms.Position=0;
 e.Response=env.CreateWebResourceResponse(ms,200,"OK","Content-Type: "+mime+"\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; frame-src 'none'; object-src 'none'");
 };
 hid.Report=b=>{if(board!=null)board.Receive(b);else Post(new{report=b.Select(x=>(int)x).ToArray()});};hid.Lost=()=>{Post(new{lost=true});};
 core.WebMessageReceived+=async(o,e)=>{
 if(e.Source!=home)return;int id=0;
 try{
 var msg=json.Deserialize<Message>(e.WebMessageAsJson);id=msg.id;
 string path=Path.Combine(root,"宏配置.json");object value=null;
 if(board!=null)throw new Exception("正在保存到鼠标，请稍候");
 switch(msg.action){
 case "setting":
 if(test||inspect)throw new Exception("检查模式只读");
 store.Update(json.ConvertToType<string[]>(msg.data));break;
 case "board":
 if(test||inspect)throw new Exception("测试模式禁止改动");
 var request=json.ConvertToType<BoardRequest>(msg.data);

 var operation=board=new Board(hid,text=>Dispatcher.Invoke<bool>(()=>
  MessageBox.Show(this,text,"确认处理旧板载宏",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)==MessageBoxResult.Yes));
 try{var textResult=await Task.Run(()=>operation.Run(request));value=new{message=textResult,mapping=operation.Mapping.Select(x=>(int)x).ToArray()};}finally{board=null;}
 break;
 case "open":hid.Open();break;
 case "close":hid.Dispose();break;
 case "send":await hid.Send(json.ConvertToType<byte[]>(msg.data),test);break;
 case "load":
 if(File.Exists(path)){var a=json.Deserialize<Library>(File.ReadAllText(path));a.Check();value=a;}
 else{var legacy=Path.Combine(root,"本地宏.json");if(File.Exists(legacy))value=json.Deserialize<Step[][]>(File.ReadAllText(legacy));}
 break;

 case "save":
 var lib=json.ConvertToType<Library>(msg.data);lib.Check();
 if(test||inspect)throw new Exception("测试模式禁止改动");
 File.WriteAllText(path+".tmp",json.Serialize(lib));
 if(File.Exists(path))File.Replace(path+".tmp",path,null);else File.Move(path+".tmp",path);
 break;



 default:throw new Exception("未知操作");
 }
 Post(new{id=id,value=value});
 }catch(Exception ex){Post(new{id=id,error=ex.Message});}
 };
 if(test)core.NavigationCompleted+=async(o,e)=>{
 if(closingUI||checkStarted||!e.IsSuccess||core.Source!=home)return;checkStarted=true;
 try{
 await Task.Delay(350);if(closingUI)return;
 var first=await core.ExecuteScriptAsync("document.querySelector('[data-group=restore]').click();document.querySelector('#openMacro').click();document.querySelectorAll('.bindLine').length");
 await Task.Delay(200);if(closingUI)return;await core.ExecuteScriptAsync("document.querySelector('dialog').close();document.querySelector('#connect').click()");
 for(int retry=0;retry<48;retry++){
  await Task.Delay(250);if(closingUI)return;
  if(await core.ExecuteScriptAsync("!busy && !!snapshot")=="true")break;
 }
 if(closingUI)return;
 var result=await core.ExecuteScriptAsync("[document.querySelector('#status').innerText,document.querySelector('#sensor').innerText,document.querySelector('#access').textContent,document.querySelector('#log').textContent.slice(-160),document.querySelector('#connection').textContent]");
 Fail(first+" "+result);
 }catch(Exception ex){Fail(ex.ToString());}
 };
 if(!test)core.NavigationCompleted+=async(o,e)=>{
 try{
 if(!e.IsSuccess||core.Source!=home)throw new Exception("本地界面加载失败");
 store.Accept(await core.ExecuteScriptAsync(store.ReadScript()));
 if(inspect){Fail("OK");return;}
 await core.ExecuteScriptAsync("void startConnection()");
 }catch(Exception ex){Fail(ex.Message);}
 };
 core.Navigate(home);
 }
 [STAThread]static void Main(string[] args){
 bool check=args.Contains("--check"),first;
 using(var mutex=new System.Threading.Mutex(true,"Local\\IncottTwoProDesktop"+check,out first)){
 if(!first){MessageBox.Show("客户端已在运行，请从任务栏打开。");return;}
 var client=new Client(check);try{new Application().Run(client);}finally{if(client.store!=null)client.store.Cleanup();}
 }}
}
