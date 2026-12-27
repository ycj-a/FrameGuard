'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const q=require('../src/engine.cjs');
const {render}=require('../src/report.cjs');
const {time}=require('../ui/labels.js');
const {make,root}=require('./fixtures.cjs');
fs.mkdirSync(path.join(root,'work'),{recursive:true});
const tmp=fs.mkdtempSync(path.join(root,'work','scan-'));
let fixtures,demo,sum;
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const bin=q.locate(path.join(root,'bin'));
const check=(file,opts,signal)=>q.inspect(file,bin,path.join(tmp,crypto.randomUUID()),opts,{},signal);
const types=r=>r.issues.map(m=>m.type);
before(()=>{fixtures=make();demo=path.join(root,'assets','Stillwater.mp4');sum=digest(demo);});
after(()=>{assert.equal(digest(demo),sum);fs.rmSync(tmp,{recursive:true,force:true});});
test('demo: black, freeze, silence and real meter/thumbnail data',async()=>{
 const r=await check(demo);
 assert.deepEqual(types(r),['black','freeze','silence']);
 const [b,f,s]=r.issues;
 assert.equal(b.start,3);assert.equal(b.end,3.375);
 assert.ok(f.start>=6.95&&f.start<=7.5&&Math.abs(f.end-9)<.1);
 assert.ok(Math.abs(s.start-11.5)<.03&&Math.abs(s.end-13)<.03);
 assert.equal(r.thumbs.length,24);assert.ok(r.wave.some(v=>v!==null));
 assert.ok(r.integrated<-12&&r.integrated>-26);assert.ok(r.truePeak<-1);
 console.log(JSON.stringify({issues:r.issues,integrated:r.integrated,peak:r.truePeak}));
});
test('clean Unicode path, no flag, all delivery checks enabled on second scan',async()=>{
 const clean=await check(fixtures.clean);
 assert.deepEqual(types(clean),[]);assert.equal(clean.meta.fps,25);
 const strict=await check(fixtures.clean,{rate:'24',size:'1920x1080',codec:'hevc'});
 assert.deepEqual(types(strict),['resolution','fps','codec']);
});
test('single frame black and adjustable minimum',async()=>{
 const r=await check(fixtures.boundary);
 assert.equal(r.issues[0].start,1.92);assert.equal(r.issues[0].end,1.96);
 assert.equal((await check(fixtures.boundary,{black:.08})).issues.length,0);
});
test('no audio required vs optional and first audio stream',async()=>{
 assert.deepEqual(types(await check(fixtures.silent)),['noaudio']);
 assert.deepEqual(types(await check(fixtures.silent,{audio:false})),[]);
 const r=await check(fixtures.invalidAudio);assert.equal(r.meta.tracks,2);assert.deepEqual(types(r),[]);
});
test('tail black subsumes freeze and clamps trailing silence',async()=>{
 const r=await check(fixtures.end);
 assert.deepEqual(types(r),['black','silence']);
 assert.ok(Math.abs(r.issues[0].end-r.meta.duration)<.01);
 assert.ok(r.issues.every(m=>m.end<=r.meta.duration+.0001));
});
test('freeze at EOF and full silence',async()=>{
 const f=await check(fixtures.freeze);
 assert.deepEqual(types(f),['freeze']);assert.equal(f.issues[0].end,4);
 const m=await check(fixtures.empty);
 assert.deepEqual(types(m),['silence']);assert.equal(m.issues[0].start,0);
 assert.equal(m.issues[0].end,4);assert.equal(m.truePeak,'-∞');
});
test('true peak event at known amplitude burst, loud and quiet flags',async()=>{
 const p=await check(fixtures.peak);
 assert.deepEqual(types(p),['loudness','peak']);assert.ok(p.truePeak>-.5);
 assert.ok(Math.abs(p.issues[1].start-1.6)<.12);
 const quiet=await check(fixtures.quiet);
 assert.deepEqual(types(quiet),['loudness']);assert.ok(quiet.integrated<-35);
});
test('defective input and cancellation do not report a pass',async()=>{
 await assert.rejects(check(fixtures.bad));
 const task=new AbortController();task.abort();
 await assert.rejects(check(fixtures.clean,{},task.signal),/Stopped/);
 assert.throws(()=>q.settings({quiet:-12,loud:-24}));
 assert.throws(()=>q.settings({db:'-5;foo'}));
});
test('native proxy for AVI decodes at intended offset',async()=>{
 const meta=await q.probe(fixtures.proxy,bin);
 const target=path.join(tmp,'proxy.mp4');
 assert.equal(await q.proxy(fixtures.proxy,meta,13,target,bin),11);
 const m=await q.probe(target,bin);assert.equal(m.codec,'h264');assert.ok(Math.abs(m.duration-5)<.1);
});
test('bilingual HTML and CSV contain results, reviewed flags, escaped cells and zero paths',async()=>{
 const i=await check(demo);i.name='=SUM(1,1) & <script>';i.status='done';i.issues[1].reviewed=true;i.file='secret/location';
 const items=[i,{name:'bad.mp4',status:'error',issues:[],error:'invalid'},{name:'clean.mp4',status:'done',issues:[]}];
 const html=render(items,'html','zh'),csv=render(items,'csv','en');
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/secret\/location|<script>/);
 assert.match(html,/已复核/);assert.match(html,/未发现异常/);assert.match(html,/检测失败/);
 assert.match(csv,/"'=[^\r\n]+/);assert.match(csv,/Reviewed/);assert.match(csv,/Black frames/);
 assert.match(csv,/00:00:03.375/);assert.equal(csv.charCodeAt(0),0xfeff);
 assert.equal(time(3600.21),'01:00:00.210');
});
test('vertical H.265 and WebM, correct display geometry',async()=>{
 const {spawnSync}=require('node:child_process');
 for(const [name,encoder,codec] of [['vertical.mp4','libx265','hevc'],['clip.webm','libvpx-vp9','vp9']]){
   const file=path.join(tmp,name);
   const args=['-v','error','-f','lavfi','-i','testsrc2=size=180x320:rate=24:duration=2',
    '-c:v',encoder,'-threads','2',...(encoder==='libx265'?['-x265-params','pools=2:log-level=error']:['-deadline','realtime']),file];
   const cp=spawnSync(bin.ffmpeg,args,{encoding:'utf8',windowsHide:true});assert.equal(cp.status,0,cp.stderr);
   const r=await check(file,{audio:false,codec,size:'180x320',rate:'24'});
   assert.deepEqual(types(r),[]);assert.equal(r.meta.width,180);assert.equal(r.meta.height,320);
 }
});
