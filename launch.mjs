import {execFileSync,spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as pause} from 'node:timers/promises';
import {bundle} from './bundle.mjs';
import {pathToFileURL} from 'node:url';

function powershell(code){
  return execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    "[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false);$ErrorActionPreference='Stop';"+code],
    {encoding:'utf8',timeout:15000,windowsHide:true}).trim();
}
function processes(){
  const result=powershell(String.raw`
    $apps=Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe' OR Name='Codex.exe'"
    foreach($app in $apps){
      if($app.CommandLine -match '--type='){continue}
      if($app.Name -eq 'Codex.exe' -and $app.ExecutablePath -notmatch '\\(app|Codex)\\Codex\.exe$'){continue}
      $port=0
      if($app.CommandLine -match '--remote-debugging-port[= ](\d+)'){
        $candidate=[int]$Matches[1]
        $listeners=@(Get-NetTCPConnection -State Listen -OwningProcess $app.ProcessId -ErrorAction SilentlyContinue | Where-Object LocalPort -eq $candidate)
        if($listeners.Count -eq 1 -and $listeners[0].LocalAddress -eq '127.0.0.1'){$port=$candidate}
      }
      Write-Output "$($app.ProcessId),$port"
    }`);
  return result?result.split(/\r?\n/).map(line=>Number(line.split(',')[1])):[];
}
function executable(){
  const alias=join(process.env.LOCALAPPDATA,'Microsoft','WindowsApps','chatgpt-desktop.exe');
  if(existsSync(alias))return alias;
  const paths=powershell(String.raw`
    Get-AppxPackage | Where-Object {$_.Name -match '^OpenAI\.(Codex|ChatGPT)'} | ForEach-Object {
      $pkg=$_
      (Get-AppxPackageManifest -Package $pkg.PackageFullName).Package.Applications.Application | ForEach-Object {
        if($_.Executable -match '(^|[\\/])(ChatGPT|Codex)\.exe$'){Join-Path $pkg.InstallLocation $_.Executable}
      }
    }`).split(/\r?\n/);
  paths.push(join(process.env.LOCALAPPDATA,'Programs','Codex','Codex.exe'));
  const exe=paths.find(p=>p&&existsSync(p));
  if(!exe)throw Error('未找到桌面应用，请检查 chatgpt-desktop.exe 应用执行别名。');
  return exe;
}
async function freePort(){
  const s=createServer();
  await new Promise((ok,no)=>s.once('error',no).listen(0,'127.0.0.1',ok));
  const port=s.address().port;await new Promise(ok=>s.close(ok));return port;
}
export function validPage(t,port){
  try{
    const url=new URL(t.url), ws=new URL(t.webSocketDebuggerUrl);
    return t.type==='page'&&url.protocol==='app:'&&url.host==='-'&&url.pathname==='/index.html'&&!url.username&&!url.password&&!url.hash&&
      ['','?desktopSwitch=1','?restoreLastRoute=1','?restoreLastRoute=on-focus'].includes(url.search)&&
      ws.origin==='ws://127.0.0.1:'+port&&!ws.username&&!ws.password&&ws.pathname==='/devtools/page/'+t.id;
  }catch{return false;}
}
export function evaluate(address,expression){
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket(address);
    const finish=(err,value)=>{clearTimeout(timeout);ws.close();err?reject(err):resolve(value);};
    const timeout=setTimeout(()=>finish(Error('CDP 响应超时')),15000);
    ws.onopen=()=>ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
    ws.onerror=()=>finish(Error('CDP 连接被拒绝，请检查客户端是否允许本地调试。'));
    ws.onclose=()=>{clearTimeout(timeout);reject(Error('CDP 已断开'));};
    ws.onmessage=e=>{
      try{
        const msg=JSON.parse(e.data);
        if(msg.id!==1)return;
        if(msg.error||msg.result?.exceptionDetails)throw Error(msg.error?.message||msg.result.exceptionDetails.text);
        finish(null,msg.result.result.value);
      }catch(err){finish(err);}
    };
  });
}
async function main(){
  if(process.platform!=='win32'||!globalThis.WebSocket)throw Error('请使用 Windows 和 Node.js 22.4+，建议 Node 24 或 26。');
  const remove=process.argv.includes('--remove');
  const ports=processes();
  let port=ports.find(Boolean);
  if(ports.filter(Boolean).length>1)throw Error('检测到多个调试进程，无法唯一定位。');
  if(!port){
    if(remove||ports.length)throw Error('没有可连接的本地调试端口。不会自动结束任务。请保存工作、完全退出桌面端及托盘后再启动。');
    const exe=executable();
    port=await freePort();
    console.log('启动桌面端…');
    const child=spawn(exe,['--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--remote-allow-origins=http://127.0.0.1:'+port],{detached:true,stdio:'ignore'});
    await new Promise((ok,no)=>child.once('spawn',ok).once('error',no));child.unref();
  }else console.log('连接已运行的桌面端…');
  const expr=remove?"(()=>{window[Symbol.for('gms.desktop.sandbox.v1')]?.dispose();return 'removed'})()":await bundle();
  for(let i=0;i<40;i++){
    let targets;
    try{targets=await (await fetch('http://127.0.0.1:'+port+'/json/list',{redirect:'error',signal:AbortSignal.timeout(1300)})).json();}catch{}
    const pages=Array.isArray(targets)?targets.filter(t=>validPage(t,port)):[];
    if(pages.length&&processes().includes(port)){
      let count=0;
      for(const page of pages){
        const guard="location.protocol==='app:'&&location.host==='-'&&location.pathname==='/index.html'&&document.body";
        const result=await evaluate(page.webSocketDebuggerUrl,guard+'?('+expr+'):null');
        if(result===(remove?'removed':'installed'))count++;
      }
      if(count&&!remove){
        console.log('Galaxy 1.1.1 已连接。请在 20 秒内进入 Codex，关闭原菜单并点击模型按钮。');
        const seen=new Map();
        for(let n=0;n<21;n++){
          for(const [index,page] of pages.entries()){
            const msg=await evaluate(page.webSocketDebuggerUrl,"window[Symbol.for('gms.desktop.sandbox.v1')]?.status?.()").catch(()=>null) || '窗口已重载或连接断开，请重新运行启动器';
            if(seen.get(index)!==msg){console.log('[窗口 '+(index+1)+'] '+msg);seen.set(index,msg);}
          }
          if(n<20)await pause(1000);
        }
        console.log('诊断结束。关闭此窗口不影响面板。Shift + 点击使用官方菜单。');return;
      }
      if(count){console.log('已移除面板，完全退出应用后调试端口关闭。');return;}
    }
    await pause(650);
  }
  throw Error('未找到兼容窗口或无法验证端口归属。请检查版本、执行别名和调试参数。');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
