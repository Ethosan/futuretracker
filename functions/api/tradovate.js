import { connect } from "../_lib/tradovate.js";

const host="https://floejournal.com";
const callback=host+"/api/tradovate";
const path="/api/tradovate";
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const cookie=(name,value,age,same="Strict")=>
  "__Secure-floe-"+name+"="+value+"; Path="+path+"; Max-Age="+age+"; Secure; HttpOnly; SameSite="+same;
const read=(request,name)=>request.headers.get("Cookie")?.split(/; */).find(c=>c.startsWith("__Secure-floe-"+name+"="))?.split("=")[1];
const redirect=()=>{
  const response=new Response(null,{status:303,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer",Location:host+"/app#connections/Tradovate"}});
  response.headers.append("Set-Cookie",cookie("state","",0,"Lax"));
  return response;
};
const encoder=new TextEncoder();
async function key(secret){
  const hash=await crypto.subtle.digest("SHA-256",encoder.encode("Floe Tradovate session:"+secret));
  return crypto.subtle.importKey("raw",hash,"AES-GCM",false,["encrypt","decrypt"]);
}
async function seal(data,secret,hash){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(hash)},await key(secret),encoder.encode(JSON.stringify(data)));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(cipher))).replace(/=+$/,"");
}
async function handleHash(handle){
  const digest=await crypto.subtle.digest("SHA-256",encoder.encode(handle));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}
async function forget(db,request){
  const handle=read(request,"session");
  if(handle)await db.prepare("DELETE FROM broker_sessions WHERE handle_hash=?").bind(await handleHash(handle)).run();
}
async function createSession(db,auth,secret){
  const handle=crypto.randomUUID();
  const hash=await handleHash(handle);
  const expires=Math.max(auth.expiry,auth.refreshUntil||0);
  const ciphertext=await seal(auth,secret,hash);
  await db.prepare("DELETE FROM broker_sessions WHERE expires<=?").bind(Date.now()).run();
  await db.prepare("INSERT INTO broker_sessions(handle_hash,ciphertext,expires) VALUES(?,?,?)")
    .bind(hash,ciphertext,expires).run();
  return cookie("session",handle,Math.ceil((expires-Date.now())/1000));
}
async function session(db,request,secret){
  const handle=read(request,"session");
  if(!handle)return null;
  const hash=await handleHash(handle);
  const row=await db.prepare("SELECT ciphertext,revision FROM broker_sessions WHERE handle_hash=? AND expires>?")
    .bind(hash,Date.now()).first();
  if(!row)return null;
  const bytes=Uint8Array.from(atob(row.ciphertext),c=>c.charCodeAt(0));
  const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:encoder.encode(hash)},await key(secret),bytes.slice(12));
  const data=JSON.parse(new TextDecoder().decode(raw));
  if(data.id && data.deadline>Date.now() && (data.expiry>Date.now() || data.refreshUntil>Date.now()) && ["live","demo"].includes(data.environment))
    return {...data,hash,revision:row.revision};
  return null;
}
async function rotate(db,auth,secret,refresh){
  // Claim one revision before using a single-use refresh grant. A disconnect
  // deletes the row, so even a late broker response cannot revive it.
  const now=Date.now();
  const lock=await db.prepare("UPDATE broker_sessions SET lock_until=?,revision=revision+1 WHERE handle_hash=? AND revision=? AND lock_until<=? AND expires>?")
    .bind(now+30000,auth.hash,auth.revision,now,now).run();
  if(!lock.meta.changes)throw Error("Session changed");
  const next=await refresh();
  const ciphertext=await seal(next,secret,auth.hash);
  const saved=await db.prepare("UPDATE broker_sessions SET ciphertext=?,expires=?,lock_until=0 WHERE handle_hash=? AND revision=?")
    .bind(ciphertext,Math.max(next.expiry,next.refreshUntil||0),auth.hash,auth.revision+1).run();
  if(!saved.meta.changes)throw Error("Disconnected");
}
// Production OAuth has one issuer. The selected trading environment only
// determines where we read account and execution data.
async function exchange(send,client,secret,environment,grant,previous){
  const response=await send("https://live.tradovateapi.com/v1/auth/oauthtoken",{
    method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",
    signal:AbortSignal.timeout(15000),body:JSON.stringify({...grant,client_id:client,client_secret:secret})
  });
  if(!response.ok)throw Error("Authorization failed");
  const data=await response.json();
  const now=Date.now();
  const deadline=previous?.deadline??now+12*60*60*1000;
  const seconds=Number(data.expires_in);
  if(data.error || typeof data.access_token!=="string" || !data.access_token ||
     !Number.isSafeInteger(seconds) || seconds<1 || deadline<=now)throw Error("Invalid grant");
  const expiry=Math.min(deadline,now+seconds*1000);
  const auth={environment,token:data.access_token,expiry,deadline,id:previous?.id??crypto.randomUUID()};
  const refreshSeconds=Number(data.refresh_token_expires_in);
  if(typeof data.refresh_token==="string" && data.refresh_token && Number.isSafeInteger(refreshSeconds) && refreshSeconds>0){
    auth.renewAt=expiry-Math.min(120000,(expiry-now)/4);
    auth.refresh=data.refresh_token;
    auth.refreshUntil=Math.min(deadline,now+refreshSeconds*1000);
  }
  return auth;

}

export async function broker({request,env},send=fetch){
  const url=new URL(request.url);
  const client=env.TRADOVATE_CLIENT_ID,secret=env.TRADOVATE_CLIENT_SECRET;
  const db=env.BROKER_SESSIONS;
  if(!db || url.origin!==host || !client || !secret || env.TRADOVATE_ENABLED!=="true")
    return json({enabled:false},404);
  if(request.method==="GET"){
    const response=redirect();
    const state=read(request,"state");
    const code=url.searchParams.get("code");
    if(!state || state!==url.searchParams.get("state") || !code || code.length>4096)return response;
    const environment=state.split(".")[0];
    if(!["demo","live"].includes(environment))return response;
    try{
      const auth=await exchange(send,client,secret,environment,{
        grant_type:"authorization_code",code,redirect_uri:callback
      });
      response.headers.append("Set-Cookie",await createSession(db,auth,secret));
    }catch{}
    return response;
  }
  if(request.method!=="POST" || request.headers.get("Origin")!==host ||
     request.headers.get("Content-Type")!=="application/json")return json({error:"Invalid request"},403);
  try{
    const {action,environment,account,accountId,sessionId}=await request.json();
    if(action==="start" && ["demo","live"].includes(environment)){
      await forget(db,request);
      const state=environment+"."+crypto.randomUUID();
      const query=new URLSearchParams({response_type:"code",client_id:client,redirect_uri:callback,state});
      const response=json({url:"https://trader.tradovate.com/oauth?"+query});
      response.headers.append("Set-Cookie",cookie("state",state,600,"Lax"));
      response.headers.append("Set-Cookie",cookie("session","",0));
      return response;
    }
    if(action==="stop"){
      await forget(db,request);
      const response=json({ok:true});
      response.headers.append("Set-Cookie",cookie("session","",0));
      response.headers.append("Set-Cookie",cookie("state","",0,"Lax"));
      return response;
    }
    const auth=await session(db,request,secret);
    if(!auth)return json({enabled:true,connected:false},action==="status"?200:401);
    if(action!=="status" && sessionId!==auth.id)return json({error:"Account session changed."},401);
    const renew=auth.refresh && auth.refreshUntil>Date.now() && auth.renewAt<=Date.now();
    if(action==="renew"){
      const response=json({ok:true});
      if(renew){
        await rotate(db,auth,secret,()=>exchange(send,client,secret,auth.environment,{
          grant_type:"refresh_token",refresh_token:auth.refresh
        },auth));
      }
      return response;
    }
    if(renew && (action==="status" || action==="snapshot"))
      return json({renew:true,sessionId:auth.id},409);
    if(auth.expiry<=Date.now())return json({enabled:true,connected:false},action==="status"?200:401);
    if(action==="status"){
      const result=await send("https://"+auth.environment+".tradovateapi.com/v1/account/list",{
        headers:{Authorization:"Bearer "+auth.token},redirect:"error",signal:AbortSignal.timeout(15000)
      });
      if(!result.ok)return json({enabled:true,connected:false});
      const accounts=(await result.json()).map(({id,name})=>({id,name}));
      return json({enabled:true,connected:true,sessionId:auth.id,environment:auth.environment,accounts});
    }
    if(action!=="snapshot" || !Number.isSafeInteger(accountId) || environment!==auth.environment)
      return json({error:"Choose a connected account."},400);
    const snapshot=connect({...auth,account,accountId},send);
    return json(await snapshot());
  }catch{return json({error:"Check your broker session and try again."},502)}
}
export const onRequest=context=>broker(context);
