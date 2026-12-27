'use strict';
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const dir=path.join(root,'work','fixtures');
const make=()=>{
 fs.mkdirSync(dir,{recursive:true});
 const {ffmpeg}=require('../src/engine.cjs').locate(path.join(root,'bin'));
 function produce(name,input,extra) {
  const file=path.join(dir,name);
  const args=['-v','error','-nostdin','-y',...input.flatMap(x=>['-f','lavfi','-i',x]),'-threads','2',...extra,file];
  const p=spawnSync(ffmpeg,args,{encoding:'utf8',windowsHide:true});
  if(p.status!==0)throw Error('Fixture '+name+': '+p.stderr);
  return file;
 }
 const mp=['-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-g','20','-c:a','aac'];
 const motion='testsrc2=size=320x180:rate=25:duration=4';
 const audio='sine=frequency=660:duration=4:sample_rate=48000';
 const clean=produce('01-正常 样片 & 雪.mp4',[motion,audio],mp);
 const silent=produce('02-无音轨.mp4',[motion],mp);
 const end=produce('03-tail.mkv',[motion,audio],['-vf','drawbox=w=iw:h=ih:c=black:t=fill:enable=gte(t\\,2)','-af','volume=0:enable=gte(t\\,2.5)',...mp]);
 const freeze=produce('04-freeze.mov',['color=c=#B33C66:s=320x180:r=25:d=4',audio],mp);
 const bad=path.join(dir,'05-bad.mp4');fs.writeFileSync(bad,'invalid container');
 const peak=produce('06-peak.mkv',[motion,'aevalsrc=if(between(t\\,1.6\\,1.85)\\,0.99\\,0.025)*sin(2*PI*250*t):d=4:s=48000'],['-c:v','libx264','-c:a','pcm_s16le']);
 const proxy=produce('07-preview.avi',['testsrc2=size=320x180:rate=20:duration=16'],['-c:v','mpeg4']);
 const quiet=produce('08-quiet.mp4',[motion,audio],['-af','volume=0.06',...mp]);
 const empty=produce('09-silent.mp4',[motion,'anullsrc=r=48000:cl=stereo:d=4'],mp);
 const boundary=produce('10-single.mp4',[motion,audio],['-vf','drawbox=w=iw:h=ih:c=black:t=fill:enable=eq(n\\,48)',...mp]);
 const invalidAudio=produce('11-multi.mp4',[motion,audio,'anullsrc=r=48000:cl=stereo:d=4'],['-map','0:v','-map','1:a','-map','2:a',...mp]);
 return {clean,silent,end,freeze,bad,peak,proxy,quiet,empty,boundary,invalidAudio};
};
module.exports={make,dir,root};if(require.main===module)make();
