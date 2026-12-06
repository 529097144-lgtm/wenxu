import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";

const script=readFileSync(new URL("../dist/autosave.js",import.meta.url),"utf8");
function editor() {
  const journal=new Map();
  const timers=new Map();
  const element={textContent:"",classList:{toggle(){}}};
  let nextId=0;
  let nextTimer=0;
  const state={data:{docs:[{title:"旧标题"}]},revision:"saved-version",timer:null};
  const context=vm.createContext({
    C:{uid:()=>String(++nextId),clone:structuredClone},state,backupName:"test",
    localStorage:{
      get length(){return journal.size;},
      key:index=>Array.from(journal.keys())[index],
      getItem:key=>journal.get(key) ?? null,
      setItem:(key,value)=>journal.set(key,value),
      removeItem:key=>journal.delete(key)
    },
    q:()=>element,shell(){},notify(){},
    setTimeout:(fn,delay)=>{timers.set(++nextTimer,{fn,delay});return nextTimer;},
    clearTimeout:id=>timers.delete(id)
  });
  vm.runInContext(script,context);
  context.diskRecoveries=async()=>[];
  return {context,state,journal,timers};
}

test("an exit flush waits for in-flight and newer edits",async()=>{
  const {context,state,journal,timers}=editor();
  const written=[];
  let firstCommit;
  context.commitLocal=async record=>{
    written.push({title:record.data.docs[0].title,base:record.base,id:record.id});
    if (written.length===1) await new Promise(resolve=>{firstCommit=resolve;});
  };
  state.data.docs[0].title="写入中";
  context.mark();
  const timer=state.timer;
  context.mark();
  assert.equal(state.timer,timer);
  assert.equal(timers.size,1);
  const saving=context.save();
  state.data.docs[0].title="最后修改";
  context.mark();
  const closing=context.saveBeforeExit();
  assert.equal(JSON.parse([...journal.values()][0]).data.docs[0].title,"最后修改");
  firstCommit();
  assert.equal(await closing,true);
  assert.equal(await saving,true);
  assert.deepEqual(written.map(item=>item.title),["写入中","最后修改"]);
  assert.equal(written[1].base,written[0].id);
  assert.equal(state.dirty,false);
  assert.equal(journal.size,0);
});

test("a failed write keeps a recoverable draft and can be retried",async()=>{
  const {context,state,journal,timers}=editor();
  context.commitLocal=async()=>{throw new Error("storage temporarily unavailable");};
  context.mark();
  assert.equal(await context.save(),false);
  assert.equal(state.saveError,true);
  assert.equal([...timers.values()][0].delay,2000);
  const pending=await context.findPending({revision:state.revision,data:null});
  assert.equal(pending.data.docs[0].title,"旧标题");
  assert.equal(journal.size,1);
  context.commitLocal=async()=>{};
  assert.equal(await context.save(),true);
  assert.equal(state.saveError,false);
  assert.equal(journal.size,0);
});

test("a recovered draft based on an older version never overwrites the newer one",async()=>{
  const {context,state}=editor();
  const record={id:"recovery",writer:"other-tab",at:100,base:"old-version",data:state.data};
  context.diskRecoveries=async()=>[record];
  const pending=await context.findPending({revision:state.revision,data:null});
  context.resumePending(pending,state.revision);
  assert.equal(state.conflict,true);
  let commitAttempted=false;
  context.commitLocal=async()=>{commitAttempted=true;};
  context.keepPending=async()=>{};
  assert.equal(await context.save(),false);
  assert.equal(commitAttempted,false);
});
