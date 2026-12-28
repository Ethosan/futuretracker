// Stripe sandbox only. Each tester must have an explicitly mapped test customer.
// The browser never supplies a customer, amount, price ID or return URL.
import { userFromRequest } from "../_lib/auth.js";

const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const fail=(error,status)=>reply({error},status);
const unavailable=()=>fail("Billing is unavailable.",404);
const allowedUrl=(url,host)=>{
  const target=new URL(url);
  if(target.origin!=="https://"+host)throw Error("Invalid Stripe destination");
  return target.href;
};

export async function sandboxBilling({request,env},identify=userFromRequest,send=fetch) {
  const key=env.STRIPE_TEST_SECRET;
  if(!key?.startsWith("sk_test_") || !env.FLOE_TEST_CUSTOMERS) return unavailable();
  const origin=new URL(request.url).origin;
  if(request.headers.get("origin")!==origin || origin!==env.FLOE_TEST_ORIGIN) return unavailable();
  if(request.headers.get("content-type")!=="application/json")return fail("Expected JSON.",415);
  try{
    const user=await identify(request,env);
    if(!user)return fail("Sign in to Floe cloud.",401);
    const map=JSON.parse(env.FLOE_TEST_CUSTOMERS);
    const customer=map[user];
    if(!/^cus_[a-zA-Z0-9]+$/.test(customer) || Object.values(map).filter(c=>c===customer).length!==1)return unavailable();
    const {action}=await request.json();
    const plans={monthly:env.STRIPE_TEST_MONTHLY,annual:env.STRIPE_TEST_ANNUAL};
    if(!["status","portal","monthly","annual"].includes(action))return fail("Unknown action.",400);
    const stripe=async(path,params,nonce)=>{
      const response=await send("https://api.stripe.com/v1/"+path,{
        method:params?"POST":"GET",redirect:"error",signal:AbortSignal.timeout(12000),
        headers:{Authorization:"Bearer "+key,...(nonce?{"Idempotency-Key":nonce}:{})},
        body:params?new URLSearchParams(params):undefined
      });
      if(!response.ok)throw Error("Stripe unavailable");
      return response.json();
    };
    const home=origin+"/app#settings";
    if(action==="portal"){
      const session=await stripe("billing_portal/sessions",{customer,return_url:home});
      return reply({url:allowedUrl(session.url,"billing.stripe.com")});
    }
    const subscriptions=await stripe("subscriptions?customer="+customer+"&status=all&limit=100");
    if(subscriptions.has_more)throw Error("Subscription list too large");
    const open=subscriptions.data.filter(s=>!["canceled","incomplete_expired"].includes(s.status));
    const pro=open.some(s=>s.livemode===false && s.customer===customer &&
      ["active","trialing"].includes(s.status) && s.items.data.some(item=>item.price.id &&
        Object.values(plans).includes(item.price.id)));
    if(action==="status")return reply({sandbox:true,pro,manage:open.length>0});
    if(open.length)return fail("Manage your existing subscription first.",409);
    const price=plans[action];
    if(!/^price_[a-zA-Z0-9]+$/.test(price))return unavailable();
    const details=await stripe("prices/"+price);
    if(details.livemode!==false || !details.active || details.currency!=="usd" ||
       details.unit_amount!==(action==="monthly"?899:7999) ||
       details.recurring?.interval!==(action==="monthly"?"month":"year") ||
       details.recurring.interval_count!==1)return fail("Test price mismatch.",409);
    const bucket=Math.floor(Date.now()/600000);
    const session=await stripe("checkout/sessions",{
      customer,mode:"subscription","line_items[0][price]":price,"line_items[0][quantity]":"1",
      success_url:home,cancel_url:home
    },"sandbox-"+customer+"-"+bucket);
    return reply({url:allowedUrl(session.url,"checkout.stripe.com")});
  }catch{return fail("Could not connect to the billing sandbox.",502)}
}
export const onRequestPost=context=>sandboxBilling(context);
