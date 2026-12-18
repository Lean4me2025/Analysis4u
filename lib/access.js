import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { Redis } from '@upstash/redis';
import Stripe from 'stripe';

export const PLANS = Object.freeze({four_hour:{amount:1999,hours:4,env:'STRIPE_PRICE_4H'},twenty_four_hour:{amount:2900,hours:24,env:'STRIPE_PRICE_24H'}});
const COOKIE='a4u_session';
const SECRET=()=>process.env.ANALYSIS4U_SESSION_SECRET;
const mode=()=>process.env.VERCEL_ENV==='production'?'live':'test';
export const prefix=()=> 'a4u:'+mode()+':';
const key=(...p)=>prefix()+p.join(':');
export const json=(status,data,token)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(token?{'Set-Cookie':COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=15552000'}:{})}});
function storageCredentials(){const {UPSTASH_REDIS_REST_URL:u,UPSTASH_REDIS_REST_TOKEN:t,KV_REST_API_URL:ku,KV_REST_API_TOKEN:kt}=process.env;return u&&t?{url:u,token:t}:ku&&kt?{url:ku,token:kt}:null;}
export function storageReady(){return Boolean(SECRET()?.length>=32&&storageCredentials());}
export function accessReady(){return storageReady() && process.env.ANALYSIS4U_ACCESS_ENABLED==='1';}
export function checkoutReady(){const s=process.env.STRIPE_RESTRICTED_KEY||'';const isLive=/^(rk|sk)_live_/.test(s),isTest=/^(rk|sk)_test_/.test(s);return accessReady()&&process.env.ANALYSIS4U_CHECKOUT_ENABLED==='1'&&Boolean(process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')&&Object.values(PLANS).every(p=>process.env[p.env]?.startsWith('price_'))&&((mode()==='live'&&isLive)||(mode()==='test'&&isTest))&&validBase());}
function validBase(){try{const u=new URL(process.env.ANALYSIS4U_BASE_URL);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash&&(mode()==='live'?['analysis4u.net','www.analysis4u.net'].includes(u.hostname):u.hostname==='analysis4u-fxde-git-ai-black-belt-preview-final-team.vercel.app');}catch{return false;}}
export function redis(){return new Redis({...storageCredentials(),automaticDeserialization:true});}
export function stripe(){return new Stripe(process.env.STRIPE_RESTRICTED_KEY,{maxNetworkRetries:1,timeout:20000});}
const sign=id=>createHmac('sha256',SECRET()).update('a4u:'+mode()+':'+id).digest('hex');
export function tokenFor(id){return id+'.'+sign(id);}
export function tokenId(token){if(typeof token!=='string'||!/^[a-f0-9]{48}\.[a-f0-9]{64}$/.test(token)||!SECRET())return null;const [id,mac]=token.split('.');return timingSafeEqual(Buffer.from(mac,'hex'),Buffer.from(sign(id),'hex'))?id:null;}
export function sessionFrom(req){const cookie=(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);const found=tokenId(cookie);const id=found||randomBytes(24).toString('hex');return {id,token:tokenFor(id),newCookie:!found};}
export function sameOrigin(req){const origin=req.headers.get('origin');return !origin||origin===new URL(req.url).origin;}
export async function readBody(req,limit=24000){if(!req.headers.get('content-type')?.includes('application/json'))throw new Error('JSON required');const len=Number(req.headers.get('content-length')||0);if(len>limit)throw new Error('Request too large');const raw=await req.text();if(raw.length>limit)throw new Error('Request too large');const body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('Invalid request');return body;}
export async function status(db,id){const top=await db.zrange(key('grants',id),-1,-1,{withScores:true});const expiry=top?.length?Number(top[1]):0;const freeUsed=Number(await db.get(key('free',id))||0);const serverNow=Date.now();return {freeRemaining:Math.max(0,3-freeUsed),paid:expiry>serverNow,expiresAt:expiry>serverNow?expiry:null,expiredAt:expiry>0&&expiry<=serverNow?expiry:null,serverNow,checkoutAvailable:checkoutReady(),testMode:mode()==='test'};}
function networkKey(req){const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-real-ip')||'unknown';const day=new Date().toISOString().slice(0,10);return key('network',day,createHmac('sha256',SECRET()).update(ip.slice(0,256)).digest('hex'));}
const RESERVE=`
local newest=redis.call('ZREVRANGE',KEYS[1],0,0,'WITHSCORES')
if #newest>0 and tonumber(newest[2])>tonumber(ARGV[1]) then
 local r=tonumber(redis.call('GET',KEYS[3]) or '0')
 if r>=30 then return -2 end
 local n=redis.call('INCR',KEYS[3]);if n==1 then redis.call('EXPIRE',KEYS[3],3600) end
 return 2
end
-- A paid request must not silently spend free questions after expiry or revocation.
if ARGV[2]=='paid' or (#newest>0 and ARGV[2]~='complimentary') then return -3 end
local f=tonumber(redis.call('GET',KEYS[2]) or '0')
if f>=3 then return 0 end
local network=tonumber(redis.call('GET',KEYS[4]) or '0')
if network>=15 then return -1 end
redis.call('INCR',KEYS[2]);redis.call('EXPIRE',KEYS[2],15552000)
local n=redis.call('INCR',KEYS[4]);if n==1 then redis.call('EXPIRE',KEYS[4],172800) end
return 1`;
const RELEASE=`for i=1,#KEYS do local n=tonumber(redis.call('GET',KEYS[i]) or '0');if n>0 then redis.call('DECR',KEYS[i]) end end return 1`;
export async function reserveQuestion(db,id,req,accessType=''){const net=networkKey(req),free=key('free',id);const result=Number(await db.eval(RESERVE,[key('grants',id),free,key('paidrate',id),net],[String(Date.now()),accessType]));return {result,free,net};}
export async function releaseQuestion(db,reservation){if(reservation?.result===1)await db.eval(RELEASE,[reservation.free,reservation.net],[]);}
export async function createCheckout(db,client,id,planId){
 if(!Object.hasOwn(PLANS,planId))return {status:400,error:'Choose a valid pass.'};
 const plan=PLANS[planId];const current=await status(db,id);if(current.paid)return {status:409,error:'You already have an active pass. Use it before purchasing another.'};
 const lock=key('lock',id),order=randomBytes(24).toString('hex');
 if(!await db.set(lock,order,{nx:true,ex:90}))return {status:409,error:'Checkout is being prepared. Please try again shortly.'};
 try{
  const pending=await db.get(key('pending',id));if(pending?.sessionId){const prev=await client.checkout.sessions.retrieve(pending.sessionId);if(prev.status==='open'){if(pending.planId===planId&&prev.url)return {status:200,url:prev.url};await client.checkout.sessions.expire(prev.id);}if(prev.status==='complete'&&prev.payment_status!=='paid')return {status:409,error:'Your earlier payment is still processing. Please wait or contact us.'};if(prev.status==='complete'&&prev.payment_status==='paid'&&!await db.get(key('fulfilled',prev.id)))return {status:409,error:'Your payment was received. Access is being activated.'};}
  await db.set(key('order',order),{sid:id,planId},{ex:2592000});
  const base=new URL(process.env.ANALYSIS4U_BASE_URL).origin;
  const session=await client.checkout.sessions.create({mode:'payment',name_collection:{individual:{enabled:true,optional:false}},line_items:[{price:process.env[plan.env],quantity:1}],client_reference_id:id,metadata:{a4u_order:order},integration_identifier:'analysis4u-quickpass-ktqmbxzd',adaptive_pricing:{enabled:false},expires_at:Math.floor(Date.now()/1000)+2100,success_url:base+'/advisor.html?checkout=success',cancel_url:base+'/advisor.html?checkout=cancel'},{idempotencyKey:'a4u-order-'+order});
  if(!session.url||session.livemode!==(mode()==='live'))throw new Error('Invalid Checkout Session');
  await db.set(key('pending',id),{sessionId:session.id,planId},{ex:259200});
  return {status:200,url:session.url};
 }finally{await db.eval("if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",[lock],[order]);}
}
const FULFILL=`
if redis.call('EXISTS',KEYS[1])==1 then return 0 end
if redis.call('EXISTS',KEYS[2])==1 then return -1 end
redis.call('SET',KEYS[1],ARGV[1],'EX',2592000)
redis.call('SET',KEYS[3],ARGV[1],'EX',2592000)
redis.call('ZADD',KEYS[4],ARGV[2],ARGV[3]);redis.call('EXPIRE',KEYS[4],2592000)
return 1`;
export async function fulfill(db,client,eventSession){
 if(eventSession.livemode!==(mode()==='live')||eventSession.mode!=='payment'||eventSession.payment_status!=='paid')return 'not-paid';
 const order=eventSession.metadata?.a4u_order;if(typeof order!=='string'||!/^[a-f0-9]{48}$/.test(order))return 'not-ours';
 const record=await db.get(key('order',order));if(!record||record.sid!==eventSession.client_reference_id||!Object.hasOwn(PLANS,record.planId))return 'unknown-order';
 const plan=PLANS[record.planId];const session=await client.checkout.sessions.retrieve(eventSession.id);if(session.status!=='complete'||session.payment_status!=='paid'||session.mode!=='payment'||session.livemode!==(mode()==='live')||session.client_reference_id!==record.sid||session.metadata?.a4u_order!==order||session.amount_total!==plan.amount||session.currency!=='usd'||typeof session.payment_intent!=='string')return 'mismatch';
 const items=await client.checkout.sessions.listLineItems(session.id,{limit:2});if(items.has_more||items.data.length!==1||items.data[0].price?.id!==process.env[plan.env]||items.data[0].quantity!==1)return 'mismatch';
 const pi=session.payment_intent;const expiresAt=Date.now()+plan.hours*3600000;const result=await db.eval(FULFILL,[key('fulfilled',session.id),key('revoked',pi),key('payment',pi),key('grants',record.sid)],[record.sid,String(expiresAt),pi]);
 return result===1?'granted':result===0?'already-granted':'revoked';
}
export async function revoke(db,pi){if(typeof pi!=='string'||!pi.startsWith('pi_'))return;await db.set(key('revoked',pi),'1',{ex:2592000});const sid=await db.get(key('payment',pi));if(sid)await db.zrem(key('grants',sid),pi);}
export async function failCheckout(db,session){const order=session.metadata?.a4u_order;if(typeof order!=='string'||!/^[a-f0-9]{48}$/.test(order))return;const record=await db.get(key('order',order));if(!record||record.sid!==session.client_reference_id)return;const p=await db.get(key('pending',record.sid));if(p?.sessionId===session.id)await db.del(key('pending',record.sid));}

