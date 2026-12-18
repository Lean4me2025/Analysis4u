import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../advisor.html',import.meta.url),'utf8');
const timer=html.slice(html.indexOf('function estimatedServerNow(){'),html.indexOf("function previewUnavailable()"));
function fixture(){
 const elems=new Map();const $=id=>{if(!elems.has(id))elems.set(id,{dataset:{},textContent:'',hidden:true,disabled:false});return elems.get(id);};
 const clock={wall:1797600000000,mono:0};
 class FakeDate extends Date{static now(){return clock.wall;}}
 let refreshes=0;
 const context=vm.createContext({$,Date:FakeDate,performance:{now:()=>clock.mono},document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},showChoices(){},choiceMessage(){},refreshAccess(){refreshes++}});
 vm.runInContext("let publicAccess=false,activeAccess=null,passDeadline=0,serverClock=null,passEnded=false,passEndLabel='',complimentarySelected=false,pending=false,workspaceOpen=true,conversation=[];"+timer,context);
 const run=s=>vm.runInContext(s,context);
 return {$,clock,run,refreshes:()=>refreshes};
}
for(const hours of [4,24]){
 test(hours+'h pass displays exact expiry, counts down and denies new paid requests at zero',()=>{
  const f=fixture(),now=f.clock.wall,stop=now+hours*3600000;
  const response={paid:true,expiresAt:stop,expiredAt:null,serverNow:now,freeRemaining:2,testMode:true,accessCode:'test'};
  f.run('displayAccess('+JSON.stringify(response)+')');
  assert.equal(f.$('pass-countdown').textContent,String(hours).padStart(2,'0')+':00:00');
  assert.equal(f.$('pass-expiry').dateTime,new Date(stop).toISOString());
  assert.equal(f.$('pass-bar').hidden,false);
  assert.equal(f.$('ai-send').disabled,false);
  f.clock.mono+=1000;f.clock.wall+=1000;f.run('renderPassTimer()');
  assert.equal(f.$('pass-countdown').textContent,String(hours-1).padStart(2,'0')+':59:59');
  // A fresh browser loads the fixed server deadline, not an entirely new pass.
  const fresh=fixture();fresh.clock.wall=now+1000;fresh.run('displayAccess('+JSON.stringify({...response,serverNow:now+1000})+')');
  assert.equal(fresh.$('pass-expiry').dateTime,f.$('pass-expiry').dateTime);
  assert.equal(fresh.$('pass-countdown').textContent,f.$('pass-countdown').textContent);
  // A backward wall-clock change cannot extend the display timer.
  f.clock.wall=now-10000;f.run('renderPassTimer()');
  assert.equal(f.$('pass-countdown').textContent,String(hours-1).padStart(2,'0')+':59:59');
  f.clock.mono=hours*3600000-1;f.run('renderPassTimer()');
  assert.equal(f.$('pass-bar').dataset.state,'ending');
  assert.equal(f.run('canAsk()'),true);
  f.clock.mono+=1;f.run('renderPassTimer()');
  assert.equal(f.$('pass-countdown').textContent,'00:00:00');
  assert.equal(f.$('pass-bar').dataset.state,'expired');
  assert.equal(f.$('ai-send').disabled,true);assert.equal(f.refreshes(),1);
  f.run('renderPassTimer()');assert.equal(f.refreshes(),1);
  f.run('displayAccess('+JSON.stringify({...response,paid:false,expiresAt:null,expiredAt:stop,serverNow:stop})+')');
  assert.equal(f.run('canAsk()'),false);
  f.run('complimentarySelected=true;updateAskAvailability()');
  assert.equal(f.$('ai-send').disabled,false);
  assert.equal(f.run('canAsk()'),true);
  const expired=fixture();expired.clock.wall=stop;expired.run('displayAccess('+JSON.stringify({...response,paid:false,expiresAt:null,expiredAt:stop,serverNow:stop})+')');
  assert.equal(expired.$('pass-expiry').dateTime,new Date(stop).toISOString());
  assert.equal(expired.$('pass-bar').dataset.state,'expired');
  assert.equal(expired.run('canAsk()'),false);
 });
}
test('free and private preview behavior preserved, pass bar hidden with no grant',()=>{
 const f=fixture();assert.equal(f.run('canAsk()'),true);
 f.run('displayAccess({paid:false,expiresAt:null,expiredAt:null,serverNow:Date.now(),freeRemaining:3,testMode:true})');
 assert.equal(f.$('pass-bar').hidden,true);
 f.run('complimentarySelected=true;updateAskAvailability()');assert.equal(f.run('canAsk()'),true);
});
