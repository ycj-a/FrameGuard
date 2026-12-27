window.fg.listen((action,percent)=>{
 if(action!=='setup')return;
 document.querySelector('progress').value=percent;
 document.querySelector('#pct').textContent=percent+'%';
});
