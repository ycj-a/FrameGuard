const open=require('./open.cjs');
(async()=>{
 const {app,page,close}=await open([],process.argv.includes('--dist'));
 try{
  await page.waitForTimeout(2100);
  console.log(await page.locator('body').innerText());
  console.log(await page.evaluate(()=>({wh:[innerWidth,innerHeight],v:[video.duration,video.videoWidth,video.readyState,video.error?.message],imgs:[...document.images].map(i=>i.naturalWidth)})));
  await page.screenshot({path:'work/screen.png'});
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1060,685));
  await page.waitForTimeout(250);
  await page.screenshot({path:'work/small.png'});
 }finally{await close();}
})().catch(e=>{console.error(e);process.exit(1);});
