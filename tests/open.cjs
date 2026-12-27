const { _electron:electron }=require('playwright');
const path=require('node:path'),fs=require('node:fs');
module.exports=async function open(args=[],packaged=false){
 const root=path.resolve(__dirname,'..');
 const vendor=path.join(root,'vendor','electron','electron.exe');
 const exe=process.env.FRAMEGUARD_TEST_EXE||(packaged?path.join(root,'dist','FrameGuard','FrameGuard.exe'):fs.existsSync(vendor)?vendor:require('electron'));
 fs.mkdirSync(path.join(root,'work'),{recursive:true});
 const profile=fs.mkdtempSync(path.join(root,'work','test-profile-'));
 const extra=['--user-data-dir='+profile,'--disable-gpu','--disable-dev-shm-usage'];
 const app=await electron.launch({executablePath:exe,cwd:root,args:[...extra,...(packaged?[]:[root]),...args],timeout:18000});
 const page=await app.firstWindow({timeout:13000});
 const errors=[];
 page.on('pageerror',e=>{errors.push(String(e)); console.error(e);});
 page.on('console',m=>{if(m.type()==='error')console.error('Renderer:',m.text(),m.location());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 page.setDefaultTimeout(8000);
 async function close(){
   await app.close();
   try{fs.rmSync(profile,{force:true,recursive:true,maxRetries:3});}catch{}
 }
 return {app,page,errors,close,root};
};
