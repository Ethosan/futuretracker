import test from "node:test";
import assert from "node:assert/strict";
import {sandboxBilling} from "../functions/api/billing.js";

function fixture(action,overrides={},subscriptions=[]){
  const env={STRIPE_TEST_SECRET:"sk_test_fixture",FLOE_TEST_CUSTOMERS:'{"g:1":"cus_Test"}',
    STRIPE_TEST_MONTHLY:"price_M",STRIPE_TEST_ANNUAL:"price_A",FLOE_TEST_ORIGIN:"https://preview.example",...overrides};
  const request=new Request("https://preview.example/api/billing",{method:"POST",
    headers:{Origin:"https://preview.example","Content-Type":"application/json"},
    body:JSON.stringify({action,customer:"cus_Other",amount:1,return_url:"https://untrusted.example"})});
  const calls=[];
  const run=(user="g:1")=>sandboxBilling({env,request},async()=>user,async(url,options)=>{
    calls.push({url,options});
    if(url.includes("/subscriptions?"))return Response.json({data:subscriptions});
    if(url.includes("/prices/"))return Response.json({active:true,livemode:false,currency:"usd",
      unit_amount:899,recurring:{interval:"month",interval_count:1}});
    return Response.json({url:url.includes("billing_portal")?"https://billing.stripe.com/test":"https://checkout.stripe.com/test"});
  });
  return {calls,run};
}
test("billing stays off for live keys, unknown users and unexpected origins",async()=>{
  for(const settings of [{STRIPE_TEST_SECRET:"sk_live_fake"},{FLOE_TEST_ORIGIN:"https://elsewhere.example"},
      {FLOE_TEST_CUSTOMERS:'{"g:1":"cus_Test","g:2":"cus_Test"}'}]){
    const {run,calls}=fixture("monthly",settings);
    assert.equal((await run()).status,404);
    assert.equal(calls.length,0);
  }
  assert.equal((await fixture("monthly").run(null)).status,401);
  assert.equal((await fixture("monthly").run("g:2")).status,404);
});
test("sandbox checkout fixes price, return URL and customer on server",async()=>{
  const {run,calls}=fixture("monthly");
  assert.equal((await run()).status,200);
  const body=calls.at(-1).options.body;
  assert.equal(body.get("customer"),"cus_Test");
  assert.equal(body.get("line_items[0][price]"),"price_M");
  assert.equal(body.get("success_url"),"https://preview.example/app#settings");
  assert.equal((await fixture("annual").run()).status,409);
});
test("existing subscribers can manage their test subscription without paying twice",async()=>{
  const subs=[{customer:"cus_Test",livemode:false,status:"active",items:{data:[{price:{id:"price_M"}}]}}];
  assert.deepEqual(await (await fixture("status",{},subs).run()).json(),{sandbox:true,pro:true,manage:true});
  assert.equal((await fixture("monthly",{},subs).run()).status,409);
  const {calls,run}=fixture("portal",{},subs);
  assert.equal((await run()).status,200);
  assert.equal(calls[0].options.body.get("customer"),"cus_Test");
});
