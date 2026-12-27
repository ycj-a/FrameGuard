'use strict';
const $=id=>document.getElementById(id), list=q=>Array.from(document.querySelectorAll(q));
const {time,level,criteria,metaRows,escape:esc}=Labels;
const video=$('video'),bridge=window.fg;
let lang=localStorage.getItem('lang')==='en'?'en':'zh',settings={},defaults={},files=[],busy=false,current=null,selected=-1,filter='all',received=false;
try{settings=JSON.parse(localStorage.getItem('settings')||'{}')||{};}catch{}
const t=k=>Labels.tr(lang,k), cur=()=>files.find(f=>f.id===current);
const colors={black:'#ffbd60',freeze:'#b59afb',silence:'#59bcff',peak:'#ff8791',loudness:'#ff8791'};
const shade=k=>colors[k]||'#ff9487';
const symbol=k=>({black:'black',freeze:'freeze',silence:'mute',peak:'sound',loudness:'sound',noaudio:'mute'})[k]||'error';
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const clock=(s,ms=true)=>time(s,ms).slice(s<3600?3:0);
const dot=k=>'<i class="legend-dot" style="--clr:'+shade(k)+'"></i>';
const issueTime=m=>m.end>m.start?clock(m.start)+' – '+clock(m.end):t('entire');
const isCustom=()=>Object.keys(defaults).some(k=>defaults[k]!==settings[k]);
const d=()=>cur()?.meta?.duration||0;
let timer;
function toast(str){
  clearTimeout(timer);$('toast').textContent=str;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,3800);
}
function fail(err){console.error(err);toast(t('failed')+' · '+String(err.message||err).slice(0,140));}
async function send(...args){try{return await bridge.send(...args);}catch(err){fail(err);}}
function hint(el,key){el.title=t(key);el.setAttribute('aria-label',t(key));}
function localize(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';
  list('[data-t]').forEach(el=>el.textContent=t(el.dataset.t));
  list('[data-hint]').forEach(el=>hint(el,el.dataset.hint));
  $('language').querySelector('span').textContent=lang==='zh'?'EN':'中文';
  $('volume').setAttribute('aria-label',lang==='zh'?'音量':'Volume');
  $('customDot').hidden=!isCustom();
  $('profile').textContent=t(isCustom()?'custom':'defaultMode');
  updatePlayback();
}
function savePrefs(){
  localStorage.setItem('lang',lang);localStorage.setItem('settings',JSON.stringify(settings));
  return send('prefs',{lang,settings});
}
function pickFile(id){
  if(current===id)return;
  current=id;selected=-1;filter='all';
  $('issues').scrollTop=0;$('detail').scrollTop=0;draw();
}
function fileRow(f){
  let label=t(f.status),state='';
  if(f.status==='done'){
    const open=f.issues.filter(m=>!m.reviewed).length;
    label=f.issues.length?(open?(lang==='zh'?open+' '+t('flagCount'):open+' '+(open===1?'flag':'flags')):t('checked')):t('ok');
    state=open?'warn':'good';
  }else if(f.status==='error')state='bad';
  else if(f.status==='running')label+=' '+Math.round(f.progress*100)+'%';
  const thumb=f.poster?'<img src="'+f.poster+'" draggable="false" alt="">':ico('film');
  return '<div class="file '+(f.id===current?'selected':'')+'" tabindex="0" role="button" data-id="'+f.id+'">'+
    '<div class="poster">'+thumb+(f.meta?'<span class="length">'+clock(f.meta.duration,false)+'</span>':'')+'</div>'+
    '<div class="file-text"><strong class="file-name" title="'+esc(f.name)+'">'+esc(f.name)+'</strong><span class="file-state '+state+'"><span class="dot"></span><span>'+esc(label)+'</span></span></div>'+
    (!busy?'<button class="icon remove" title="'+t('remove')+'" aria-label="'+t('remove')+'">'+ico('x')+'</button>':'')+
    (f.status==='running'?'<div class="progress"><div style="width:'+100*f.progress+'%"></div></div>':'')+'</div>';
}
function queue(){
  $('count').textContent=files.length;
  $('items').innerHTML=files.map(fileRow).join('');
  $('clear').disabled=!files.length||busy;
  $('export').disabled=!files.some(m=>['done','error','stopped'].includes(m.status))||busy;
  $('scan').disabled=!files.length;
  $('scan').classList.toggle('abort',busy);
  const stopped=files.some(f=>f.status==='stopped');
  $('scan').innerHTML=ico(busy?'stop':stopped?'scan':'reset')+t(busy?'stop':stopped?'resume':'start');
  progress();
}
function progress(){
  const finished=files.filter(f=>['done','error'].includes(f.status)).length;
  const running=files.find(f=>f.status==='running');
  const ratio=(finished+(running?.progress||0))/Math.max(files.length,1);
  $('queueLabel').textContent=t(busy?'running':files.some(f=>f.status==='stopped')?'stopped':!files.length?'videoIdle':files.some(f=>f.status==='error')?'done':'complete');
  $('queueNum').textContent=finished+' / '+files.length;
  $('queueFill').style.width=ratio*100+'%';
  const errs=files.filter(f=>f.status==='error').length;
  $('status').textContent=!files.length?t('videoIdle'):busy?t('running')+' · '+Math.round(ratio*100)+'%':
    t('done')+' '+files.filter(f=>f.status==='done').length+' / '+files.length+
    '   ·   '+t('pending')+' '+files.reduce((n,f)=>n+f.issues.filter(m=>!m.reviewed).length,0)+(errs?'   ·   '+t('error')+' '+errs:'');
  if(!running)return;
  const row=document.querySelector('[data-id="'+running.id+'"]');
  if(row){
    row.querySelector('.file-state span:last-child').textContent=t('running')+' '+Math.round(running.progress*100)+'%';
    row.querySelector('.progress>div').style.width=running.progress*100+'%';
  }
}
function empty(text,icon='scan',note='',state=''){
  return '<div class="empty-message"><div class="'+state+'">'+ico(icon)+esc(text)+'</div><small>'+esc(note)+'</small></div>';
}
function levelBox(key,v,unit,percent,warn){
  return '<div class="level"><label>'+t(key)+'</label><div class="readout"><b class="'+(warn?'warn':'')+'">'+level(v,unit)+'</b>'+unit+'</div><div class="meter"><div class="'+(warn?'warn':'')+'" style="width:'+clamp(percent||0,0,100)+'%"></div></div></div>';
}
function rows(data){return '<dl>'+data.map(([key,val])=>'<div><dt>'+t(key)+'</dt><dd>'+esc(val)+'</dd></div>').join('')+'</dl>';}
function issueCard(m,i){
  const dur=m.end-m.start,timed=dur>0;
  const start=timed?clock(m.start):t('entire');
  const compare=m.value?'<div class="compare">'+esc(m.value)+' &nbsp;·&nbsp; '+t('expected')+' '+esc(m.expected)+'</div>':'';
  const title=t(m.reviewed?'undo':'review');
  return '<article role="button" tabindex="0" class="issue '+(m.reviewed?'reviewed ':'')+(selected===i?'selected':'')+'" data-index="'+i+'" style="--clr:'+shade(m.type)+'" title="'+t('jump')+'">'+
  '<i class="square">'+ico(symbol(m.type))+'</i><div class="issue-text"><h3>'+t(m.type)+(timed?'<span class="seconds">'+(+dur.toFixed(3))+' s</span>':'')+'</h3>'+
  '<div class="range"><span class="start">'+start+'</span>'+(timed?'<span>–</span>'+clock(m.end)+'<button class="mini context" title="'+t('context')+'" aria-label="'+t('context')+'">'+ico('play')+'</button>':'')+'</div>'+compare+'</div>'+
  '<button class="mini tick" title="'+title+'" aria-label="'+title+'" aria-pressed="'+m.reviewed+'">'+ico('check')+'</button></article>';
}
function findings(){
  const f=cur(),m=f?.meta,issues=f?.issues||[],c=f?.config||settings;
  $('issueTotal').textContent=issues.length;
  $('openLabel').textContent=t('pending')+'  '+issues.filter(x=>!x.reviewed).length;
  $('filter').firstChild.textContent=t(filter);
  $('filterMenu').innerHTML=['all','pending','reviewed'].map(k=>'<button data-filter="'+k+'" class="'+(filter===k?'good':'')+'">'+t(k)+'</button>').join('');
  $('levels').innerHTML=levelBox('integrated',f?.integrated,'LUFS',f?.integrated==null?0:(f.integrated+60)/.6,f?.integrated!=null&&f.integrated>-70&&(f.integrated<c.quiet||f.integrated>c.loud))+
    levelBox('truePeak',f?.truePeak,'dBTP',typeof f?.truePeak==='number'?(f.truePeak+36)/.36:0,typeof f?.truePeak==='number'&&f.truePeak>=c.peak);
  $('detail').innerHTML=m?'<h3>'+t('format')+'</h3>'+rows(metaRows(m,lang))+'<h3>'+t('criteria')+'</h3>'+rows(criteria(c,lang))+'<small>'+t('audioNote')+'</small>':empty(t('noneYet'));
  const html=issues.map((x,i)=>filter==='all'||(filter==='reviewed')===x.reviewed?issueCard(x,i):'').join('');
  $('issues').innerHTML=!f?empty(t('empty'),'film'):
    f.status!=='done'?empty(t(f.status),f.status==='error'?'error':'scan',f.error||'',f.status==='error'?'bad':''):
    !issues.length?empty(t('ok'),'yes',t('okInfo'),'good'):html||empty(t(filter==='reviewed'?'reviewed':'noOpen'),'yes',filter==='reviewed'?'0':'','good');
}
function paintWave(){
  const canvas=$('wave'),width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height)return;
  const ratio=window.devicePixelRatio||1;
  canvas.width=Math.floor(width*ratio);canvas.height=Math.floor(height*ratio);
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
  const wave=cur()?.wave||[],data=wave.filter(x=>x!==null);
  ctx.fillStyle='#374953';ctx.fillRect(0,height/2,width,1);
  if(!data.length)return;
  const uniform=data.length<wave.length*.7,values=uniform?data:wave;
  ctx.fillStyle='#6b9d9f';
  for(let x=0;x<width;x+=2){
    const idx=Math.floor(x/width*values.length),v=values[idx]??-100;
    const y=Math.pow(clamp((v+52)/52,0,1),1.65)*height*.47;
    ctx.fillRect(x,height/2-y,1.5,Math.max(1,y*2));
  }
}
function timeline(){
  const f=cur(),dur=d(),issues=f?.issues||[],thumbs=f?.thumbs||[];
  const width=$('track').clientWidth;
  const n=width>720?8:width>570?6:4;
  const digits=dur<=n||dur%n!==0;
  $('ticks').innerHTML=Array.from({length:n+1},(_,i)=>'<span style="left:'+i*100/n+'%">'+(dur?(digits&&dur<60?(dur*i/n).toFixed(1)+'s':clock(dur*i/n,false)):'—')+'</span>').join('');
  const count=Math.min(thumbs.length,Math.max(5,Math.round(width/86)));
  const src=Array.from({length:count},(_,i)=>thumbs[Math.floor(i*thumbs.length/count)]);
  const stripKey=f?.generation+'-'+count;
  if($('thumbnails').dataset.key!==stripKey){
    $('thumbnails').innerHTML=src.map(name=>'<img src="fg://thumb/'+f.id+'/'+name+'?'+f.generation+'" alt="" draggable="false">').join('');
    $('thumbnails').dataset.key=stripKey;
  }
  $('track').setAttribute('aria-valuemax',dur);
  $('legend').innerHTML=[...new Set(issues.filter(m=>m.end>m.start).map(m=>m.type))].map(k=>'<span>'+dot(k)+t(k)+'</span>').join('');
  $('regions').innerHTML=dur?issues.map((m,i)=>{
    if(m.start===m.end)return '';
    const left=clamp(m.start/dur,0,.995)*100;
    const wide=Math.min(100-left,(m.end-m.start)/dur*100);
    const title=t(m.type)+'  '+issueTime(m);
    return '<button class="region '+(i===selected?'current ':'')+(m.reviewed?'reviewed':'')+'" data-index="'+i+'" aria-label="'+title+'" title="'+title+'" style="--clr:'+shade(m.type)+';left:'+left+'%;width:'+wide+'%"></button>';
  }).join(''):'';
  paintWave();timeDisplay();
}
function draw(){
  const f=cur(),m=f?.meta;
  queue();findings();
  $('clipName').textContent=f?f.name:t('preview');
  $('demoTag').hidden=!f?.demo;
  $('clipSummary').textContent=m?m.width+' × '+m.height+'   ·   '+Number(m.fps.toFixed(3))+' fps   ·   '+String(m.codec).toUpperCase():'';
  $('overlay').hidden=!!f;
  $('duration').textContent=time(d());
  setupVideo(f);
  timeline();
}
function flag(i,pre=false){
  const m=cur()?.issues[i];if(!m)return;
  selected=i;
  if(filter!=='all'&&((filter==='reviewed')!==m.reviewed)){filter='all';findings();}
  list('.issue,.region').forEach(el=>{
    const on=Number(el.dataset.index)===i;
    el.classList.toggle(el.classList.contains('issue')?'selected':'current',on);
    if(el.classList.contains('issue')&&on)el.scrollIntoView({block:'nearest'});
  });
  seek(Math.max(0,m.start-(pre?1:0)),pre);
}
function shiftFlag(n){
  const all=cur()?.issues||[];if(!all.length)return;
  if(selected>=0)return flag((selected+n+all.length)%all.length);
  if(n===1){const idx=all.findIndex(m=>m.start>position()+.01);flag(idx<0?0:idx);}
  else{const idx=all.findLastIndex(m=>m.start<position()-.01);flag(idx<0?all.length-1:idx);}
}
function popup(which){
  for(const id of ['filterMenu','exportMenu']) $(id).hidden=id!==which||!$(id).hidden;
}
function setTab(tab){
  list('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  $('results').hidden=tab!=='results';$('detail').hidden=tab!=='detail';
}
bridge.listen((what,v)=>{
  if(what==='notice')return toast(t(v));
  if(what==='progress'){
    const f=files.find(x=>x.id===v.id);if(f)f.progress=v.value;
    return progress();
  }
  if(what==='queue'){
    files=v.items;busy=v.busy;received=true;
    if(!cur()){current=files[0]?.id||null;selected=-1;filter='all';}
    draw();
  } else if(what==='change'){
    const idx=files.findIndex(o=>o.id===v.id);
    if(idx<0)return;
    const prev=files[idx];files[idx]=v;
    if(v.id===current){
      if(v.generation!==prev.generation){selected=-1;filter='all';}
      draw();
    }else queue();
  }
});

// Native player where supported. Transcode only a short window for other formats.
let sourceKey='',offset=0,isProxy=false,requested=null,nextPlay=false,token=0,working=false,playingFrame=0,dragTime=null;
function position(){
  return clamp(dragTime??requested??(offset+(video.currentTime||0)),0,d());
}
function timeDisplay(){
  const p=position(),ratio=d()?p/d():0;
  $('now').textContent=time(p);$('needle').style.left=ratio*100+'%';
  $('fullSeek').value=Math.round(ratio*10000);
  $('fullSeek').style.setProperty('--p',ratio*100+'%');
  $('track').setAttribute('aria-valuenow',p.toFixed(3));
}
function updatePlayback(){
  const has=!!cur()?.meta;
  ['play','prev','next','fullscreen','back','forward'].forEach(id=>$(id).disabled=!has||(['back','forward'].includes(id)&&!cur().issues.length));
  $('play').innerHTML=ico(video.paused?'play':'pause');
  hint($('play'),video.paused?'play':'pause');
  $('mute').innerHTML=ico(video.muted||!video.volume?'mute':'volume');
  $('fullscreen').innerHTML=ico(document.fullscreenElement?'small':'full');
  hint($('fullscreen'),document.fullscreenElement?'exitFull':'full');
  $('volume').style.setProperty('--p',(video.muted?0:video.volume*100)+'%');
}
function message(key){
  $('videoMessage').hidden=!key;
  $('videoMessage').textContent=key?t(key):'';
}
function setupVideo(f){
  updatePlayback();
  const key=f?.meta?f.id+'-'+f.generation:'';
  if(key===sourceKey){if(!key)message(f?.status==='error'?'unavailable':null);return;}
  token++;sourceKey=key;
  video.pause();video.removeAttribute('src');video.load();
  working=false;isProxy=false;offset=0;requested=null;nextPlay=false;
  $('proxy').hidden=true;message(null);
  if(!key){if(f?.status==='error')message('unavailable');return;}
  const m=f.meta;
  if(['mp4','mov','m4v','webm','mkv'].includes(m.container.toLowerCase())&&
      ['h264','vp9','vp8','av1'].includes(m.codec)&&
      (!m.acodec||['aac','opus','mp3','vorbis'].includes(m.acodec))&&m.tracks<=1){
    video.src=f.src+'?'+f.generation;
  }else void proxyAt(0,false);
}
async function proxyAt(at,play){
  isProxy=true;offset=0;requested=at;nextPlay=play;
  const id=current,run=++token;
  video.pause();working=true;message('preparing');timeDisplay();$('proxy').hidden=false;
  const part=await send('proxy',{id,time:at});
  if(run!==token||id!==current)return;
  working=false;
  if(!part){message('unavailable');return;}
  offset=part.offset;video.src=part.src;
}
function startPlay(){
  video.play().catch(e=>{if(e.name!=='AbortError'&&video.src)message('unavailable');});
}
function seek(at,play=false){
  if(!cur()?.meta)return;
  at=clamp(at,0,Math.max(0,d()-.001));
  video.pause();
  if(isProxy&&(working||!video.src||at<offset||at>offset+(video.duration||0)-.01)){
    void proxyAt(at,play);return;
  }
  if(video.readyState<1){requested=at;nextPlay=play;timeDisplay();return;}
  requested=null;nextPlay=false;
  // Seek a fraction past the boundary to avoid displaying the frame just before it.
  video.currentTime=Math.max(0,at-offset);
  if(play)startPlay();
  timeDisplay();
}
function toggle(){
  if(!cur()?.meta)return;
  if(video.paused){
    if(working){nextPlay=!nextPlay;return;}
    if(video.ended||position()>=d()-.01)seek(isProxy&&position()<d()-.1?position():0,true);
    else startPlay();
  }else video.pause();
}
function step(n){seek(position()+n/(cur()?.meta?.fps||25));}
function tick(){
  timeDisplay();if(!video.paused)playingFrame=requestAnimationFrame(tick);
}
function full(){
  if(document.fullscreenElement)document.exitFullscreen().catch(fail);
  else if(cur()?.meta)$('viewer').requestFullscreen().catch(fail);
}
video.addEventListener('loadedmetadata',()=>{
  if(!video.videoWidth&&!isProxy&&cur()?.meta)return void proxyAt(requested??0,nextPlay);
  message(null);
  const p=requested,shouldPlay=nextPlay;
  requested=null;nextPlay=false;
  if(p!==null)video.currentTime=Math.max(0,p-offset);
  if(shouldPlay)startPlay();timeDisplay();
});
video.addEventListener('error',()=>{
  if(!sourceKey||!video.getAttribute('src'))return;
  if(!isProxy)void proxyAt(requested??video.currentTime,nextPlay);
  else if(!working)message('unavailable');
});
video.addEventListener('play',()=>{updatePlayback();cancelAnimationFrame(playingFrame);tick();});
video.addEventListener('pause',()=>{updatePlayback();cancelAnimationFrame(playingFrame);timeDisplay();});
video.addEventListener('timeupdate',timeDisplay);
video.addEventListener('seeked',timeDisplay);
video.addEventListener('volumechange',updatePlayback);
video.volume=.55;
document.addEventListener('fullscreenchange',updatePlayback);
$('volume').oninput=e=>{video.volume=Number(e.target.value);video.muted=false;};
$('mute').onclick=()=>{if(!video.volume){video.volume=.55;$('volume').value=.55;video.muted=false;}else video.muted=!video.muted;};
$('play').onclick=toggle;$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('back').onclick=()=>shiftFlag(-1);$('forward').onclick=()=>shiftFlag(1);
$('fullscreen').onclick=full;
$('fullSeek').oninput=e=>seek(d()*Number(e.target.value)/10000,!video.paused);
let clickDelay;
video.onclick=e=>{clearTimeout(clickDelay);if(e.detail<2) clickDelay=setTimeout(toggle,180);};
$('picture').ondblclick=()=>{clearTimeout(clickDelay);full();};
const track=$('track');
function fromPointer(e){
  const box=track.getBoundingClientRect();return clamp((e.clientX-box.left)/box.width,0,1);
}
track.onpointerdown=e=>{
  if(e.target.closest('.region')||!d())return;
  track.setPointerCapture(e.pointerId);video.pause();dragTime=fromPointer(e)*d();timeDisplay();
};
track.onpointermove=e=>{
  if(!d())return;
  const r=fromPointer(e);$('hoverTime').hidden=false;
  $('hoverTime').textContent=clock(r*d());$('hoverTime').style.left=clamp(r,0.09,.91)*100+'%';
  if(dragTime!==null){dragTime=r*d();timeDisplay();}
};
track.onpointerleave=()=>$('hoverTime').hidden=true;
track.onpointerup=e=>{
  if(dragTime===null)return;
  dragTime=null;seek(fromPointer(e)*d());
};
track.onpointercancel=()=>{dragTime=null;timeDisplay();};
$('regions').onclick=e=>{const target=e.target.closest('[data-index]');if(target){setTab('results');flag(Number(target.dataset.index));}};
$('issues').onclick=e=>{
  const target=e.target.closest('[data-index]');if(!target)return;
  const i=Number(target.dataset.index);
  if(e.target.closest('.tick'))void send('review',{id:current,index:i,reviewed:!cur().issues[i].reviewed});
  else flag(i,!!e.target.closest('.context'));
};
$('items').onclick=e=>{
  const target=e.target.closest('[data-id]');if(!target)return;
  if(e.target.closest('.remove'))void send('remove',target.dataset.id);
  else pickFile(target.dataset.id);
};
list('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
$('choose').onclick=$('dropBrowse').onclick=()=>send('pick','file');
$('folder').onclick=()=>send('pick','folder');
$('tryDemo').onclick=()=>send('demo');
$('filter').onclick=()=>popup('filterMenu');
$('export').onclick=()=>popup('exportMenu');
$('filterMenu').onclick=e=>{const opt=e.target.closest('button');if(opt){filter=opt.dataset.filter;findings();}};
list('[data-format]').forEach(b=>b.onclick=async()=>{if(await send('save',b.dataset.format))toast(t('saved'));});
document.addEventListener('click',e=>{if(!e.target.closest('#export,#filter'))popup();});
$('language').onclick=async()=>{
  lang=lang==='zh'?'en':'zh';localize();draw();await savePrefs();
};
document.ondragover=e=>{e.preventDefault();if(!$('modal').open){e.dataTransfer.dropEffect='copy';$('dropMask').hidden=false;}};
document.ondragleave=e=>{if(!e.relatedTarget)$('dropMask').hidden=true;};
document.ondrop=e=>{
  e.preventDefault();$('dropMask').hidden=true;
  if(!$('modal').open&&e.dataTransfer.files.length)bridge.drop([...e.dataTransfer.files]).catch(fail);
};
window.addEventListener('resize',()=>requestAnimationFrame(timeline));
document.onkeydown=e=>{
  if($('modal').open)return;
  if(e.key==='Escape')popup();
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,select'))return;
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role="button"]')){e.preventDefault();e.target.click();return;}
  if(e.key===' '){e.preventDefault();toggle();}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();const n=e.key==='ArrowLeft'?-1:1;
    if(e.shiftKey)shiftFlag(n);else step(n);
  }
  if(e.key.toLowerCase()==='f')full();
  if(e.key.toLowerCase()==='m')$('mute').click();
};

const modal=$('modal'),form=$('modalForm');
$('closeModal').onclick=()=>modal.close();
function dialog(title,html,buttons,fn){
  popup();$('modalTitle').textContent=t(title);$('modalBody').innerHTML=html;
  $('modalBottom').innerHTML=buttons.map(b=>b==='flex'?'<div class="grow"></div>':
    '<button value="'+b+'" class="'+(buttons.at(-1)===b?'primary':b==='reset'?'plain':'')+'">'+t(b)+'</button>').join('');
  form.onsubmit=e=>{
    e.preventDefault();
    if(e.submitter?.value==='cancel'||!fn||fn(e.submitter?.value)!==false)modal.close();
  };
  modal.showModal();
}
function ask(title,note,fn){dialog(title,'<p>'+t(note)+'</p>',['cancel','confirm'],fn);}
$('clear').onclick=()=>ask('clearTitle','clearInfo',()=>send('clear'));
function rescan(onlyStopped=false){
  selected=-1;filter='all';
  return send('run',{ids:files.filter(f=>!onlyStopped||f.status==='stopped').map(f=>f.id),settings});
}
$('scan').onclick=()=>{
  if(busy)return send('stop');
  if(files.some(f=>f.status==='stopped'))return rescan(true);
  if(files.some(f=>f.issues.some(m=>m.reviewed)))return ask('rescanTitle','rescanInfo',()=>rescan());
  return rescan();
};
$('help').onclick=$('hotkeys').onclick=()=>dialog('help',
  '<p>'+t('helpInfo')+'</p><p>'+t('help2')+'</p><p>'+t('help3')+' '+t('audioNote')+'</p><div class="hint-box">'+
  [[t('space'),'playToggle'],['← / →','step'],['Shift + ← / →','seek'],['F','full'],['M','vol']].map(([key,text])=>'<div>'+t(text)+'<kbd>'+key+'</kbd></div>').join('')+'</div>',['close']);
function rules(value){
  const fields=[['black','blackMin',0,30,'s'],['freeze','freezeMin',.1,120,'s'],['silence','silenceMin',.05,120,'s'],['db','silenceDB',-90,-5,'dB'],
    ['quiet','quiet',-65,-1,'LUFS'],['loud','loud',-60,0,'LUFS'],['peak','peakMax',-30,6,'dBTP']];
  const select=(id,key,opts)=>'<label>'+t(key)+'<select name="'+id+'">'+['any',...opts].map(v=>'<option value="'+v+'" '+(v===value[id]?'selected':'')+'>'+(v==='any'?t('any'):v.toUpperCase())+'</option>').join('')+'</select></label>';
  const contents=s=>'<h3>'+t('intensity')+'</h3><div class="form-grid">'+fields.map(([k,label,min,max,unit])=>
    '<label>'+t(label)+'<div class="field"><input name="'+k+'" type="number" value="'+s[k]+'" min="'+min+'" max="'+max+'" step="0.01" required><span>'+unit+'</span></div></label>').join('')+
    '<label class="checkbox"><input type="checkbox" name="audio" '+(s.audio?'checked':'')+'>'+t('required')+'</label></div>'+
    '<h3>'+t('rules')+'</h3><div class="form-grid">'+select('size','dimensions',['960x540','1280x720','1920x1080','1080x1920','1080x1080','2560x1440','3840x2160','2160x3840'])+
    select('rate','rate',['23.976','24','25','29.97','30','50','59.94','60'])+select('codec','videoCodec',['h264','hevc','vp9','av1','prores'])+'</div>'+
    '<p>'+t('ruleInfo')+'</p><p id="ruleError" class="bad" hidden>'+t('rangeError')+'</p>';
  dialog('settings',contents(value),['reset','flex','save',...(files.length&&!busy?['saveRun']:[])],action=>{
    if(action==='reset'){value=defaults;$('modalBody').innerHTML=contents(value);return false;}
    const data=Object.fromEntries(new FormData(form).entries());
    data.audio=!!data.audio;
    for(const [k]of fields)data[k]=Number(data[k]);
    if(data.quiet>=data.loud){$('ruleError').hidden=false;return false;}
    settings=data;localize();void savePrefs();
    if(action==='saveRun'&&!busy){
      if(files.some(f=>f.issues.some(m=>m.reviewed)))setTimeout(()=>ask('rescanTitle','rescanInfo',()=>rescan()),0);
      else void rescan();
    }
  });
  $('modalBottom').querySelector('[value="reset"]').formNoValidate=true;
}
$('settingsBtn').onclick=()=>rules(settings);
async function init(){
  list('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',ico(el.dataset.icon)));
  localize();if(!received)draw();
  let state;
  try{state=await bridge.send('init',{lang,settings});}catch{
    settings={};state=await send('init',{lang,settings});
  }
  if(!state)return;
  defaults=state.defaults;settings={...defaults,...settings};
  $('version').textContent='v'+state.version;
  if(!state.ready){$('online').textContent=t('missing');$('online').className='bad';}
  localize();draw();
}
void init();
