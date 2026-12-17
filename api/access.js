import {accessReady,checkoutReady,sessionFrom,tokenId,tokenFor,redis,stripe,status,createCheckout,json,sameOrigin,readBody} from '../lib/access.js';
export default {async fetch(req){
 if(!accessReady())return json(503,{error:'Public timed access is not enabled. Private preview is available.'});
 if(req.method!=='POST'||!sameOrigin(req))return json(405,{error:'Request not allowed.'});
 let body;try{body=await readBody(req,4000);}catch{return json(400,{error:'Invalid request.'});}
 const s=sessionFrom(req);const db=redis();
 try{
  if(body.action==='status'){const value=await status(db,s.id);return json(200,{...value,accessCode:value.paid?s.token:undefined},s.newCookie?s.token:undefined);}
  if(body.action==='recover'){const id=tokenId(body.code);if(!id)return json(400,{error:'Invalid access code.'});const value=await status(db,id);if(!value.paid)return json(400,{error:'This access code has no active pass.'});return json(200,{...value,accessCode:tokenFor(id)},tokenFor(id));}
  if(body.action==='checkout'){if(!checkoutReady())return json(503,{error:'Checkout is not enabled.'},s.newCookie?s.token:undefined);const result=await createCheckout(db,stripe(),s.id,body.plan);return json(result.status,{url:result.url,error:result.error},s.newCookie?s.token:undefined);}
  return json(400,{error:'Invalid action.'});
 }catch(e){console.error('Analysis4U access service failed',e?.name||'Error');return json(503,{error:'The access service is temporarily unavailable. Please try again later.'},s.newCookie?s.token:undefined);}
}};
