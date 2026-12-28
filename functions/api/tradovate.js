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
async function seal(data,secret){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(secret),encoder.encode(JSON.stringify(data)));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(cipher))).replace(/=+$/,"");
}
async function session(request,secret){
  try{
    const bytes=Uint8Array.from(atob(read(request,"session")),c=>c.charCodeAt(0));
    const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)},await key(secret),bytes.slice(12));
    const data=JSON.parse(new TextDecoder().decode(raw));
    if(data.expiry>Date.now() && ["live","demo"].includes(data.environment))return data;
  }catch{}
  return null;
}

export async function broker({request,env},send=fetch){
  const url=new URL(request.url);
  const client=env.TRADOVATE_CLIENT_ID,secret=env.TRADOVATE_CLIENT_SECRET;
  if(url.origin!==host || !client || !secret || env.TRADOVATE_ENABLED!=="true")
    return json({enabled:false},404);
  if(request.method==="GET"){
    const response=redirect();
    const state=read(request,"state");
    const code=url.searchParams.get("code");
    if(!state || state!==url.searchParams.get("state") || !code || code.length>4096)return response;
    const environment=state.split(".")[0];
    if(!["demo","live"].includes(environment))return response;
    try{
      const tokenResponse=await send("https://"+environment+".tradovateapi.com/v1/auth/oauthtoken",{
        method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",
        signal:AbortSignal.timeout(15000),body:JSON.stringify({grant_type:"authorization_code",code,
          redirect_uri:callback,client_id:client,client_secret:secret})
      });
      const data=await tokenResponse.json();
      if(!tokenResponse.ok || data.error || !data.access_token || !(Number(data.expires_in)>0))return response;
      const age=Math.min(4800,Math.floor(Number(data.expires_in)));
      const value=await seal({environment,token:data.access_token,expiry:Date.now()+age*1000},secret);
      if(value.length<3800)response.headers.append("Set-Cookie",cookie("session",value,age));
    }catch{}
    return response;
  }
  if(request.method!=="POST" || request.headers.get("Origin")!==host ||
     request.headers.get("Content-Type")!=="application/json")return json({error:"Invalid request"},403);
  try{
    const {action,environment,account,accountId}=await request.json();
    if(action==="start" && ["demo","live"].includes(environment)){
      const state=environment+"."+crypto.randomUUID();
      const query=new URLSearchParams({response_type:"code",client_id:client,redirect_uri:callback,state});
      const response=json({url:"https://trader.tradovate.com/oauth?"+query});
      response.headers.append("Set-Cookie",cookie("state",state,600,"Lax"));
      response.headers.append("Set-Cookie",cookie("session","",0));
      return response;
    }
    if(action==="stop"){
      const response=json({ok:true});
      response.headers.append("Set-Cookie",cookie("session","",0));
      response.headers.append("Set-Cookie",cookie("state","",0,"Lax"));
      return response;
    }
    const auth=await session(request,secret);
    if(!auth)return json({enabled:true,connected:false},action==="status"?200:401);
    if(action==="status"){
      const result=await send("https://"+auth.environment+".tradovateapi.com/v1/account/list",{
        headers:{Authorization:"Bearer "+auth.token},redirect:"error",signal:AbortSignal.timeout(15000)
      });
      if(!result.ok)return json({enabled:true,connected:false});
      const accounts=(await result.json()).map(({id,name})=>({id,name}));
      return json({enabled:true,connected:true,environment:auth.environment,accounts});
    }
    if(action!=="snapshot" || !Number.isSafeInteger(accountId) || environment!==auth.environment)
      return json({error:"Choose a connected account."},400);
    const snapshot=connect({...auth,account,accountId},send);
    return json(await snapshot());
  }catch{return json({error:"Check your broker session and try again."},502)}
}
export const onRequest=context=>broker(context);
