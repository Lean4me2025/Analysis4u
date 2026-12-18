/* Analysis4U: validated statistical calculators; arithmetic is local and deterministic. */
(function(root){
'use strict';
const MARK='[[A4U_STATS]]', MAX=500;
const fmt=n=>typeof n==='number'&&Number.isFinite(n)?(n!==0&&(Math.abs(n)<0.001||Math.abs(n)>=1e7)?n.toExponential(4):new Intl.NumberFormat('en-US',{maximumFractionDigits:5}).format(n)):'Not estimable';
const text=(v,n=100)=>typeof v==='string'?v.trim().slice(0,n):'';
const num=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
const data=(v,min=2)=>{if(!Array.isArray(v)||v.length<min||v.length>MAX||v.some(x=>!num(x)))throw Error('Enter '+min+'–'+MAX+' finite numeric observations.');return v.slice();};
const sum=a=>a.reduce((s,v)=>s+v,0), mean=a=>sum(a)/a.length, ss=(a,m=mean(a))=>sum(a.map(v=>(v-m)**2)), variance=a=>ss(a)/(a.length-1), sd=a=>Math.sqrt(variance(a));
function groups(v,min=2,max=12){if(!Array.isArray(v)||v.length<min||v.length>max)throw Error('Enter '+min+'–'+max+' groups.');const seen=new Set();return v.map(g=>{const label=text(g.label,60);if(!label||seen.has(label.toLowerCase()))throw Error('Group labels must be unique.');seen.add(label.toLowerCase());return {label,values:data(g.values)};});}
function alphaOf(s){const a=s.alpha??0.05;if(!num(a)||a<=0||a>=0.5)throw Error('Significance level must be between 0 and 0.5.');return a;}
/* Lanczos log gamma, regularized incomplete beta, F and t survival.
   Continued fraction evaluated on the better-conditioned side of the beta distribution. */
function lg(z){
 const c=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-0.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
 if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-lg(1-z);
 z--;let x=.99999999999980993;for(let i=0;i<c.length;i++)x+=c[i]/(z+i+1);const t=z+c.length-.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);
}
function betacf(a,b,x){
 const tiny=1e-300,eps=3e-14;let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<tiny)d=tiny;d=1/d;let h=d;
 for(let m=1;m<=400;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;h*=d*c;aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<eps)return h;}throw Error('Statistical probability calculation did not converge.');
}
function beta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log1p(-x));return Math.min(1,Math.max(0,x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b));}
const fp=(f,d1,d2)=>f===Infinity?0:beta(d2/(d2+d1*f),d2/2,d1/2);
const tp=(t,df)=>Math.abs(t)===Infinity?0:beta(df/(df+t*t),df/2,.5);
function tq(p,df){let lo=0,hi=1;while(tp(hi,df)>p&&hi<1e9)hi*=2;for(let i=0;i<90;i++){const mid=(lo+hi)/2;if(tp(mid,df)>p)lo=mid;else hi=mid;}return (lo+hi)/2;}
const pm=p=>p===0?'Below numerical precision':fmt(p);
function decision(p,a){return p<a?'Reject the equal-value null hypothesis at α = '+fmt(a)+'.':'Do not reject the null hypothesis at α = '+fmt(a)+'; this does not prove equality.';}
function base(s,title){return {method:s.method,title:text(s.title)||title,unit:text(s.unit,35)||'Measurement',illustrative:s.illustrative!==false,manual:s.manual===true,metrics:[],tables:[],charts:[],notes:[],inputs:[]};}
const add=(m,label,v)=>m.metrics.push([label,v===null||v===undefined?'Not estimable':typeof v==='number'?fmt(v):v]);
function groupResult(s,anova){
 const gs=groups(s.groups,anova?3:2,anova?12:2),a=alphaOf(s);if(gs.reduce((n,g)=>n+g.values.length,0)>MAX)throw Error('Use at most '+MAX+' observations across all groups.');
 const m=base(s,anova?'One-way ANOVA':'Welch two-sample t-test');
 const desc=gs.map(g=>({label:g.label,n:g.values.length,mean:mean(g.values),sd:sd(g.values),values:g.values}));
 m.tables.push({headers:['Group','n','Mean','Sample SD'],rows:desc.map(g=>[g.label,g.n,fmt(g.mean),fmt(g.sd)])});
 m.inputs=gs.flatMap(g=>g.values.map((v,i)=>[g.label,i+1,v]));
 m.charts.push({kind:'groups',title:'Observed values and group means',groups:desc,unit:m.unit});
 if(anova){
  const all=gs.flatMap(g=>g.values),grand=mean(all),k=gs.length,n=all.length,between=sum(desc.map(g=>g.n*(g.mean-grand)**2)),within=sum(gs.map(g=>ss(g.values))),df1=k-1,df2=n-k,msb=between/df1,msw=within/df2;
  add(m,'F-statistic',msw>0?msb/msw:'Not estimable (zero within-group variation)');add(m,'Between / within degrees of freedom',df1+' / '+df2);
  const p=msw>0?fp(msb/msw,df1,df2):null;add(m,'p-value',p===null?'Not estimable':pm(p));add(m,'Eta squared (variance explained)',between+within>0?between/(between+within):'Not estimable');add(m,'Significance level α',a);
  m.tables.push({headers:['Source','Sum of squares','df','Mean square','F','p'],rows:[['Between groups',fmt(between),df1,fmt(msb),msw>0?fmt(msb/msw):'—',p===null?'—':pm(p)],['Within groups',fmt(within),df2,fmt(msw),'—','—'],['Total',fmt(between+within),n-1,'—','—','—']]});
  m.notes.push(p===null?'F-test undefined: check data and measurement resolution.':decision(p,a)+(p<a?' At least one mean differs; this does not identify which. Use a suitable post-hoc test such as Tukey HSD if assumptions hold.':''));
  m.notes.push('Classical one-way ANOVA assumes independent observations, approximately normal residuals, and comparable group variances. Examine residuals, group distributions, sample sizes and repeated measurements. Use Welch ANOVA or other suitable methods if assumptions fail. Differences are not proof of causation or individual performance.');
  m.raw={f:msw>0?msb/msw:null,p,df1,df2,between,within};
 }else{
  const [g,h]=desc,v1=g.sd**2/g.n,v2=h.sd**2/h.n,se=Math.sqrt(v1+v2),diff=g.mean-h.mean,df=(v1+v2)**2/(v1*v1/(g.n-1)+v2*v2/(h.n-1));
  add(m,'Mean difference ('+g.label+' − '+h.label+')',diff);
  if(se>0&&df>0){const t=diff/se,p=tp(t,df),margin=tq(a,df)*se;add(m,'t-statistic',t);add(m,'Welch degrees of freedom',df);add(m,'Two-sided p-value',pm(p));add(m,fmt((1-a)*100)+'% confidence interval',fmt(diff-margin)+' to '+fmt(diff+margin));m.notes.push(decision(p,a));m.raw={t,p,df,ci:[diff-margin,diff+margin]};}
  else{add(m,'t-statistic / p-value','Not estimable (zero sampling variance)');m.raw={t:null,p:null};}
  m.notes.push('Welch’s two-sided test assumes independent observations and reasonably well-behaved group distributions; equal variances are not required. Use a paired test for matched observations. Consider practical effect size as well as significance.');
 }return m;
}
function oneT(s,paired){
 const a=alphaOf(s);let x,label,target;
 if(paired){const before=data(s.before),after=data(s.after);if(before.length!==after.length)throw Error('Paired samples must have equal lengths.');x=after.map((v,i)=>v-before[i]);label='Paired differences (after − before)';target=0;}else{x=data(s.values);label='Observed values';target=s.target;if(!num(target))throw Error('Enter a finite comparison mean.');}
 const m=base(s,paired?'Paired t-test':'One-sample t-test'),n=x.length,avg=mean(x),stdev=sd(x),se=stdev/Math.sqrt(n),df=n-1,diff=avg-target;
 m.inputs=paired?x.map((v,i)=>['Pair',i+1,s.before[i],s.after[i],v]):x.map((v,i)=>[label,i+1,v]);m.charts.push({kind:'groups',title:label,groups:[{label,values:x,mean:avg}],unit:m.unit,reference:target});
 add(m,'Observations',n);add(m,'Sample mean',avg);add(m,'Comparison mean',target);add(m,'Mean difference',diff);add(m,'Sample standard deviation',stdev);
 if(se>0){const t=diff/se,p=tp(t,df),margin=tq(a,df)*se;add(m,'t-statistic',t);add(m,'Degrees of freedom',df);add(m,'Two-sided p-value',pm(p));add(m,fmt((1-a)*100)+'% confidence interval for difference',fmt(diff-margin)+' to '+fmt(diff+margin));m.notes.push(decision(p,a));m.raw={t,p,df,ci:[diff-margin,diff+margin]};}
 else{add(m,'t-statistic / p-value','Not estimable (zero sample variation)');m.raw={t:null,p:null};}
 m.notes.push(paired?'Check independence across pairs and approximate normality of the paired differences.':'Check independence and approximate normality of the sample. Interpret the size of the difference in operational terms.');return m;
}
function regression(s){
 if(!Array.isArray(s.points)||s.points.length<3||s.points.length>MAX||s.points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!num(v))))throw Error('Enter 3–500 numeric [x, y] pairs.');
 const x=s.points.map(p=>p[0]),y=s.points.map(p=>p[1]),n=x.length,xm=mean(x),ym=mean(y),sxx=ss(x,xm),syy=ss(y,ym);if(sxx===0)throw Error('Regression requires variation in x.');const a=alphaOf(s),sxy=sum(x.map((v,i)=>(v-xm)*(y[i]-ym))),slope=sxy/sxx,intercept=ym-slope*xm,residual=x.map((v,i)=>y[i]-(ym+slope*(v-xm))),sse=sum(residual.map(v=>v*v)),r2=syy>0?Math.max(0,Math.min(1,1-sse/syy)):null,df=n-2,rmse=Math.sqrt(sse/df),se=rmse/Math.sqrt(sxx);
 const m=base(s,'Simple linear regression');add(m,'Observations',n);add(m,'Slope',slope);add(m,'Intercept',intercept);add(m,'R²',r2??'Not estimable');add(m,'Residual standard error',rmse);add(m,'Equation','ŷ = '+fmt(intercept)+' + ('+fmt(slope)+')x');
 let p=null;if(se>0&&syy>0){const t=slope/se;p=tp(t,df);const margin=tq(a,df)*se;add(m,'Slope two-sided p-value',pm(p));add(m,fmt((1-a)*100)+'% slope confidence interval',fmt(slope-margin)+' to '+fmt(slope+margin));m.notes.push(p<a?'The fitted slope differs from zero at α = '+fmt(a)+', under model assumptions.':'The sample does not establish a nonzero slope at α = '+fmt(a)+'.');}
 else{add(m,'Slope inference','Not estimable (zero residual or outcome variation)');}
 m.inputs=s.points.map((p,i)=>[text(s.xLabel)||'X',i+1,p[0],p[1]]);m.charts.push({kind:'scatter',title:'Scatter plot with fitted line',points:s.points,slope,intercept,xLabel:text(s.xLabel)||'X',unit:text(s.yLabel)||m.unit});m.notes.push('Check linearity, independent errors, constant residual variance, influential observations and normal residuals for inference. Association does not demonstrate causation; avoid extrapolation.');m.raw={slope,intercept,r2,p,rmse};return m;
}
function process(s){
 const v=data(s.values,3),n=v.length,m=base(s,s.method==='capability'?'Process capability and variation':'Individuals and moving-range control charts'),avg=mean(v),overall=sd(v),mr=v.slice(1).map((x,i)=>Math.abs(x-v[i])),mrbar=mean(mr),within=mrbar/1.128,ucl=avg+3*within,lcl=avg-3*within,mrucl=3.267*mrbar;
 const beyond=v.map((x,i)=>x>ucl||x<lcl?i+1:null).filter(x=>x!==null),mrBeyond=mr.map((x,i)=>x>mrucl?i+2:null).filter(x=>x!==null);
 add(m,'Observations',n);add(m,'Mean / I-chart center line',avg);add(m,'Sample SD (overall)',overall);add(m,'Range',Math.max(...v)-Math.min(...v));add(m,'Average moving range',mrbar);add(m,'Within SD estimate (MR̄ / 1.128)',within);add(m,'Individuals UCL',ucl);add(m,'Individuals LCL',lcl);add(m,'Moving-range UCL',mrucl);add(m,'Moving-range LCL',0);add(m,'Points beyond I limits',beyond.join(', ')||'None');add(m,'Points beyond MR limits',mrBeyond.join(', ')||'None');
 m.inputs=v.map((x,i)=>['Observation',i+1,x,i?mr[i-1]:'']);
 m.charts.push({kind:'control',title:'Individuals (I) control chart',values:v,unit:m.unit,center:avg,ucl,lcl,first:1});
 m.charts.push({kind:'control',title:'Moving range (MR) chart',values:mr,unit:m.unit,center:mrbar,ucl:mrucl,lcl:0,first:2});
 m.notes.push('Calculated from observations in time order, using two-observation moving ranges. Limits describe process variation; they are not customer specification limits. Negative lower control limits are mathematical; do not automatically replace them by zero.');
 if(n<20)m.notes.push('Small preliminary baseline: collect more representative time-ordered observations before using these as established control limits.');
 m.notes.push(beyond.length||mrBeyond.length?'Special-cause signal detected: investigate and assess before interpreting capability.':'No point exceeds the calculated three-sigma limits. This alone does not establish stability; check run patterns, trend, autocorrelation, measurement adequacy and process knowledge.');
 if(within===0)m.notes.push('Zero moving-range variation: investigate measurement resolution; Cp/Cpk are not estimable.');
 m.raw={n,mean:avg,overall,within,mrbar,ucl,lcl,mrucl,beyond,mrBeyond};
 const hasSpec=s.lsl!==undefined||s.usl!==undefined||s.method==='capability';
 if(hasSpec){
  const lsl=s.lsl,usl=s.usl;if(!num(lsl)||!num(usl)||lsl>=usl){m.notes.push('Capability not calculated: provide both numerical LSL and USL with USL greater than LSL; control limits cannot substitute for specification limits.');return m;}
  add(m,'Lower specification limit (LSL)',lsl);add(m,'Upper specification limit (USL)',usl);add(m,'Observed out-of-spec observations',v.filter(x=>x<lsl||x>usl).length+' of '+n);
  const indices=sigma=>sigma>0?[(usl-lsl)/(6*sigma),Math.min((usl-avg)/(3*sigma),(avg-lsl)/(3*sigma))]:[null,null],cp=indices(within),pp=indices(overall);add(m,'Cp (within)',cp[0]);add(m,'Cpk (within)',cp[1]);add(m,'Pp (overall)',pp[0]);add(m,'Ppk (overall)',pp[1]);m.raw.cp=cp[0];m.raw.cpk=cp[1];m.raw.pp=pp[0];m.raw.ppk=pp[1];
  m.charts.push({kind:'histogram',title:'Process distribution vs specifications',values:v,lsl,usl,unit:m.unit,center:avg});
  m.notes.push('Capability values are preliminary estimates, not certification. Cp/Cpk use the within estimate; Pp/Ppk use overall sample SD. Only interpret capability against an agreed requirement after establishing process stability, representative data, an adequate measurement system and an appropriate distribution. A negative Cpk is possible if the mean is outside specification.');
 }return m;
}
function calculate(s){if(!s||typeof s!=='object')throw Error('Statistical input is missing.');switch(s.method){case'anova':return groupResult(s,true);case'welch_t':return groupResult(s,false);case'one_sample_t':return oneT(s,false);case'paired_t':return oneT(s,true);case'regression':return regression(s);case'imr':case'capability':return process(s);default:throw Error('Unsupported method. Select one-way ANOVA, a t-test, linear regression, I-MR, or capability.');}}
function extract(raw,compute=true){
 const models=[],errors=[];let marker=false;const visible=String(raw).split(/\r?\n/).filter(line=>{const t=line.trim();if(t.startsWith(MARK)){marker=true;if(compute&&models.length<3){try{models.push(calculate(JSON.parse(t.slice(MARK.length).trim())));}catch(e){errors.push(e instanceof SyntaxError?'The structured statistical inputs were incomplete.':e.message);}}return false;}if(t.startsWith('[[A4U_STATS')||(t.length>1&&MARK.startsWith(t)))return false;return true;}).join('\n').trim();return {content:visible,models,errors,marker};
}
function report(m){return [m.title,m.illustrative?'Illustrative example — not actual customer findings.':m.manual?'User-entered data.':'AI-interpreted inputs — verify data.',...m.metrics.map(r=>r.join(': ')),...m.tables.flatMap(t=>[t.headers.join(' | '),...t.rows.map(r=>r.join(' | '))]),...m.notes].join('\n');}
const cell=v=>'"'+String(v??'').replace(/^[\s]*[=+\-@\t\r]/,s=>"'"+s).replace(/"/g,'""')+'"';
function csv(m){return '\ufeff'+[['Results',m.title],['Metric','Value'],...m.metrics,...m.tables.flatMap(t=>[[],t.headers,...t.rows]),[],m.method==='paired_t'?['Inputs','Pair','Before','After','Difference']:['Inputs','Observation','Value / X','Y / Moving range'],...m.inputs,[],['Interpretation'],...m.notes.map(s=>[s])].map(row=>row.map(cell).join(',')).join('\r\n');}
function el(tag,v,cls){const e=document.createElement(tag);if(v!==undefined)e.textContent=v;if(cls)e.className=cls;return e;}
function dl(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function table(parent,headers,rows){const wrap=el('div',undefined,'matrix-wrap'),t=el('table',undefined,'answer-table'),h=el('thead'),tr=el('tr');headers.forEach(v=>tr.append(el('th',v)));h.append(tr);t.append(h);const body=el('tbody');rows.forEach(row=>{const tr=el('tr');row.forEach(v=>tr.append(el('td',v)));body.append(tr);});t.append(body);wrap.append(t);parent.append(wrap);}
function chart(canvas,d,m){
 const W=860,H=370,scale=2,L=80,R=W-35,T=68,B=H-63;canvas.width=W*scale;canvas.height=H*scale;canvas.style.width='100%';canvas.style.minWidth='650px';const c=canvas.getContext('2d');if(!c)throw Error('Chart unavailable');c.scale(scale,scale);c.fillStyle='#fff';c.fillRect(0,0,W,H);c.textBaseline='middle';c.font='bold 19px system-ui,sans-serif';c.fillStyle='#102c46';c.fillText(d.title,18,21,W-36);c.font='12px system-ui,sans-serif';c.fillStyle='#475569';c.fillText(m.title+'  •  '+(m.illustrative?'Illustrative data — not actual findings':m.manual?'User-entered values':'AI-interpreted data — verify inputs'),18,44,W-36);
 let range,xlo=0,xhi=1;const vals=d.kind==='groups'?d.groups.flatMap(g=>g.values):d.kind==='scatter'?d.points.map(p=>p[1]):d.values;
 if(d.kind==='histogram'){xlo=Math.min(...vals,d.lsl);xhi=Math.max(...vals,d.usl);const extra=(xhi-xlo)*.05;xlo-=extra;xhi+=extra;const n=Math.min(16,Math.max(4,Math.ceil(Math.sqrt(vals.length)))),dx=(xhi-xlo)/n,bins=Array(n).fill(0);vals.forEach(v=>bins[Math.min(n-1,Math.floor((v-xlo)/dx))]++);range=[0,Math.max(4,Math.ceil(Math.max(...bins)*1.1/4)*4)];d={...d,bins};}
 else if(d.kind==='control'){range=[Math.min(...vals,d.lcl),Math.max(...vals,d.ucl)];xlo=d.first;xhi=d.first+vals.length-1;}
 else if(d.kind==='scatter'){xlo=Math.min(...d.points.map(p=>p[0]));xhi=Math.max(...d.points.map(p=>p[0]));range=[Math.min(...vals,d.intercept+d.slope*xlo,d.intercept+d.slope*xhi),Math.max(...vals,d.intercept+d.slope*xlo,d.intercept+d.slope*xhi)];}
 else{range=[Math.min(...vals,...(num(d.reference)?[d.reference]:[])),Math.max(...vals,...(num(d.reference)?[d.reference]:[]))];xlo=0;xhi=d.groups.length;}
 let [lo,hi]=range;const pad=(hi-lo||Math.abs(hi)||1)*.1;if(d.kind!=='histogram'){lo-=pad;hi+=pad;}if(xhi===xlo)xhi=xlo+1;const xp=x=>L+(x-xlo)/(xhi-xlo)*(R-L),yp=y=>B-(y-lo)/(hi-lo)*(B-T);
 const line=(x1,y1,x2,y2,color='#94a3b8',dash=[],width=1.4)=>{c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.setLineDash([]);};
 const dot=(x,y,color='#19738d',radius=4)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();};
 c.font='11px system-ui,sans-serif';c.textAlign='right';const gridCount=d.kind==='histogram'?4:5;for(let i=0;i<=gridCount;i++){const val=lo+(hi-lo)*i/gridCount,yy=yp(val);line(L,yy,R,yy,'#dce5ed');c.fillStyle='#475569';c.fillText(fmt(val),L-8,yy,72);}
 line(L,T,L,B);line(L,B,R,B);c.textAlign='left';c.fillStyle='#475569';c.fillText(d.kind==='histogram'?'Frequency':d.unit,L,T-9);
 const ticks=(count=5)=>{c.textAlign='center';c.fillStyle='#475569';for(let i=0;i<=count;i++){const v=xlo+(xhi-xlo)*i/count;c.fillText(fmt(v),xp(v),B+17,100);}};
 const colors=['#176d88','#2a78b7','#26917b','#bb7429','#785ab5','#636f82'];
 if(d.kind==='groups'){
  d.groups.forEach((g,i)=>{const xx=xp(i+.5),color=colors[i%colors.length];g.values.forEach((v,j)=>dot(xx+((j%7)-3)*5,yp(v),color,3.4));line(xx-24,yp(g.mean),xx+24,yp(g.mean),'#c2410c',[],3.5);c.fillStyle='#102c46';c.textAlign='center';c.font='bold 11px system-ui,sans-serif';c.fillText(g.label,xx,B+16,(R-L)/d.groups.length-4);c.font='11px system-ui,sans-serif';c.fillText('Mean '+fmt(g.mean),xx,B+32,(R-L)/d.groups.length-4);});
  if(num(d.reference))line(L,yp(d.reference),R,yp(d.reference),'#ba5831',[5,4],2);
  c.textAlign='left';c.fillStyle='#c2410c';c.fillText('Orange horizontal marks = means',L,H-12);
 }else if(d.kind==='scatter'){
  ticks();line(xp(xlo),yp(d.intercept+d.slope*xlo),xp(xhi),yp(d.intercept+d.slope*xhi),'#c2410c',[],2.5);d.points.forEach(p=>dot(xp(p[0]),yp(p[1])));c.textAlign='center';c.fillStyle='#475569';c.fillText(d.xLabel,(L+R)/2,H-14);
 }else if(d.kind==='control'){
  [[d.ucl,'UCL','#b91c1c'],[d.center,'CL','#147c68'],[d.lcl,'LCL','#b91c1c']].forEach(([v,l,col])=>{line(L,yp(v),R,yp(v),col,[5,4],1.7);});
  for(let i=1;i<vals.length;i++)line(xp(d.first+i-1),yp(vals[i-1]),xp(d.first+i),yp(vals[i]),'#246b9b',[],1.6);
  vals.forEach((v,i)=>dot(xp(d.first+i),yp(v),v>d.ucl||v<d.lcl?'#b91c1c':'#246b9b',vals.length>120?2:3.5));
  c.textAlign='center';c.fillStyle='#475569';const step=Math.max(1,Math.ceil(vals.length/8));for(let i=0;i<vals.length;i+=step)c.fillText(d.first+i,xp(d.first+i),B+17);
  c.textAlign='left';c.fillStyle='#b91c1c';c.fillText('UCL '+fmt(d.ucl)+'   •   LCL '+fmt(d.lcl),L,H-13);c.fillStyle='#147c68';c.fillText('Center '+fmt(d.center),R-175,H-13);
 }else{
  ticks();const bw=(R-L)/d.bins.length;d.bins.forEach((n,i)=>{c.fillStyle='#2a78b7';c.fillRect(L+i*bw+1,yp(n),bw-2,B-yp(n));});[[d.lsl,'LSL','#bb3e2b'],[d.usl,'USL','#bb3e2b'],[d.center,'Mean','#147c68']].forEach(([v,l,col])=>{line(xp(v),T,xp(v),B,col,[5,4],2);});c.textAlign='left';c.fillStyle='#b91c1c';c.fillText('LSL '+fmt(d.lsl)+'   •   USL '+fmt(d.usl),L,H-14);c.fillStyle='#147c68';c.fillText('Mean '+fmt(d.center),R-175,H-14);
 }
}
function render(parent,m){
 const panel=el('section',undefined,'pareto-chart stat-chart');panel.append(el('h3',m.title),el('p',m.illustrative?'Illustrative example — not actual findings.':m.manual?'Calculated from your entered values.':'Calculated from AI-interpreted input. Verify the source observations.','ai-note'));
 table(panel,['Calculated metric','Value'],m.metrics);
 m.tables.forEach(t=>table(panel,t.headers,t.rows));
 for(const [i,d] of m.charts.entries()){const wrap=el('div',undefined,'pareto-scroll'),canvas=el('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',d.title+'; calculated results and observations are available in the data download.');wrap.append(canvas);panel.append(wrap);const b=el('button','Save '+(m.charts.length>1?d.title.replace(' control chart',' chart'):'chart')+' (PNG)');b.type='button';b.onclick=()=>canvas.toBlob(blob=>{if(blob)dl(blob,'analysis4u-'+m.method+'-'+(i+1)+'.png');},'image/png');panel.append(b);try{chart(canvas,d,m);}catch{wrap.hidden=true;b.disabled=true;}}
 const actions=el('div',undefined,'workspace-actions'),button=el('button','Download statistical results & data (CSV)'),copy=el('button','Copy calculated results');button.type=copy.type='button';button.onclick=()=>dl(new Blob([csv(m)],{type:'text/csv;charset=utf-8'}),'analysis4u-'+m.method+'.csv');copy.onclick=async()=>{try{await navigator.clipboard.writeText(report(m));copy.textContent='Results copied';}catch{copy.textContent='Copy unavailable; download CSV';}};actions.append(button,copy);panel.append(actions);const notes=el('ul');m.notes.forEach(note=>notes.append(el('li',note)));panel.append(notes);parent.append(panel);
}
const API={calculate,extract,report,csv,render,fp,tp};if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Analysis4UStats=API;
})(typeof window!=='undefined'?window:globalThis);
