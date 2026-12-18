/* Analysis4U deterministic Pareto calculation and presentation. */
(function(root){
'use strict';
const MARK='[[A4U_PARETO]]';
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
function calculate(spec){
 if(!spec||!Array.isArray(spec.items)||spec.items.length<1||spec.items.length>20)throw Error('Enter 1–20 categories.');
 const seen=new Set();
 const rows=spec.items.map(item=>{
  const label=clean(item.label,80);
  if(!label||seen.has(label.toLowerCase()))throw Error('Category names must be present and unique.');
  seen.add(label.toLowerCase());
  let value=item.value;
  if(item.factors!==undefined){
   if(!Array.isArray(item.factors)||item.factors.length<2||item.factors.length>4||item.factors.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0))throw Error('Invalid cost factors.');
   value=item.factors.reduce((a,b)=>a*b,1);
  }
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1e15)throw Error('Values must be finite nonnegative numbers.');
  return {label,value};
 }).sort((a,b)=>b.value-a.value);
 const total=rows.reduce((s,r)=>s+r.value,0);
 if(!Number.isFinite(total)||total<=0)throw Error('The total must be greater than zero.');
 let sum=0;
 rows.forEach(r=>{sum+=r.value;r.percent=r.value/total*100;r.cumulative=sum/total*100;});
 return {title:clean(spec.title,100)||'Pareto analysis',unit:clean(spec.unit,35)||'Value',illustrative:spec.illustrative!==false,manual:spec.manual===true,rows,total,cutoff:rows.findIndex(r=>r.cumulative>=80-1e-10)+1};
}
function extract(raw){
 let chart=null,marker=false;
 const lines=String(raw).split(/\r?\n/).filter(line=>{
  const t=line.trim();
  if(t.startsWith(MARK)){marker=true;try{chart=calculate(JSON.parse(t.slice(MARK.length).trim()));}catch{}return false;}
  if(t.startsWith('[[A4U')||(t.length>1&&MARK.startsWith(t)))return false;
  return true;
 });
 return {content:lines.join('\n').trim(),chart,marker};
}
const fmt=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n);
const csvCell=v=>'"'+String(v).replace(/^[\s]*[=+\-@\t\r]/,m=>"'"+m).replace(/"/g,'""')+'"';
function csv(model){
 return '\ufeff'+[['Category',model.unit,'Percent of total','Cumulative percent'],...model.rows.map(r=>[r.label,r.value,r.percent.toFixed(2),r.cumulative.toFixed(2)])].map(r=>r.map(csvCell).join(',')).join('\r\n');
}
function node(tag,value,cls){const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(cls)el.className=cls;return el;}
function download(blob,name){const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function draw(canvas,model){
 const n=model.rows.length,w=Math.max(780,n*102+180),h=520,ratio=2;
 canvas.width=w*ratio;canvas.height=h*ratio;canvas.style.width='100%';canvas.style.minWidth=Math.min(w,Math.max(620,n*85+140))+'px';
 const c=canvas.getContext('2d');if(!c)throw Error('Chart drawing unavailable.');
 c.scale(ratio,ratio);c.fillStyle='#fff';c.fillRect(0,0,w,h);
 const l=78,r=w-72,t=138,b=365,pw=r-l,ph=b-t,step=pw/n;
 const max=model.rows[0].value,rough=max/4,pow=10**Math.floor(Math.log10(rough)),axisMax=Math.ceil(max/pow)*pow;
 const y=v=>b-v/axisMax*ph,yp=v=>b-v/100*ph,x=i=>l+(i+.5)*step;
 c.textBaseline='middle';c.fillStyle='#102c46';c.font='bold 22px system-ui,sans-serif';c.fillText(model.title,22,27,w-44);
 c.font='13px system-ui,sans-serif';c.fillStyle='#475569';c.fillText((model.illustrative?'Illustrative data  •  ':model.manual?'User-entered data  •  ':'Verify AI-interpreted inputs  •  ')+'Total: '+fmt(model.total)+' '+model.unit,22,55,w-44);
 c.fillStyle='#166b87';c.fillRect(24,77,17,12);c.fillStyle='#23384b';c.fillText('Individual value',48,83);
 c.strokeStyle='#c2410c';c.lineWidth=3;c.beginPath();c.moveTo(190,83);c.lineTo(214,83);c.stroke();c.fillStyle='#23384b';c.fillText('Cumulative %',221,83);
 c.fillStyle='#475569';c.font='12px system-ui,sans-serif';c.textAlign='left';c.fillText(model.unit,l,110);c.textAlign='right';c.fillText('Cumulative %',r,110);
 for(let i=0;i<=4;i++){let val=axisMax*i/4,yy=y(val);c.strokeStyle='#dce5ed';c.lineWidth=1;c.beginPath();c.moveTo(l,yy);c.lineTo(r,yy);c.stroke();c.fillStyle='#475569';c.textAlign='right';c.fillText(fmt(val),l-8,yy);c.textAlign='left';c.fillText(i*25+'%',r+8,yy);}
 c.strokeStyle='#64748b';c.setLineDash([5,5]);c.beginPath();c.moveTo(l,yp(80));c.lineTo(r,yp(80));c.stroke();c.setLineDash([]);c.fillStyle='#475569';c.font='bold 11px system-ui,sans-serif';c.textAlign='left';c.fillText('80%',r+8,yp(80));
 const colors=['#156d87','#2877b5','#298c79','#6573b4','#537f94','#297a9d'];
 model.rows.forEach((item,i)=>{const xx=x(i),yy=y(item.value),bw=Math.min(step*.68,84);c.fillStyle=i<model.cutoff?colors[i%colors.length]:'#a8bccb';c.fillRect(xx-bw/2,yy,bw,b-yy);c.fillStyle=b-yy>25?(i<model.cutoff?'#ffffff':'#102c46'):'#123047';c.font='bold 12px system-ui,sans-serif';c.textAlign='center';c.fillText(fmt(item.value),xx,b-yy>25?b-14:yy-10,step-4);c.save();c.translate(xx,b+13);c.rotate(-Math.PI/4);c.textAlign='right';c.font='12px system-ui,sans-serif';c.fillText(item.label.length>16?item.label.slice(0,15)+'…':item.label,0,0,160);c.restore();});
 c.strokeStyle='#c2410c';c.lineWidth=3.5;c.beginPath();model.rows.forEach((item,i)=>i?c.lineTo(x(i),yp(item.cumulative)):c.moveTo(x(i),yp(item.cumulative)));c.stroke();
 model.rows.forEach((item,i)=>{const xx=x(i),yy=yp(item.cumulative);c.fillStyle='#c2410c';c.beginPath();c.arc(xx,yy,4.8,0,Math.PI*2);c.fill();c.font='bold 12px system-ui,sans-serif';c.textAlign='center';const label=item.cumulative.toFixed(1)+'%';const tw=c.measureText(label).width;c.fillStyle='#fff';c.fillRect(xx-tw/2-3,yy-19,tw+6,14);c.fillStyle='#9a3412';c.fillText(label,xx,yy-12);});
 c.textAlign='left';c.font='bold 13px system-ui,sans-serif';c.fillStyle='#102c46';c.fillText(model.cutoff+' of '+n+' categories reach '+model.rows[model.cutoff-1].cumulative.toFixed(2)+'% of the total.',22,h-26);
}
function render(container,model){
 const panel=node('section',undefined,'pareto-chart');panel.append(node('h3',model.title));
 panel.append(node('p',model.illustrative?'Illustrative example — not your actual data.':model.manual?'Chart calculated from the values you entered.':'Chart based on AI-interpreted inputs. Verify categories and values before making decisions.','ai-note'));
 const frame=node('div',undefined,'pareto-scroll'),canvas=node('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',model.title+'; descending bars, cumulative percentage line, and 80 percent guide. Data table follows.');frame.append(canvas);panel.append(frame);
 const actions=node('div',undefined,'workspace-actions'),png=node('button','Save chart image (PNG)'),exportCsv=node('button','Download chart data (CSV)');png.type=exportCsv.type='button';actions.append(png,exportCsv);panel.append(actions);
 png.onclick=()=>canvas.toBlob(blob=>{if(blob)download(blob,'analysis4u-pareto.png');},'image/png');
 exportCsv.onclick=()=>download(new Blob([csv(model)],{type:'text/csv;charset=utf-8'}),'analysis4u-pareto.csv');
 const wrap=node('div',undefined,'matrix-wrap'),table=node('table',undefined,'answer-table'),head=node('thead'),tr=node('tr');
 ['Category',model.unit,'% of total','Cumulative %'].forEach(s=>tr.append(node('th',s)));head.append(tr);table.append(head);const body=node('tbody');
 for(const item of model.rows){const row=node('tr');[item.label,fmt(item.value),item.percent.toFixed(2)+'%',item.cumulative.toFixed(2)+'%'].forEach(s=>row.append(node('td',s)));body.append(row);}
 table.append(body);wrap.append(table);panel.append(wrap);container.append(panel);
 try{draw(canvas,model);}catch{frame.hidden=true;png.disabled=true;panel.append(node('p','Chart display is unavailable; the underlying data is still available.','ai-note'));}
}
function parseManual(raw,title,unit){
 const items=String(raw).split(/\r?\n/).filter(s=>s.trim()).map((line,i)=>{const j=line.lastIndexOf(',');if(j<=0||!line.slice(j+1).trim())throw Error('Line '+(i+1)+': use Category, value.');return {label:line.slice(0,j).trim(),value:Number(line.slice(j+1).trim())};});
 return calculate({title,unit,items,illustrative:false,manual:true});
}
function appendMarkdown(dest,content){
 const lines=String(content).split(/\r?\n/);
 const cells=s=>s.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim());
 const divider=s=>s&&s.includes('|')&&cells(s).every(v=>/^:?-{2,}:?$/.test(v));
 const inline=(el,s)=>{for(const [i,p] of s.split(/\*\*/).entries())el.append(i%2?node('b',p):document.createTextNode(p));};
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  if(!line)continue;
  if(line.startsWith('|')&&divider(lines[i+1])){
   const wrap=node('div',undefined,'matrix-wrap'),table=node('table',undefined,'answer-table'),head=node('thead'),row=node('tr'),headers=cells(line);headers.forEach(s=>{const th=node('th');inline(th,s);row.append(th);});head.append(row);table.append(head);i++;const body=node('tbody');
   while(i+1<lines.length&&lines[i+1].trim().startsWith('|')){const vals=cells(lines[i+1]);if(vals.length!==headers.length)break;i++;const tr=node('tr');vals.forEach(v=>{const td=node('td');inline(td,v);tr.append(td);});body.append(tr);}
   table.append(body);wrap.append(table);dest.append(wrap);continue;
  }
  if(/^[-*_]{3,}$/.test(line)){dest.append(node('hr'));continue;}
  const h=line.match(/^#{1,6}\s+(.+)$/);const el=node(h?'h4':'p',undefined,h?'answer-heading':undefined);inline(el,h?h[1]:line);dest.append(el);
 }
}
const api={calculate,extract,csv,render,parseManual,appendMarkdown};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.Analysis4UPareto=api;
})(typeof window!=='undefined'?window:globalThis);
