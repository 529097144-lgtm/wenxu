const saveWriter = C.uid();
const saveDelay = 300;
const saveClock = new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
let savingDraft;
let restoredDraft;
let stagedDraft;

const recoveryPrefix = () => "pending:"+(state.server?"cli:":"local:");
const diskKey = record => recoveryPrefix()+record.writer;
const journalKey = record => backupName+":"+diskKey(record);
const draftSnapshot = () => ({id:state.pendingId,writer:saveWriter,at:state.changedAt,base:state.revision,data:state.data});
class DraftConflict extends Error {}

async function updateDisk(apply) {
  const db=await storage();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("records","readwrite");
    const fail=error=>{reject(error);tx.abort();};
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error);
    tx.onabort=()=>reject(tx.error ?? Error("草稿保存已中断"));
    apply(tx.objectStore("records"),fail);
  });
}
async function readLocalWorkspace() {
  const data=await fromDisk();
  return {data,revision:data?.autosaveId ?? "",savedAt:data?.autosaveAt ?? 0};
}
function commitLocal(record,savedAt) {
  return updateDisk((store,fail)=>{
    const read=store.get("local");
    read.onsuccess=()=>{
      if ((read.result?.autosaveId ?? "")!==record.base) {
        fail(new DraftConflict());
        return;
      }
      store.put({...record.data,autosaveId:record.id,autosaveAt:savedAt},"local");
    };
  });
}
async function commitServer(record) {
  const response=await fetch("/api/workspace",{method:"PUT",headers:{"Content-Type":"application/json","X-Wenxu-Client":"studio"},
    body:JSON.stringify({revision:record.base,data:record.data})});
  if (response.status===409) throw new DraftConflict();
  if (!response.ok) throw Error("CLI 保存失败");
  return (await response.json()).revision;
}

function readJournal(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}
function writeJournal(record) {
  try { localStorage.setItem(journalKey(record),JSON.stringify(record));return true; }
  catch { return false; }
}
function removeJournal(record) {
  try {
    const key=journalKey(record);
    if (readJournal(key)?.id===record.id) localStorage.removeItem(key);
  } catch {}
}
async function keepPending(record) {
  try {
    await updateDisk(store=>store.put(record,diskKey(record)));
    stagedDraft=record;
  } catch {
    if (writeJournal(record)) stagedDraft=record;
  }
}
async function removePending(record) {
  if (!record) return;
  removeJournal(record);
  await updateDisk(store=>{
    const read=store.get(diskKey(record));
    read.onsuccess=()=>{if (read.result?.id===record.id) store.delete(diskKey(record));};
  }).catch(()=>{});
}
async function diskRecoveries() {
  const db=await storage();
  return new Promise((resolve,reject)=>{
    const prefix=recoveryPrefix();
    const request=db.transaction("records").objectStore("records").getAll(IDBKeyRange.bound(prefix,prefix+"\uffff"));
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function findPending(workspace) {
  const records=await diskRecoveries().catch(()=>[]);
  try {
    const prefix=backupName+":"+recoveryPrefix();
    for (let i=0;i<localStorage.length;i++) {
      const key=localStorage.key(i);
      if (key?.startsWith(prefix)) records.push(readJournal(key));
    }
  } catch {}
  const seen=new Set();
  const eligible=records.filter(record=>record?.id && record.writer && Array.isArray(record.data?.docs))
    .sort((a,b)=>b.at-a.at);
  for (const record of eligible) {
    if (seen.has(record.id)) continue;
    seen.add(record.id);
    const committed=state.server ? workspace.revision>record.base && JSON.stringify(workspace.data)===JSON.stringify(record.data)
      : workspace.revision===record.id;
    if (!committed) return record;
    await removePending(record);
  }
  return null;
}
function resumePending(record,revision) {
  restoredDraft=record;
  state.pendingId=record.id;
  state.changedAt=record.at;
  state.dirty=true;
  state.conflict=record.base!==revision;
  notify(state.conflict?"已恢复未保存的修改。底栏可处理较新的草稿版本。":"已恢复上次未写入的草稿。");
  status();
  if (!state.conflict) scheduleSave();
}

function status() {
  const warning=state.conflict || state.saveError;
  const saved=state.savedAt?"已自动保存 "+saveClock.format(state.savedAt):"自动保存已开启";
  const label=state.conflict?"草稿版本有更新":state.writing?"正在自动保存":state.saveError?"自动保存失败，正在重试":state.dirty?"等待自动保存":saved;
  const view=q("#header-save");
  const labelText=q("#save-label");
  if (labelText.textContent!==label) labelText.textContent=label;
  view.classList.toggle("warn",warning);
  shell("#sub-save",state.server?"CLI 工作区":"本地草稿");
  const connection=q("#connection");
  connection.textContent=state.conflict?"草稿版本有更新 · 点击处理":label;
  connection.disabled=!state.conflict;
}
function scheduleSave(delay=saveDelay) {
  if (state.timer!==null || savingDraft) return;
  state.timer=setTimeout(save,delay);
}
function mark() {
  state.dirty=true;
  state.pendingId=C.uid();
  state.changedAt=Date.now();
  scheduleSave();
  status();
}
function save() {
  clearTimeout(state.timer);
  state.timer=null;
  if (savingDraft) return savingDraft;
  if (!state.data || !state.dirty) return Promise.resolve(true);
  state.writing=true;
  status();
  savingDraft=flushDrafts().finally(()=>{
    state.writing=false;
    savingDraft=null;
    if (state.saveError && state.dirty && !state.conflict) scheduleSave(2000);
    status();
  });
  return savingDraft;
}
async function flushDrafts() {
  while (state.dirty) {
    const record={...draftSnapshot(),data:C.clone(state.data)};
    try {
      if (state.server || state.conflict) await keepPending(record);
      if (!state.conflict) {
        if (state.server) state.revision=await commitServer(record);
        else {
          await commitLocal(record,Date.now());
          state.revision=record.id;
        }
        state.savedAt=Date.now();
        state.saveError=false;
        if (stagedDraft?.id===record.id) {
          await removePending(stagedDraft);
          stagedDraft=null;
        }
        await removePending(restoredDraft);
        restoredDraft=null;
        removeJournal(record);
      }
    } catch (error) {
      if (!(error instanceof DraftConflict)) {
        state.saveError=true;
        writeJournal(draftSnapshot());
        return false;
      }
      state.conflict=true;
      await keepPending(record);
      notify("其他窗口或 CLI 已保存新版本。点击底栏可处理当前修改。");
    }
    if (record.id!==state.pendingId) continue;
    if (state.conflict) return false;
    state.dirty=false;
  }
  return true;
}
function saveBeforeExit() {
  if (state.data && state.dirty) writeJournal(draftSnapshot());
  return save().then(ok=>ok || stagedDraft?.id===state.pendingId ||
    restoredDraft?.id===state.pendingId || readJournal(journalKey({writer:saveWriter}))?.id===state.pendingId);
}
async function discardPending() {
  await removePending(stagedDraft);
  await removePending(restoredDraft);
  removeJournal(draftSnapshot());
  restoredDraft=null;
  stagedDraft=null;
}
