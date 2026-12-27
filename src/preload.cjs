'use strict';
const {contextBridge,ipcRenderer,webUtils}=require('electron');
const commands=['init','prefs','pick','demo','clear','remove','run','review','proxy','save','stop'];
contextBridge.exposeInMainWorld('fg',{
  send(type,body){if(commands.includes(type)) return ipcRenderer.invoke('fg',type,body);},
  drop(files){return ipcRenderer.invoke('fg','import',files.map(f=>webUtils.getPathForFile(f)).filter(Boolean));},
  listen(fn){ipcRenderer.on('event',(_event,type,body)=>fn(type,body));}
});
