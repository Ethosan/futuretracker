// Extension-origin IndexedDB can clone directory handles. Never put this
// metadata in chrome.storage.local, which is the journal delivery queue.
globalThis.floeFolder = (() => {
  let database;
  function open() {
    return database ||= new Promise((resolve,reject)=>{
      const req=indexedDB.open("floe-folders",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("connections");
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  }
  async function access(write,fn) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("connections",write?"readwrite":"readonly");
      const store=tx.objectStore("connections"),req=store.get("last");
      let result;
      req.onsuccess=()=>{
        try{result=fn(req.result,store)}catch{tx.abort()}
      };
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(Error("Could not access saved folder settings."));
    });
  }
  return {
    read:()=>access(false,v=>v),
    remember:record=>access(true,(_,store)=>{store.put(record,"last")}),
    update:(id,files)=>access(true,(current,store)=>{
      if(current?.id===id)store.put({...current,files},"last");
    }),
    forget:id=>access(true,(current,store)=>{
      if(current?.id===id)store.delete("last");
    })
  };
})();
