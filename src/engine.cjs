'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {StringDecoder} = require('node:string_decoder');

const defaults = Object.freeze({black:0, freeze:1.2, silence:0.6, db:-45,
  quiet:-26, loud:-12, peak:-1, size:'any', rate:'any', codec:'any', audio:true});
const extensions = ['mp4','mov','mkv','m4v','webm','avi','flv','ts','mts','m2ts','mpg','mpeg','wmv','mxf','3gp','ogv','vob'];
const children = new Set();
const bounds = {black:[0,30],freeze:[0.1,120],silence:[0.05,120],db:[-90,-5],quiet:[-65,-1],loud:[-60,0],peak:[-30,6]};
function settings(opts={}) {
  const s={...defaults};
  for(const [key,[lo,hi]] of Object.entries(bounds)){
    const v=opts[key] ?? s[key];
    if (!Number.isFinite(v)||v<lo||v>hi) throw Error('Invalid threshold: '+key);
    s[key]=v;
  }
  if(s.quiet>=s.loud) throw Error('Invalid loudness interval');
  for(const [key,rule] of Object.entries({size:/^\d{2,5}x\d{2,5}$/,rate:/^\d{1,3}(\.\d{1,3})?$/,codec:/^(h264|hevc|vp9|av1|prores)$/})){
    if (rule.test(opts[key])) s[key]=String(opts[key]);
  }
  s.audio=opts.audio!==false;
  return s;
}
function locate(dir) {
  const dirs=[dir,process.env.FRAMEGUARD_FFMPEG_DIR,...(process.env.PATH||'').split(path.delimiter)];
  const bin={};
  for(const name of ['ffprobe','ffmpeg']){
    const exe=name+(process.platform==='win32'?'.exe':'');
    for(const candidate of dirs){
      if(!candidate || !path.isAbsolute(candidate)) continue;
      const file=path.join(candidate,exe);
      if (fs.existsSync(file)){bin[name]=file;break;}
    }
  }
  return bin;
}
function run(exe,args,{signal,log,out,max=1<<23}={}){
  return new Promise((resolve,reject)=>{
    if (!exe) return reject(Error('FFmpeg / FFprobe not found'));
    if (signal?.aborted) return reject(Error('Stopped'));
    const cp=spawn(exe,args,{windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']});
    children.add(cp);
    let output='',tail='',err=null;
    const stop=()=>cp.kill();
    signal?.addEventListener('abort',stop,{once:true});
    function lines(stream,fn){
      const d=new StringDecoder('utf8');let buf='';
      stream.on('data',chunk=>{
        const parts=(buf+d.write(chunk)).split(/\r?\n|\r/);
        buf=parts.pop().slice(-8192);
        for (const line of parts) fn(line);
      });
      stream.once('end',()=>{if (buf) fn(buf+d.end());});
    }
    if (out) lines(cp.stdout,out);
    else cp.stdout.setEncoding('utf8').on('data',s=>{
      output+=s;
      if(output.length>max){err=Error('Metadata too large');stop();}
    });
    lines(cp.stderr,s=>{if(log) log(s);if(!s.includes('FTPK:')) tail=(tail+s+'\n').slice(-3500);});
    cp.on('error',e=>err=e);
    cp.on('close',code=>{
      children.delete(cp);
      signal?.removeEventListener('abort',stop);
      if (signal?.aborted) return reject(Error('Stopped'));
      if (err) return reject(err);
      if (code!==0) {
        const useful=tail.split('\n').filter(l=>/invalid|error|failed|cannot|could not|no such|denied|not found|unsupported|unknown/i.test(l));
        return reject(Error(useful.slice(-4).join('\n')||tail.trim().slice(-400)||'FFmpeg exit '+code));
      }
      resolve(output);
    });
  });
}
const safeInput = ['-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,avi,flv,mpegts,mpeg,mxf,asf,ogg,rm,hevc,h264,ivf,m4v'];
function fps(str){ const [x,y]=String(str).split('/').map(Number);return x/(y||1)||0; }
async function probe(file,bin,signal) {
  const raw=await run(bin.ffprobe,['-v','error',...safeInput,'-show_format','-show_streams',
    '-of','json','-i',file],{signal});
  const {format:f,streams}=JSON.parse(raw);
  const v=streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  if(!v||!v.width||!v.height) throw Error('No decodable video stream');
  const audio=streams.filter(s=>s.codec_type==='audio');
  const a=audio[0],rot=v.side_data_list?.find(i=>i.rotation)?.rotation||Number(v.tags?.rotate)||0;
  const flip=Math.abs(rot)%180===90;
  const duration=Number(f.duration)||Number(v.duration)||0;
  return {width:flip?v.height:v.width,height:flip?v.width:v.height,fps:fps(v.avg_frame_rate)||fps(v.r_frame_rate),
    codec:v.codec_name, pixel:v.pix_fmt, color:v.color_space||'',video:v.index,
    audio:a?.index??null,acodec:a?.codec_name||'',channels:a?.channels||0,tracks:audio.length,
    hz:Number(a?.sample_rate)||0,container:path.extname(file).slice(1).toUpperCase(),duration,
    videoEnd:Number(v.duration)?Number(v.duration)+(Number(v.start_time||0)-Number(f.start_time||0)):duration,
    size:Number(f.size)||0,bitrate:Number(f.bit_rate)||0};
}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const round=n=>Math.round(n*1000)/1000;
// One decoder pass provides thumbnails, audio envelope and event boundaries.
function analyzer(meta,cfg) {
  let freeze=null,mute=null,integrated=null,truePeak=null,peakTime=0,high=-Infinity;
  const marks=[],wave=Array(540).fill(null),fd=1/(meta.fps||25);
  function mark(type,a=0,b=0,value='',expected='') {
    if(!Number.isFinite(a)||!Number.isFinite(b)) return;
    const limit=meta.duration||Infinity;
    a=clamp(a,0,limit);b=clamp(b,a,limit);
    marks.push({type,start:round(a),end:round(b),value,expected,reviewed:false});
  }
  function line(s) {
    let m;
    if(s.includes('FTPK:')){
      m=s.match(/\bt:\s*([\d.]+).*?FTPK:\s*(.*?)\s*dBFS/);
      if(m){
        const level=Math.max(...m[2].trim().split(/\s+/).map(v=>Number.isFinite(Number(v))?Number(v):-100));
        const t=Math.max(0,+m[1]-.10),i=clamp(Math.floor(t*wave.length/(meta.duration||1)),0,wave.length-1);
        wave[i]=Math.max(wave[i]??-100,level);
        if(level>high){high=level;peakTime=t;}
      }
    } else if((m=s.match(/black_start:([\d.e+-]+)\s+black_end:([\d.e+-]+)/))){
      const a=+m[1];let b=+m[2];
      // Containers without a video duration may include an AAC padding tail.
      const tail=meta.videoEnd-b;
      if(tail>=fd*.8 && tail<=fd*1.2+(meta.hz?1024/meta.hz:0)) b=meta.videoEnd;
      if(b-a+.00001>=cfg.black) mark('black',a,b);
    } else if ((m=s.match(/lavfi.freezedetect.freeze_start:\s*([\d.e+-]+)/))) freeze=+m[1];
    else if ((m=s.match(/lavfi.freezedetect.freeze_end:\s*([\d.e+-]+)/))&&freeze!==null){
      mark('freeze',freeze,+m[1]);freeze=null;
    } else if((m=s.match(/silence_start:\s*([\d.e+-]+)/))) mute=+m[1];
    else if((m=s.match(/silence_end:\s*([\d.e+-]+)/))&&mute!==null){
      mark('silence',mute,+m[1]);mute=null;
    } else if((m=s.match(/^\s*I:\s*([-\d.]+) LUFS/))) integrated=+m[1];
    else if((m=s.match(/^\s*Peak:\s*(\S+) dBFS/))) truePeak=m[1]==='-inf'?'-∞':+m[1];
  }
  function result() {
    const dur=meta.duration;
    if(freeze!==null)mark('freeze',freeze,meta.videoEnd||dur);
    if(mute!==null)mark('silence',mute,dur);
    if(meta.audio===null){
      if(cfg.audio)mark('noaudio');
    } else {
      if(integrated===null || truePeak===null) mark('unmeasured');
      if (integrated!==null && integrated>-70 && (integrated<cfg.quiet||integrated>cfg.loud))
        mark('loudness',0,0,integrated+' LUFS',cfg.quiet+' ~ '+cfg.loud+' LUFS');
      if(typeof truePeak==='number'&&truePeak>=cfg.peak)mark('peak',peakTime,peakTime+.1,truePeak+' dBTP','< '+cfg.peak+' dBTP');
    }
    const dims=meta.width+'x'+meta.height;
    if(cfg.size!=='any'&&dims!==cfg.size)mark('resolution',0,0,dims,cfg.size);
    if(cfg.rate!=='any'&&Math.abs(meta.fps-Number(cfg.rate))>.005)mark('fps',0,0,round(meta.fps)+' fps',cfg.rate+' fps');
    if(cfg.codec!=='any'&&meta.codec!==cfg.codec)mark('codec',0,0,meta.codec,cfg.codec);
    const blacks=marks.filter(m=>m.type==='black');
    let j=0;
    const issues=marks.sort((a,b)=>a.start-b.start).filter(m=>{
      if(m.type!=='freeze')return true;
      while(j<blacks.length&&blacks[j].end<m.start) j++;
      return !blacks[j]||blacks[j].start>m.start+fd||blacks[j].end<m.end-fd;
    });
    return {meta,issues,integrated,truePeak,wave,config:cfg};
  }
  return {line,result};
}
async function inspect(file,bin,tmp,options={},events={},signal){
  const cfg=settings(options);
  const meta=await probe(file,bin,signal);
  events.meta?.(meta);
  const a=analyzer(meta,cfg);
  const span=Math.max(0.02,(meta.duration||3600)/24);
  const vf='blackdetect=d=0:pic_th=0.98:pix_th=0.1,freezedetect=n=-60dB:d='+cfg.freeze+
    ",select='lt(selected_n,24)*gte(t+0.00001,selected_n*"+span.toFixed(6)+")',scale=192:108:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=192:108:(ow-iw)/2:(oh-ih)/2,setsar=1";
  fs.mkdirSync(tmp,{recursive:true});
  const args=['-hide_banner','-nostats','-nostdin','-xerror','-loglevel','info','-progress','pipe:1',
    '-filter_threads','3','-threads','4',...safeInput,'-i',file,'-map','0:'+meta.video,'-vf',vf,
    '-threads:v','1','-c:v','mjpeg','-q:v','4','-fps_mode','vfr','-f','image2',path.join(tmp,'%03d.jpg')];
  if(meta.audio!==null) args.push('-map','0:'+meta.audio,'-af','silencedetect=n='+cfg.db+'dB:d='+cfg.silence+
    ',ebur128=peak=true:framelog=info','-f','null','-');
  let position=0;
  await run(bin.ffmpeg,args,{signal,log:a.line,out:line=>{
    if(!line.startsWith('out_time_us='))return;
    const t=Number(line.slice(12))/1e6;
    if(t>position){position=t;events.progress?.(clamp(t/(meta.duration||Infinity),0,.995));}
  }});
  const thumbs=fs.readdirSync(tmp).filter(s=>/^\d+\.jpg$/.test(s)).sort();
  if(!thumbs.length) throw Error('No video frames decoded');
  if(!meta.duration)meta.duration=position;
  if(!meta.duration)throw Error('Unknown duration');
  const result=a.result();
  result.thumbs=thumbs;
  return result;
}
async function proxy(file,meta,time,out,bin,signal) {
  const start=Math.max(0,Math.min(time,meta.duration)-2);
  const args=['-hide_banner','-v','error','-nostdin','-threads','4',...safeInput,'-ss',String(start),'-i',file,
    '-t','12','-map','0:'+meta.video,'-vf',"scale='min(1280,iw)':-2:force_divisible_by=2,pad=ceil(iw/2)*2:ceil(ih/2)*2",
    '-c:v','libx264','-preset','veryfast','-threads:v','4','-pix_fmt','yuv420p','-crf','18'];
  if(meta.audio!==null)args.push('-map','0:'+meta.audio,'-c:a','aac','-ac','2');
  await run(bin.ffmpeg,[...args,'-movflags','+faststart',out],{signal});
  return start;
}
module.exports={defaults,extensions,settings,inspect,analyzer,run,probe,proxy,locate,killAll:()=>{for(const cp of children)cp.kill();}};
