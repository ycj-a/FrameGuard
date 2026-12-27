'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {dir,make}=require('./fixtures.cjs');
const open=require('./open.cjs');
(async()=>{
 if(!fs.existsSync(path.join(dir,'05-bad.mp4')))make();
 const {page,close,errors}=await open([path.join(dir,'02-无音轨.mp4')],true);
 try{
  await page.waitForFunction(()=>document.querySelector('#issueTotal').textContent==='1');
  assert.match(await page.locator('#issues').innerText(),/缺少音轨/);
  const client=await page.context().newCDPSession(page);
  const data={items:[],files:[path.join(dir,'01-正常 样片 & 雪.mp4'),path.join(dir,'08-quiet.mp4')],dragOperationsMask:1};
  for(const type of ['dragEnter','dragOver','drop'])await client.send('Input.dispatchDragEvent',{type,x:145,y:316,data});
  await page.waitForFunction(()=>document.querySelector('#queueNum').textContent==='3 / 3');
  assert.equal(await page.locator('.file').count(),3);
  console.log('Pass • packaged app receives Unicode CLI file and 2 desktop file drops');
  await page.locator('.file').nth(1).click();
  await page.waitForFunction(()=>document.querySelector('#video').readyState>=2);
  await page.locator('#fullscreen').click();
  await page.waitForFunction(()=>document.fullscreenElement!==null);
  await page.keyboard.press('f');
  await page.waitForFunction(()=>!document.fullscreenElement);
  await page.locator('#mute').click();
  assert(await page.locator('#video').evaluate(v=>v.muted));
  assert.deepEqual(errors,[]);
  console.log('Pass • full screen, keyboard shortcut and mute');
 }finally{await close();}
})().catch(e=>{console.error(e);process.exit(1);});
