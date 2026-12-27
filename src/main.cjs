'use strict';
const {app,BrowserWindow,dialog,protocol,ipcMain,Menu} = require('electron');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const {randomUUID:uuid}=require('node:crypto');
const {Readable}=require('node:stream');
const {pathToFileURL}=require('node:url');
const engine=require('./engine.cjs');
const {render}=require('./report.cjs');
const root=path.resolve(__dirname,'..');
const ui=pathToFileURL(path.join(root,'ui','index.html')).href;
const demo=path.join(root,'assets','Stillwater.mp4');
const bootstrap=require('./bootstrap.cjs');
const toolsDir=path.join(root,bootstrap.folder,'bin');
const bin=engine.locate(fs.existsSync(toolsDir)?toolsDir:path.join(root,'bin'));
const media=new Map();
const ext=new Set(engine.extensions.map(e=>'.'+e));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'FrameGuard-'));
let win, pending=[], active, previewJob, busy=false, closing=false;
let locale='zh', cfg=engine.defaults;
app.setName('FrameGuard');
app.setAppUserModelId('FrameGuard.Desktop');
app.commandLine.appendSwitch('disable-background-networking');
protocol.registerSchemesAsPrivileged([{scheme:'fg',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
function allowed(file){return ext.has(path.extname(file).toLowerCase());}
function emit(type,payload){
  if(!closing&&win&&!win.isDestroyed())win.webContents.send('event',type,payload);
}
function info(item) {
  const {file,dir,proxy,...rest}=item;
  return {...rest,src:'fg://clip/'+item.id,poster:item.thumbs?.length?'fg://thumb/'+item.id+'/'+item.thumbs[0]+'?'+item.generation:null};
}
function sync(){emit('queue',{items:[...media.values()].map(info),busy});}
function change(item){if(media.has(item.id)) emit('change',info(item));}
function halted(){pending=[];active?.abort();previewJob?.abort();}
function removeItem(id){
  const item=media.get(id);
  if(!item)return;
  media.delete(id);
  if(item.dir) fs.rm(item.dir,{recursive:true,force:true},()=>{});
}
function start(ids,settings) {
  const options=engine.settings(settings);
  for (const id of ids) {
    const item=media.get(id);
    if(!item||['running','queued'].includes(item.status))continue;
    Object.assign(item,{status:'queued',progress:0,error:'',issues:[],thumbs:[],meta:null,wave:[],integrated:null,truePeak:null,config:options});
    pending.push(id);
  }
  cfg=options;
  if(!busy) void drain(); else sync();
}
async function drain(){
  busy=true;sync();
  while(pending.length){
    const id=pending.shift(),item=media.get(id);
    if(!item)continue;
    active=new AbortController();
    item.status='running';
    item.generation=uuid();
    const prev=item.dir;
    item.dir=path.join(tmp,item.generation);
    Object.assign(item,{thumbs:[],wave:[],integrated:null,truePeak:null,proxy:null,meta:null});
    change(item);
    if(prev)fs.rm(prev,{recursive:true,force:true},()=>{});
    try{
      const result=await engine.inspect(item.file,bin,item.dir,item.config,{
        meta:m=>{item.meta=m;change(item);},
        progress:value=>{item.progress=value;emit('progress',{id,value});}
      },active.signal);
      Object.assign(item,result,{status:'done',progress:1});
    }catch(e){
      item.status=active.signal.aborted?'stopped':'error';
      item.error=active.signal.aborted?'':String(e.message).split(item.file).join(item.name).split(tmp).join('[temp]').slice(0,600);
    }
    active=null;change(item);
  }
  busy=false;sync();
}
function stop(){
  halted();
  for(const item of media.values())if(item.status==='queued')item.status='stopped';
  sync();
}
async function gather(paths) {
  const files=[],dirs=[],known=new Set([...media.values()].filter(x=>!x.demo).map(x=>x.file.toLowerCase()));
  let skipped=0,seen=0;
  for (const f of paths) {
    if(typeof f!=='string'||!path.isAbsolute(f)||f.startsWith('\\\\')){skipped++;continue;}
    try{
      const stat=await fs.promises.lstat(f);
      if(stat.isDirectory()&&!stat.isSymbolicLink())dirs.push(f);
      else if(stat.isFile()&&allowed(f)) files.push(f);
      else skipped++;
    }catch{skipped++;}
  }
  while(dirs.length&&files.length<500&&seen++<2500){
    const dir=dirs.shift();
    try{
      for(const ent of await fs.promises.readdir(dir,{withFileTypes:true})){
        if(ent.isSymbolicLink())continue;
        const f=path.join(dir,ent.name);
        if(ent.isDirectory())dirs.push(f);
        if(ent.isFile()&&allowed(f))files.push(f);
      }
    }catch{skipped++;}
  }
  const fresh=files.filter(f=>{const key=f.toLowerCase();if(known.has(key))return false;known.add(key);return true;});
  return {fresh:fresh.slice(0,500),skipped,truncated:dirs.length>0||fresh.length>500};
}
async function add(paths,isDemo=false,settings=cfg) {
  const {fresh,truncated,skipped}=await gather(paths);
  if(!fresh.length){emit('notice',skipped?'badFiles':'noNew');return 0;}
  if(truncated||skipped)emit('notice',truncated?'limited':'skipped');
  const ids=[];
  if(!isDemo)for(const item of media.values()){
    if(item.demo){if(item.status==='running')active?.abort();removeItem(item.id);}
  }
  for(const file of fresh){
    if([...media.values()].some(m=>m.file.toLowerCase()===file.toLowerCase()))continue;
    const id=uuid();
    media.set(id,{id,file,name:path.basename(file),demo:isDemo,issues:[],status:'new',progress:0,thumbs:[]});
    ids.push(id);
  }
  start(ids,settings);
  return ids.length;
}
async function showPicker(kind) {
  const folder=kind==='folder';
  const answer=await dialog.showOpenDialog(win,{
    title:locale==='zh'?(folder?'添加视频文件夹':'添加视频'):(folder?'Add folder':'Add videos'),
    properties:folder?['openDirectory']:['openFile','multiSelections'],
    filters:folder?[]:[{name:'Video',extensions:engine.extensions}]});
  if(!answer.canceled)return add(answer.filePaths);
}
async function exportFiles(format){
  if(!['html','csv'].includes(format))throw Error('Unknown format');
  const list=[...media.values()].filter(x=>['done','error','stopped'].includes(x.status));
  if(!list.length||busy)return false;
  const data=render(list,format,locale);
  const answer=await dialog.showSaveDialog(win,{
    title:locale==='zh'?'保存质检报告':'Save report',
    defaultPath:path.join(app.getPath('documents'),'FrameGuard-'+new Date().toISOString().replace(/[-:T]/g,'').slice(0,14)+'.'+format),
    filters:[{name:format.toUpperCase(),extensions:[format]}],properties:['showOverwriteConfirmation']});
  if(answer.canceled)return false;
  const target=answer.filePath;
  if(path.extname(target).toLowerCase()!=='.'+format)throw Error('Invalid file extension');
  if(list.some(m=>m.file.toLowerCase()===target.toLowerCase()))throw Error('Source files protected');
  await fs.promises.writeFile(target,data,'utf8');
  return true;
}
async function makePreview({id,time}){
  const item=media.get(id);
  if(!item?.meta || !Number.isFinite(time))return null;
  previewJob?.abort();
  const task=previewJob=new AbortController();
  const key=uuid()+'.mp4',file=path.join(item.dir,key);
  const gen=item.generation;
  try{
    fs.mkdirSync(item.dir,{recursive:true});
    const offset=await engine.proxy(item.file,item.meta,Math.max(0,time),file,bin,task.signal);
    if(task.signal.aborted||item.generation!==gen||!media.has(id))return null;
    const old=item.proxy;
    item.proxy={key,file};
    if(old)fs.rm(old.file,{force:true},()=>{});
    return {src:'fg://proxy/'+id+'/'+key,offset};
  }catch(e){if(task.signal.aborted)return null;throw e;}
}
function mediaResponse(req){
  const url=new URL(req.url),[id,key]=url.pathname.slice(1).split('/');
  const item=media.get(id);
  if(!item)return new Response(null,{status:404});
  let file;
  if(url.host==='clip')file=item.file;
  if(url.host==='thumb'&&item.thumbs.includes(key))file=path.join(item.dir,key);
  if(url.host==='proxy'&&item.proxy&&item.proxy.key===key)file=item.proxy.file;
  if(!file)return new Response(null,{status:404});
  try{
    const {size}=fs.statSync(file);
    if(!size)return new Response(null,{status:404});
    const type=({'.webm':'video/webm','.mkv':'video/x-matroska','.jpg':'image/jpeg'})[path.extname(file).toLowerCase()]||'video/mp4';
    const headers={'Accept-Ranges':'bytes','Cache-Control':'no-store','Content-Type':type};
    let start=0,end=size-1,status=200;
    const range=req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
    if(range){
      if(!range[1])start=Math.max(0,size-Number(range[2]));
      else {start=Number(range[1]);if(range[2])end=Math.min(end,Number(range[2]));}
      if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
      status=206;
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    }
    headers['Content-Length']=String(end-start+1);
    let body=null;
    if(req.method!=='HEAD'){
      const stream=fs.createReadStream(file,{start,end});
      body=Readable.toWeb(stream,{strategy:{highWaterMark:524288,size:chunk=>chunk.byteLength}});
    }
    return new Response(body,{status,headers});
  }catch{return new Response(null,{status:404});}
}
function listen(){
  ipcMain.handle('fg',async(event,type,data)=>{
    if(event.senderFrame?.url!==ui)throw Error('Origin rejected');
    switch(type){
      case 'init':{
        locale=data.lang==='en'?'en':'zh';
        cfg=engine.settings(data.settings);
        const input=process.argv.slice(app.isPackaged?1:2).filter(a=>!a.startsWith('-')&&allowed(a)).map(a=>path.resolve(a));
        if(!media.size)await add(input.length?input:[demo],!input.length,cfg);else sync();
        return {ready:!!(bin.ffprobe&&bin.ffmpeg),defaults:engine.defaults,version:app.getVersion()};
      }
      case 'prefs':locale=data.lang==='en'?'en':'zh';cfg=engine.settings(data.settings);return true;
      case 'pick':return showPicker(data);
      case 'import':return add(data);
      case 'demo':if(!busy&&!media.size)return add([demo],true); break;
      case 'run':if(!busy)start(data.ids,data.settings);break;
      case 'stop':stop();break;
      case 'remove':if(!busy){removeItem(data);sync();}break;
      case 'clear':if(!busy){for(const id of media.keys())removeItem(id);sync();}break;
      case 'review':{
        const m=media.get(data.id),issue=m?.issues[data.index];
        if(issue&&m.status==='done'){issue.reviewed=!!data.reviewed;change(m);}break;
      }
      case 'proxy':return makePreview(data);
      case 'save':return exportFiles(data);
      default:throw Error('Unknown action');
    }
  });
}
app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null);
  protocol.handle('fg',mediaResponse);
  listen();
  win=new BrowserWindow({width:1440,height:900,minWidth:1050,minHeight:670,
    backgroundColor:'#111317',title:'FrameGuard',icon:path.join(root,'assets','mark.png'),
    titleBarStyle:'hidden',titleBarOverlay:{color:'#16191f',symbolColor:'#b7c0ce',height:54},
    show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,
      contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((wc,permission,cb)=>cb(permission==='fullscreen' && wc===win.webContents && wc.getURL()===ui));
  if(app.isPackaged&&(!bin.ffmpeg||!bin.ffprobe)){
    const setupURL=path.join(root,'ui','setup.html');
    await win.loadFile(setupURL);
    win.show();
    const ready=await bootstrap.setup(win,root);
    if(!ready||win.isDestroyed())return app.quit();
    Object.assign(bin,engine.locate(ready));
  }else win.once('ready-to-show',()=>win.show());
  win.loadFile(path.join(root,'ui','index.html'));
});
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{closing=true;halted();engine.killAll();});
app.on('quit',()=>{
  try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:120});}catch{}
});
