import {storageReady,redis,stripe,fulfill,revoke,failCheckout,json} from '../lib/access.js';
export default {async fetch(req){
 if(req.method!=='POST'||!storageReady()||!process.env.STRIPE_WEBHOOK_SECRET||!process.env.STRIPE_RESTRICTED_KEY)return json(503,{error:'Webhook unavailable.'});
 let event;const client=stripe();try{event=client.webhooks.constructEvent(await req.text(),req.headers.get('stripe-signature')||'',process.env.STRIPE_WEBHOOK_SECRET);}catch{return json(400,{error:'Invalid webhook signature.'});}
 if(event.livemode!==(process.env.VERCEL_ENV==='production'))return json(400,{error:'Wrong environment.'});
 try{
  const db=redis(),obj=event.data.object;
  if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
   const result=await fulfill(db,client,obj);
   if(['unknown-order','mismatch'].includes(result)){console.error('Analysis4U payment could not be reconciled',result);return json(500,{error:'Payment requires reconciliation.'});}
  }else if(event.type==='checkout.session.async_payment_failed'){await failCheckout(db,obj);console.info('Analysis4U asynchronous payment failed');}
  else if(event.type==='charge.refunded'&&obj.refunded===true){await revoke(db,typeof obj.payment_intent==='string'?obj.payment_intent:obj.payment_intent?.id);}
  else if(event.type==='charge.dispute.created'){let pi=typeof obj.payment_intent==='string'?obj.payment_intent:obj.payment_intent?.id;if(!pi&&obj.charge){const charge=await client.charges.retrieve(typeof obj.charge==='string'?obj.charge:obj.charge.id);pi=typeof charge.payment_intent==='string'?charge.payment_intent:charge.payment_intent?.id;}await revoke(db,pi);}
  return json(200,{received:true});
 }catch(e){console.error('Analysis4U webhook processing failed',e?.name||'Error');return json(500,{error:'Please retry webhook event.'});}
}};
