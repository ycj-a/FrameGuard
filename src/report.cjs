'use strict';
const {time,level,criteria,tr,escape:e}=require('../ui/labels.js');
function render(items,format,lang) {
  const t=k=>tr(lang,k);
  const headers=['type','timeIn','timeOut','issueDuration','actual','expected','reviewStatus'].map(t);
  const colNames=['name','status','duration','container','dimensions','rate','videoCodec','audioCodec','integrated','truePeak'].map(t);
  const summary=i=>{
    const m=i.meta||{};
    return [i.name,t(i.status),m.duration?time(m.duration):'',m.container||'',m.width?m.width+'x'+m.height:'',m.fps?+m.fps.toFixed(3):'',
      m.codec||'',m.acodec||'',i.integrated==null?'':level(i.integrated,'LUFS')+' LUFS',i.truePeak==null?'':level(i.truePeak)+' dBTP'];
  };
  function rows(i){
    if(i.status!=='done') return [[t(i.status),'','','',i.error||'','','']];
    if(!i.issues.length)return [[t('ok'),'','','','','','']];
    return i.issues.map(m=>{
      const timed=m.end>m.start;
      return [t(m.type),timed?time(m.start):t('entire'),timed?time(m.end):'',timed?+(m.end-m.start).toFixed(3)+' s':'',m.value,m.expected,t(m.reviewed?'reviewed':'pending')];
    });
  }
  const settings=i=>criteria(i.config,lang).map(([k,v])=>t(k)+' '+v).join('  ·  ');
  if(format==='csv'){
    const csv=[['#',...colNames,...headers,t('criteria')]];
    for(const [idx,item] of items.entries()) for(const r of rows(item))csv.push([idx+1,...summary(item),...r,settings(item)]);
    const cell=x=>{
      let v=String(x??'').replace(/[\r\n]+/g,' ');
      if(/^\s*[=+@-]/.test(v))v="'"+v;
      return '"'+v.replace(/"/g,'""')+'"';
    };
    return '\ufeff'+csv.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
  }
  const issueCount=items.reduce((n,i)=>n+i.issues.length,0);
  const pending=items.reduce((n,i)=>n+i.issues.filter(m=>!m.reviewed).length,0);
  const tableHead='<thead><tr>'+headers.map(v=>'<th>'+e(v)+'</th>').join('')+'</tr></thead>';
  const cards=items.map((i,idx)=>{
    const data=summary(i);
    if(data[5])data[5]+=' fps';
    const meta=data.slice(2).filter(Boolean).map(e).join(' &nbsp; · &nbsp; ');
    const body=rows(i).map(r=>'<tr>'+r.map(x=>'<td>'+e(x)+'</td>').join('')+'</tr>').join('');
    return `<section><h2><small>${String(idx+1).padStart(2,'0')}</small> ${e(i.name)} <i>${e(t(i.status))}</i></h2>
      <p>${meta}</p><table>${tableHead}<tbody>${body}</tbody></table>
      <footer>${t('criteria')} &nbsp; ${e(settings(i))}</footer></section>`;
  }).join('');
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
  <title>FrameGuard · ${t('report')}</title><style>
  *{box-sizing:border-box}body{font:14px/1.55 "Segoe UI","Microsoft YaHei",sans-serif;max-width:1180px;margin:32px auto;padding:0 30px;color:#172738}header{border-top:5px solid #08b69c;padding:24px 0 0}b{color:#097863}time{float:right}section{margin:30px 0;border-top:1px solid #b6c3ca;break-inside:avoid}h1{font-size:27px;margin:22px 0 6px}h2{font-size:17px;overflow-wrap:anywhere}small{font-weight:500;color:#83939d;margin-right:10px}i{margin-left:10px;font:12px sans-serif;color:#0e7264}p,footer,time{font-size:12px;color:#4f6174}footer{margin-top:12px}table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}td,th{text-align:left;padding:9px 6px;border-bottom:1px solid #d3dcdf;overflow-wrap:anywhere}td:first-child{font-weight:600}th{font-size:12px;background:#edf3f4} @media print{body{margin:0;padding:0}td,th{font-size:10px;padding:6px 3px}footer{font-size:10px}}@page{size:landscape;margin:14mm}
  </style><body><header><b>FrameGuard &nbsp;/&nbsp; ${t('report')}</b><time>${e(new Date().toLocaleString(lang==='zh'?'zh-CN':'en-US'))}</time>
  <h1>${items.length} ${t('files')} &nbsp;·&nbsp; ${issueCount} ${t('flagCount')} &nbsp;·&nbsp; ${t('pending')} ${pending}</h1><p>${t('okDisclaimer')} ${t('audioNote')}</p></header>${cards}</body></html>`;
}
module.exports={render};
