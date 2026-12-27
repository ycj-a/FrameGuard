'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {Readable,Transform}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const {execFile}=require('node:child_process');
const exec=require('node:util').promisify(execFile);
const folder='ffmpeg-9.1-essentials_build';
const link='https://github.com/GyanD/codexffmpeg/releases/download/9.1/'+folder+'.zip';
const digest='b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd';
const size=119467219;
async function prepare(dir,source,onProgress){
  const stage=await fs.promises.mkdtemp(path.join(dir,'.tools-'));
  try{
    const archive=path.join(stage,'bundle.zip');
    const hash=createHash('sha256');let total=0;
    const meter=new Transform({transform(chunk,enc,next){
      total+=chunk.length;
      if(total>size)return next(Error('Unexpected archive size'));
      hash.update(chunk);onProgress(total/size);
      next(null,chunk);
    }});
    await pipeline(source,meter,fs.createWriteStream(archive));
    if(hash.digest('hex')!==digest)throw Error('SHA-256 mismatch');
    const tar=path.join(process.env.SystemRoot,'System32','tar.exe');
    await exec(tar,['-xf',archive,'-C',stage,folder+'/bin/ffmpeg.exe',folder+'/bin/ffprobe.exe'],{windowsHide:true});
    const target=path.join(dir,folder);
    await fs.promises.rename(path.join(stage,folder),target);
    return path.join(target,'bin');
  }finally{await fs.promises.rm(stage,{recursive:true,force:true}).catch(()=>{});}
}
async function setup(win,dir){
  const {dialog,net,app}=require('electron');
  const zh=app.getLocale().startsWith('zh');
  const choose=(a,b)=>zh?a:b;
  const title='FrameGuard · FFmpeg';
  let error='';
  while(!win.isDestroyed()){
    const {response}=await dialog.showMessageBox(win,{type:'question',title,
      message:choose('准备视频检测工具','Set up local video tools'),
      detail:error+choose('需要 FFmpeg 和 FFprobe。可从 GitHub 下载 Gyan 的 9.1 Essentials 压缩包（114 MiB），或选择同一版本 ZIP。校验后只解压到本软件目录，之后可离线使用。','Download Gyan’s FFmpeg 9.1 Essentials ZIP from GitHub (114 MiB) or select that exact ZIP. Verified tools stay in this portable folder. Scanning works offline.'),
      buttons:[choose('下载并校验','Download & verify'),choose('选择 ZIP','Select ZIP'),choose('退出','Quit')],cancelId:2});
    if(response===2)return null;
    try{
      let source;
      if(response===1){
        const r=await dialog.showOpenDialog(win,{filters:[{name:folder,extensions:['zip']}],properties:['openFile']});
        if(r.canceled)continue;
        source=fs.createReadStream(r.filePaths[0]);
      }else{
        const resp=await net.fetch(link,{credentials:'omit',signal:AbortSignal.timeout(3600000)});
        if(!resp.ok)throw Error('HTTP '+resp.status);
        source=Readable.fromWeb(resp.body);
      }
      return await prepare(dir,source,p=>{
        if(!win.isDestroyed()){win.setProgressBar(p);win.webContents.send('event','setup',Math.floor(p*100));win.setTitle(title+'  '+Math.floor(p*100)+'%');}
      });
    }catch(e){error=String(e.message).slice(0,180)+'\n\n';}
    finally{if(!win.isDestroyed()){win.setProgressBar(-1);win.setTitle('FrameGuard');}}
  }
}
module.exports={folder,prepare,setup};
