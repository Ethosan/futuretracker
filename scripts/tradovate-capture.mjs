// Local read-only companion. Never use a browser session cookie or a trading password.
import { mkdir,writeFile,rename } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { connect } from "../functions/_lib/tradovate.js";
export { connect };

async function main(){
  const [environment,account,folder]=process.argv.slice(2);
  if(!folder)throw Error("Expected environment, account name and dedicated output folder.");
  const snapshot=connect({environment,account,token:process.env.FLOE_TRADOVATE_TOKEN});
  const dir=resolve(folder),file=resolve(dir,"Floe-"+environment+"-"+account+".csv");
  await mkdir(dir,{recursive:true,mode:0o700});
  let previous;
  do{
    const {csv,count,skipped}=await snapshot();
    if(csv!==previous){
      await writeFile(file+".tmp",csv,{mode:0o600,flag:"wx"});
      await rename(file+".tmp",file);
      previous=csv;
    }
    console.log(new Date().toISOString(),count,"matched pairs ·",skipped,"incomplete or unsupported · gross USD before fees");
    await new Promise(done=>setTimeout(done,30000));
  }while(true);
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().catch(error=>{console.error("Capture stopped.",error.message);process.exitCode=1});
