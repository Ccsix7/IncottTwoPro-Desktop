using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.Threading;

class ProfileStore {
 readonly JavaScriptSerializer json=new JavaScriptSerializer();
 readonly string file;
 readonly string scratch;
 public readonly string Folder;
 public readonly bool Import;
 public Process Browser;
 public static readonly string[] Keys={"ui-motion","incott.0207.backups.v1","incott.0207.light.previous.0","incott.0207.light.previous.1","incott.0207.light.previous.2","incott.0207.light.previous.3"};
 Dictionary<string,string> data=new Dictionary<string,string>();
 public ProfileStore(string root,bool check){
  string baseDir=Path.Combine(root,check?"test-data":"客户端数据");
  Directory.CreateDirectory(baseDir);
  file=Path.Combine(baseDir,"设置.json");
  Import=!File.Exists(file)&&Directory.Exists(Path.Combine(baseDir,"EBWebView","Default","Local Storage"));
  if(Import){Folder=baseDir;return;}
  if(File.Exists(file)){
   data=json.Deserialize<Dictionary<string,string>>(File.ReadAllText(file));
   if(data==null||data.Keys.Except(Keys).Any())throw new Exception("无法读取客户端设置，请检查设置.json");
  }
  scratch=Path.Combine(baseDir,"WebView-"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(scratch);Folder=scratch;
 }
 public string InitScript(){
  return "if(location.href==='https://incott.local/index.html'){for(const [k,v] of Object.entries("+json.Serialize(data)+"))localStorage.setItem(k,v)}";
 }
 public string ReadScript(){
  return "Object.fromEntries("+json.Serialize(Keys)+".filter(k=>localStorage.getItem(k)!==null).map(k=>[k,localStorage.getItem(k)]))";
 }
 public void Accept(string snapshot){
  var imported=json.Deserialize<Dictionary<string,string>>(snapshot);
  if(imported==null||imported.Keys.Except(Keys).Any())throw new Exception("读取旧设置失败");
  if(Import)Commit(imported);
  else if(imported.Count!=data.Count||data.Any(x=>!imported.ContainsKey(x.Key)||imported[x.Key]!=x.Value))throw new Exception("设置载入校验失败");
 }
 public void Update(string[] entry){
  if(entry.Length!=2||!Keys.Contains(entry[0])||entry[1]==null)throw new Exception("未知设置");
  var next=new Dictionary<string,string>(data);next[entry[0]]=entry[1];Commit(next);
 }
 void Commit(Dictionary<string,string> next){
  var text=json.Serialize(next);var temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
  File.WriteAllText(temp,text);
  if(File.ReadAllText(temp)!=text)throw new IOException("设置写入校验失败");
  if(File.Exists(file))File.Replace(temp,file,null);else File.Move(temp,file);
  data=next;
 }
 public void Cleanup(){
  if(scratch==null||Browser==null)return;
  try{
   if(!Browser.WaitForExit(18000))return;
   for(int i=0;i<8;i++){
    try{
     if(!Directory.Exists(scratch)||(File.GetAttributes(scratch)&FileAttributes.ReparsePoint)!=0)return;
     Directory.Delete(scratch,true);return;
    }catch(IOException){Thread.Sleep(150);}catch(UnauthorizedAccessException){Thread.Sleep(150);}
   }
  }catch(Exception ex){Debug.WriteLine(ex);}
  finally{Browser.Dispose();}
 }
}
