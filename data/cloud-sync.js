// 独立静态页共用一个私有仓库。同步基准和撤销副本仅留在当前浏览器。
(() => {
  'use strict';
  const file='splat3-helper.json', app='SplatoonGearBulidHelper';
  const repoKey='gbh.cloud.repo', baseKey='gbh.cloud.base', undoKey='gbh.cloud.undo';
  const dbKey=GEAR_DATA.KEY;
  const keys=[STORE_KEY,dbKey,PLAN_KEY,'splat3_targets_v1','splat3_favorite_builds',
    'splat3_exp_per_match','splat3_route_weights_v1','splat3_summary_custom',
    'splat3_build_v3','splat3_build_effects','splat3_build_tac','splat3_build_weapon','splat3_comp_v1'];
  const el=id=>document.getElementById(id);
  const repo=el('cloudRepo'),token=el('cloudToken'),forget=el('cloudForget');
  const dialog=el('cloudDialog'),body=el('cloudBody'),actions=el('cloudActions');
  const status=el('cloudStatus'),summary=el('cloudSummary');
  const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
  const date=s=>new Date(s).toLocaleString('zh-CN',{hour12:false});
  const validSha=s=>typeof s==='string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(s);
  const object=v=>v && typeof v==='object' && !Array.isArray(v);
  const fail=message=>{throw new Error(message);};
  const msg=(text,error=false)=>{status.textContent=text;status.dataset.error=String(error);};
  const now=()=>new Date().toISOString();
  let credential='',busy=false;
  const remember=el('cloudRemember'),eye=el('cloudEye'),note=el('cloudTokenNote');
  const validToken=value=>/^github_pat_[A-Za-z0-9_]+$/.test(value);
  // 与备份用的 localStorage、同步数据白名单分开。密钥不可导出，但同源脚本仍可调用解密。
  const scope=location.pathname.replace(/\/index\.html$/,'/');
  const aad=encoder.encode(scope);
  function tokenRecord(mode,record){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('gbh-credentials',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('tokens');
      open.onerror=()=>reject(open.error);
      open.onblocked=()=>reject(new Error('blocked'));
      open.onsuccess=()=>{
        const db=open.result;
        try{
          const tx=db.transaction('tokens',mode==='read'?'readonly':'readwrite');
          const store=tx.objectStore('tokens');
          const op=mode==='read'?store.get(scope):mode==='save'?store.put(record,scope):store.delete(scope);
          tx.oncomplete=()=>resolve(op.result);
          tx.onabort=()=>reject(tx.error);
        }catch(e){reject(e);}
        finally{db.close();}
      };
    });
  }
  function visible(show){
    token.type=show?'text':'password';
    if(credential)token.value=show?credential:'';
    token.placeholder=credential?'********':'粘贴 Fine-grained Token';
    eye.setAttribute('aria-pressed',String(show));
    eye.title=show?'隐藏 Token':'显示 Token';
    eye.setAttribute('aria-label',eye.title);
  }
  function hide(){visible(false);}
  function clearPage(){
    credential='';token.value='';forget.hidden=true;hide();
  }
  let queue=Promise.resolve(),revision=0;
  function persist(){
    const value=remember.checked?(token.value.trim()||credential):'';
    const id=++revision;
    note.textContent=validToken(value)?'正在保存到本机…':'';
    queue=queue.then(async()=>{
      if(id!==revision)return;
      if(validToken(value)){
        const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,encoder.encode(value));
        if(id!==revision)return;
        await tokenRecord('save',{key,iv,ciphertext});
        if(id===revision)note.textContent='Token 已保存在此浏览器，不随存档导出或同步。';
      }else{
        await tokenRecord('delete');
        if(id===revision)note.textContent=remember.checked?'输入有效格式的 Token 后自动保存。':'已删除本机保存的 Token。';
      }
    }).catch(()=>{
      if(id!==revision)return;
      remember.checked=!validToken(value);
      note.textContent=validToken(value)?'浏览器未能保存 Token，当前页面仍可使用。':
        '未能确认已删除保存的 Token，请检查浏览器的站点存储权限。';
    });
    return queue;
  }
  async function recall(){
    const id=++revision;
    try{
      const record=await tokenRecord('read');
      if(!record||id!==revision)return;
      const {key,iv,ciphertext}=record;
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,ciphertext);
      if(id!==revision)return;
      const value=decoder.decode(data);
      if(!validToken(value))throw new Error('invalid');
      credential=value;remember.checked=true;forget.hidden=false;hide();
      note.textContent='已载入此浏览器记住的 Token。';
    }catch{
      if(id===revision)note.textContent='无法读取本机保存的 Token，请重新输入。';
    }
  }
  async function forgetToken(){
    const stored=remember.checked;
    clearPage();remember.checked=false;
    if(stored)await persist();
    else {revision++;note.textContent='';}
  }
  function initial(){
    const base=JSON.parse(localStorage.getItem(baseKey)||'null');
    repo.value=localStorage.getItem(repoKey)||window.GBH_DEFAULT_REPO||'';
    msg(base?'上次同步基准 · '+base.repo+' · '+date(base.at)+' · '+base.sha.slice(0,8):
      '首次同步请从进度最新的本机开始。');
  }
  initial();
  eye.append(el('skEye').querySelector('svg').cloneNode(true));
  eye.onclick=()=>visible(token.type==='password');
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
  document.addEventListener('click',e=>{if(e.target.closest('.nav[data-view]'))hide();});
  window.addEventListener('blur',hide);
  window.addEventListener('pagehide',clearPage);
  window.addEventListener('pageshow',e=>{if(e.persisted)queue=recall();});
  forget.onclick=async()=>{await forgetToken();msg('已清除本页面的令牌。');};
  remember.onchange=()=>{hide();persist();};
  token.oninput=()=>{
    credential='';forget.hidden=!token.value;
    token.placeholder='粘贴 Fine-grained Token';
    if(remember.checked)persist();
    else revision++;
  };
  queue=recall();
  repo.oninput=()=>{summary.textContent='';msg('请检查仓库权限和版本。');};

  // 不以启动时写入的时间或临时卡片编号判断进度。只同步明确列出的业务字段。
  function localSave(){
    const data={};
    for(const k of keys){
      const value=localStorage.getItem(k);
      if(value!==null)data[k]=value;
    }
    if(!data[STORE_KEY])fail('未找到本机存档，请先导出本机数据检查。');
    return {app,v:1,cloudVersion:1,savedAt:now(),data};
  }
  function canonical(d){
    if(d?.app!==app || d.v!==1 || d.cloudVersion!==1 || !object(d.data) ||
       !Number.isFinite(Date.parse(d.savedAt)))fail('存档格式或版本不兼容，已停止同步。');
    const data=d.data;
    if(Object.keys(data).some(k=>!keys.includes(k)||typeof data[k]!=='string'))
      fail('存档包含未识别的项目，请核对两端网页版本。');
    const store=JSON.parse(data[STORE_KEY]);
    if(store?.v!==1 || ![store.gears,store.dones].every(list=>Array.isArray(list) &&
      list.every(g=>object(g)&&typeof g.name==='string'&&(!g.steps||Array.isArray(g.steps)&&g.steps.every(object)))))
      fail('装备制作清单损坏，未覆盖存档。');
    const db=dbKey in data?JSON.parse(data[dbKey]):{gear:{}};
    if(!object(db?.gear) || !Object.values(db.gear).every(object) ||
        db.seedHistory!=null && (!Array.isArray(db.seedHistory)||!db.seedHistory.every(object)))
      fail('装备库或种子历史损坏，未覆盖存档。');
    for(const k of ['splat3_targets_v1','splat3_favorite_builds','splat3_comp_v1']){
      if(k in data && !Array.isArray(JSON.parse(data[k])))fail('配装或目标记录损坏。');
    }
    for(const k of ['splat3_summary_custom','splat3_build_v3','splat3_build_effects','splat3_route_weights_v1']){
      if(k in data)JSON.parse(data[k]);
    }
    const clean=list=>list.map(({_k,drink,...g})=>g);
    return JSON.stringify(keys.map(k=>k===STORE_KEY?[clean(store.gears),clean(store.dones)]:data[k]));
  }
  async function hash(d){
    if(!window.crypto?.subtle)fail('请使用 HTTPS 网页，或在电脑上用 Chrome / Edge 打开本地 index.html。');
    const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(canonical(d)));
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  }
  function describe(d){
    const store=JSON.parse(d.data[STORE_KEY]),db=JSON.parse(d.data[dbKey]||'{"gear":{}}');
    return '装备 '+Object.keys(db.gear).length+' · 待完成 '+store.gears.length+' · 已完成 '+store.dones.length+
      ' · 种子历史 '+(db.seedHistory?.length||0)+' · 备忘录 '+(d.data[PLAN_KEY]?.length||0)+' 字';
  }
  function encode(d){
    const bytes=encoder.encode(JSON.stringify(d));
    let binary='';
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(binary);
  }
  function decode(blob){
    if(blob?.encoding!=='base64'||!blob.content)fail('无法读取云端存档内容。');
    const bytes=Uint8Array.from(atob(blob.content),c=>c.charCodeAt(0));
    const d=JSON.parse(decoder.decode(bytes));
    canonical(d);
    return d;
  }
  async function request(ctx,path='',payload,allowMissing=false){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
      const headers={Authorization:'Bearer '+credential,Accept:'application/vnd.github+json'};
      if(payload)headers['Content-Type']='application/json';
      const res=await fetch('https://api.github.com/repos/'+ctx.repo+path,{
        method:payload?'PUT':'GET',headers,body:payload?JSON.stringify(payload):undefined,
        redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal
      });
      if(allowMissing && res.status===404)return null;
      if(allowMissing && res.status===409 && /repository is empty/i.test((await res.json()).message))return null;
      if(res.status===401){await forgetToken();fail('Token 无效或已过期，请重新输入。');}
      if(res.status===403||res.status===429)fail('GitHub 拒绝访问或请求过于频繁。请核对 Contents 读写权限，稍后重试。');
      if(res.status===404)fail('找不到仓库或版本，请核对仓库名和 Token 的授权范围。');
      if(res.status===409||res.status===422)fail('云端版本有变化或仓库限制写入。请重新检查版本，空仓库可先创建 README。');
      if(!res.ok)fail('GitHub 请求失败（HTTP '+res.status+'），请重新检查版本。');
      return await res.json();
    }finally{clearTimeout(timer);}
  }
  async function connect(){
    const name=repo.value.trim().replace(/^git@github\.com:|^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/i,'');
    if(!/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(name)||/\/\.{1,2}$/.test(name))
      fail('请输入 GitHub 用户名/仓库名，也可粘贴 SSH 仓库地址。');
    if(token.value.trim()){
      credential=token.value.trim();forget.hidden=false;
    }
    hide();
    if(!credential)fail('请粘贴此私有仓库的 Fine-grained Token。');
    if(!validToken(credential)){await forgetToken();fail('请使用以 github_pat_ 开头的 Fine-grained Token。');}
    const ctx={repo:name};
    const info=await request(ctx);
    if(info.private!==true || info.full_name?.toLowerCase()!==name.toLowerCase() || !info.id || !info.default_branch)
      fail('仅允许同步到指定的私有仓库，请核对仓库名称和可见性。');
    ctx.repo=info.full_name;ctx.id=info.id;ctx.branch=info.default_branch;
    repo.value=ctx.repo;localStorage.setItem(repoKey,ctx.repo);
    return ctx;
  }
  async function metadata(ctx,ref){
    // 只查根目录的版本号，避免每次轮询都下载完整 JSON。缺少目录信息才直接查文件。
    const query='?ref='+encodeURIComponent(ref||ctx.branch);
    const root=await request(ctx,'/contents'+query,null,!ref);
    const entries=Array.isArray(root)?root:root?.entries;
    let meta=Array.isArray(entries)?entries.find(row=>row.path===file||row.name===file):null;
    if(!meta && (!Array.isArray(entries)||entries.length>=1000))
      meta=await request(ctx,'/contents/'+file+query,null,!ref);
    if(!meta){
      if(ref)fail('此历史版本中没有 '+file+'，请选择更早的提交。');
      return null;
    }
    if(Array.isArray(meta)||meta.type==='dir')fail(file+' 是目录，请核对仓库根目录的文件名。');
    if(meta.type && meta.type!=='file')fail(file+' 不是普通文件，GitHub 返回类型为 '+String(meta.type).slice(0,24)+'。');
    if(!validSha(meta.sha))fail('GitHub 未返回有效的文件版本号（SHA 长度 '+String(meta.sha||'').length+'）。请检查仓库和网络代理。');
    if(meta.size>10*1024*1024)fail('云端存档大小为 '+(meta.size/1048576).toFixed(2)+' MB，超过 10 MB 读取上限。');
    return meta;
  }
  async function readCloud(ctx,ref,known){
    const meta=await metadata(ctx,ref);
    if(!meta)return null;
    if(known?.sha===meta.sha && known.hash)return {sha:meta.sha,hash:known.hash};
    const blob=meta.encoding==='base64'?meta:await request(ctx,'/git/blobs/'+meta.sha);
    if(blob.sha!==meta.sha)fail('文件版本不匹配，请再检查一次。');
    const save=decode(blob);
    return {save,sha:meta.sha,hash:await hash(save)};
  }
  function baseline(ctx,remote){
    return JSON.stringify({...ctx,sha:remote.sha,hash:remote.hash,at:now()});
  }
  function compare(ctx,local,remote){
    const base=JSON.parse(localStorage.getItem(baseKey)||'null');
    const linked=base && base.id===ctx.id && base.branch===ctx.branch;
    if(!remote)return linked?'deleted':'empty';
    if(local.hash===remote.hash)return 'same';
    if(!linked)return 'first';
    if(base.hash===local.hash)return 'pull';
    if(base.sha===remote.sha||base.hash===remote.hash)return 'push';
    return 'conflict';
  }
  const labels={empty:'云端还没有存档',deleted:'云端文件已被移除',first:'首次连接，两端内容不同',
    same:'本机与云端一致',push:'本机有新进度',pull:'云端有新进度',conflict:'两端都有修改，已暂停同步'};
  // 每个浏览器独立设置。首次连接、冲突和恢复都需要人工确认方向。
  const auto=el('cloudAuto'),minutes=el('cloudMinutes'),autoNote=el('cloudAutoNote'),notice=el('cloudAlert');
  const autoKey='gbh.cloud.auto',minutesKey='gbh.cloud.minutes',holdKey='gbh.cloud.hold';
  const resumeKey='gbh.cloud.resume';
  let ticker,debounce,retry,editTimer,changed=0;
  const baseRecord=()=>JSON.parse(localStorage.getItem(baseKey)||'null');
  function autoStatus(){
    const hold=localStorage.getItem(holdKey);
    minutes.disabled=!auto.checked;
    autoNote.textContent=!auto.checked?'已关闭，仅手动同步':hold?hold+'，请点「一键同步」确认':
      !baseRecord()?'首次请点「一键同步」':!credential && !token.value?'等待输入 Token':'保存操作后 2 秒同步';
    notice.hidden=!auto.checked || !hold;
    notice.textContent=hold?'同步暂停 · '+hold+' · 前往设置':'';
  }
  notice.onclick=()=>{
    document.querySelector('.nav[data-view="settings"]').click();
    el('cloudSync').scrollIntoView({block:'center'});
    notice.hidden=true;
  };
  function linked(base){
    return auto.checked && !document.hidden && navigator.onLine!==false && !localStorage.getItem(holdKey) &&
      base?.hash && base.repo===repo.value.trim() && validToken(credential||token.value.trim()) &&
      ![repo,token].includes(document.activeElement);
  }
  function edited(){
    return document.activeElement?.matches('input:not([type="checkbox"]):not([type="radio"]),textarea,select,[contenteditable="true"]') ||
      document.querySelector('.modal.on,.rawmodal,dialog[open]');
  }
  function trigger(mode='auto'){
    if(!linked(baseRecord()))return;
    if(mode==='auto' && (debounce || editTimer && edited()))return;
    clearTimeout(editTimer);
    editTimer=null;
    if(busy){retry=true;return;}
    run(mode);
  }
  function waitForEdit(){
    clearTimeout(editTimer);
    editTimer=setTimeout(()=>{
      editTimer=null;
      if(!linked(baseRecord()))return;
      if(edited())waitForEdit();
      else trigger();
    },2000);
  }
  function soon(){
    clearTimeout(debounce);
    debounce=setTimeout(()=>{debounce=null;trigger('change');},2000);
  }
  function schedule(){
    clearInterval(ticker);
    autoStatus();
    if(auto.checked)ticker=setInterval(()=>trigger(),Number(minutes.value)*60000);
  }
  function hold(reason){
    localStorage.setItem(holdKey,reason);
    autoStatus();
  }
  function synced(ctx,remote){
    localStorage.setItem(baseKey,baseline(ctx,remote));
    localStorage.removeItem(holdKey);
    autoStatus();
  }
  auto.checked=localStorage.getItem(autoKey)!=='0';
  minutes.value=localStorage.getItem(minutesKey)||'1';
  if(!minutes.validity.valid)minutes.value='1';
  minutes.onchange=()=>{
    if(!minutes.validity.valid)minutes.value=localStorage.getItem(minutesKey)||'1';
    localStorage.setItem(minutesKey,minutes.value);
    schedule();
  };
  auto.onchange=()=>{
    localStorage.setItem(autoKey,auto.checked?'1':'0');
    schedule();
    if(auto.checked)trigger();
  };
  window.addEventListener('gbh-progress',event=>{
    if(!keys.includes(event.detail))return;
    changed++;
    if(auto.checked)soon();
  });
  window.addEventListener('online',()=>trigger());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)trigger();});
  window.addEventListener('pageshow',event=>{if(event.persisted)queue.then(()=>trigger());});
  window.addEventListener('storage',event=>{
    if(event.key===autoKey||event.key===minutesKey){
      auto.checked=localStorage.getItem(autoKey)!=='0';
      minutes.value=localStorage.getItem(minutesKey)||'1';
      schedule();
    }else if(event.key===holdKey||event.key===baseKey)autoStatus();
  });
  token.addEventListener('change',()=>{autoStatus();if(validToken(token.value.trim()))soon();});
  schedule();
  queue.then(()=>{autoStatus();if(linked(baseRecord()))setTimeout(()=>trigger(),1000);});
  window.addEventListener('load',()=>{
    const view=sessionStorage.getItem(resumeKey);
    if(!view)return;
    sessionStorage.removeItem(resumeKey);
    [...document.querySelectorAll('.nav[data-view]')].find(n=>n.dataset.view===view)?.click();
  });
  function choose(title,lines,buttons,entries=[]){
    el('cloudTitle').textContent=title;
    body.replaceChildren();actions.replaceChildren();
    for(const line of lines){
      const p=document.createElement('p');p.textContent=line;body.append(p);
    }
    function add(parent,[key,label,primary]){
      const b=document.createElement('button');
      b.className=primary?'primary':'ghost';b.textContent=label;b.dataset.choice=key;
      b.onclick=()=>dialog.close(key);parent.append(b);
    }
    entries.forEach(entry=>add(body,entry));
    buttons.forEach(entry=>add(actions,entry));
    dialog.returnValue='';el('cloudCancel').onclick=()=>dialog.close('');
    return new Promise(resolve=>{
      dialog.addEventListener('close',()=>resolve(dialog.returnValue),{once:true});
      dialog.showModal();dialog.scrollTop=0;
    });
  }
  function unchanged(local){
    if(canonical(localSave())!==canonical(local.save))fail('操作期间本机数据已变更，请重新同步。');
  }
  function replaceLocal(local,save,base,reason=''){
    canonical(save);unchanged(local);
    const changes=new Map(keys.map(k=>[k,save.data[k]??null]));
    changes.set('splat3_seed_ui',null);
    changes.set(undoKey,JSON.stringify({save:local.save,base:localStorage.getItem(baseKey)}));
    changes.set(baseKey,base);
    changes.set(holdKey,reason||null);
    changes.set('gbh.cloud.loaded','1');
    writeStorageChanges(changes);
    if(auto.checked && !reason){
      try{sessionStorage.setItem(resumeKey,S.view);}catch{/* 页面位置无法保留，存档已写入。 */}
    }
    msg('已保存本机副本，正在载入存档…');
    location.reload();
  }
  function syncSource(){
    const ua=navigator.userAgent||'';
    const platform=navigator.platform||'';
    let device='未知设备';
    if(/iPad/i.test(ua)||(platform==='MacIntel'&&navigator.maxTouchPoints>1))device='iPad';
    else if(/iPhone/i.test(ua))device='iPhone';
    else if(/Android/i.test(ua))device='Android';
    else if(/Windows/i.test(ua))device='Windows';
    else if(/Mac/i.test(ua))device='Mac';
    else if(/Linux/i.test(ua))device='Linux';
    let browser='未知浏览器';
    if(/Edg(?:e|A|iOS)?\//i.test(ua))browser='Edge';
    else if(/OPR\/|OPiOS\//i.test(ua))browser='Opera';
    else if(/Firefox\/|FxiOS\//i.test(ua))browser='Firefox';
    else if(/Chrome\/|CriOS\/|Chromium\//i.test(ua))browser='Chrome';
    else if(/Safari\//i.test(ua))browser='Safari';
    const host=location.hostname.toLowerCase();
    const privateHost=/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    let page='线上网页';
    if(location.protocol==='file:'||host==='localhost'||host==='[::1]'||
      host.endsWith('.local')||privateHost)page='本地网页';
    else if(host==='github.io'||host.endsWith('.github.io'))page='GitHub 网页';
    return device+' · '+browser+' · '+page;
  }
  function commitSource(message){
    const devices='iPad|iPhone|Android|Windows|Mac|Linux|未知设备';
    const browsers='Safari|Chrome|Edge|Firefox|Opera|未知浏览器';
    const pages='本地网页|GitHub 网页|线上网页';
    let pattern='\\[来源:('+devices+') · ';
    pattern+='(?:('+browsers+') · )?';
    pattern+='('+pages+')\\]';
    const match=String(message||'').match(new RegExp(pattern));
    if(!match)return '未记录设备来源';
    return [match[1],match[2],match[3]].filter(Boolean).join(' · ');
  }
  // 提交号对应不可变的内容。只缓存摘要，避免每次打开历史都重新下载旧存档。
  const digestKey='gbh.cloud.historyHashes';
  const digests=new Map();
  try{
    for(const [id,value] of JSON.parse(localStorage.getItem(digestKey)||'[]'))
      if(validSha(id)&&typeof value==='string')digests.set(id,value);
  }catch{/* 缓存不可用时按需读取历史版本。 */}
  function rememberDigest(id,value){
    if(!validSha(id)||!value)return;
    digests.set(id,value);
    while(digests.size>100)digests.delete(digests.keys().next().value);
    try{localStorage.setItem(digestKey,JSON.stringify([...digests]));}catch{/* 不影响同步。 */}
  }
  async function upload(ctx,local,remote){
    unchanged(local);
    msg('正在上传本机存档…');
    const payload={message:'同步装备存档 '+local.save.savedAt+' [来源:'+syncSource()+']',content:encode(local.save),branch:ctx.branch};
    if(remote)payload.sha=remote.sha;
    const result=await request(ctx,'/contents/'+file,payload);
    if(!validSha(result.content?.sha))fail('未能确认上传结果，请重新检查版本。');
    synced(ctx,{sha:result.content.sha,hash:local.hash});
    rememberDigest(result.commit?.sha,local.hash);
    msg('已上传 · '+date(local.save.savedAt)+' · '+result.content.sha.slice(0,8));
    summary.textContent=describe(local.save);
  }
  async function restoreCopy(local){
    const undo=JSON.parse(localStorage.getItem(undoKey));
    canonical(undo.save);
    const action=await choose('本机副本',['当前 · '+describe(local.save),'副本 · '+date(undo.save.savedAt)+' · '+describe(undo.save),
      '仅替换本机，当前数据将保留为新副本。'],[['back','返回列表'],['undo','恢复到本机',true]]);
    if(action==='undo')replaceLocal(local,undo.save,undo.base,'已恢复本机副本');
    else if(!action)msg('已取消恢复。');
    return action;
  }
  async function markCopy(ctx,entries,copy,active){
    // 仅核对此页，关闭弹窗或翻页后停止。保存时间与卡片临时编号由 hash 统一忽略。
    const cached=entries.find(([id])=>digests.get(id)===copy.hash);
    if(cached)entries=[cached];
    for(const [id] of entries){
      if(!active() || !validSha(id))return;
      let digest=digests.get(id);
      if(!digest){
        try{
          const version=await readCloud(ctx,id,copy.base);
          digest=version.hash;
          rememberDigest(id,digest);
        }catch{
          // 删除文件、旧格式或损坏的提交不能阻止查看其他版本。
          if(!credential || navigator.onLine===false)break;
          continue;
        }
      }
      if(!active())return;
      if(digest===copy.hash){
        copy.matched=true;
        const tag=document.createElement('span');
        tag.className='cloud-copy-tag';
        tag.textContent='与本机副本同版本';
        body.querySelector('[data-choice="copy"]')?.remove();
        body.querySelector('[data-choice="'+id+'"]').append(tag);
        return;
      }
    }
    if(active() && !copy.matched)body.querySelector('[data-choice="copy"]')?.removeAttribute('hidden');
  }
  async function history(local){
    let ctx,head,page=1;
    let copy;
    try{
      const undo=JSON.parse(localStorage.getItem(undoKey));
      if(undo)copy={hash:await hash(undo.save),base:JSON.parse(undo.base||'null'),matched:false};
    }catch{/* 本机副本损坏时仍可查看云端历史。 */}
    while(true){
      let list=[],warning='';
      try{
        if(!ctx){
          // 即使最新 JSON 损坏，仍允许浏览之前的提交。
          ctx=await connect();
          head=await metadata(ctx);
          msg('查看历史版本 · '+ctx.repo);
        }
        list=await request(ctx,'/commits?path='+file+'&sha='+encodeURIComponent(ctx.branch)+'&per_page=10&page='+page);
      }catch(error){
        if(!copy)throw error;
        ctx=null;
        warning=error.message;
        msg(warning,true);
      }
      const entries=list.filter(c=>validSha(c.sha)).map(c=>[
        c.sha,
        '提交：'+date(c.commit.committer.date)+' · '+commitSource(c.commit.message)+' · '+c.sha.slice(0,8)
      ]);
      const versions=entries.slice();
      if(copy && (warning || !copy.matched && list.length<10))entries.unshift(['copy','本机副本 · 上次替换前']);
      const buttons=[];
      if(page>1)buttons.push(['prev','较新版本']);
      if(list.length===10)buttons.push(['next','更早版本']);
      const selection=choose('历史版本 · 第 '+page+' 页',[warning || (entries.length?'选择版本查看内容摘要。':'这一页没有更多版本。')],buttons,entries);
      let active=true;
      if(copy && versions.length){
        const fallback=body.querySelector('[data-choice="copy"]');
        if(fallback)fallback.hidden=true;
        void markCopy(ctx,versions,copy,()=>active && dialog.open);
      }
      const choice=await selection;
      active=false;
      if(!choice)return;
      if(choice==='copy'){
        if(await restoreCopy(local)==='back')continue;
        return;
      }
      if(choice==='prev'){page--;continue;}
      if(choice==='next'){page++;continue;}
      const selected=await readCloud(ctx,choice);
      rememberDigest(choice,selected.hash);
      const result=await choose('恢复历史版本 · '+choice.slice(0,8),[
        '本机 · '+describe(local.save),'历史 · '+date(selected.save.savedAt)+' · '+describe(selected.save),
        '仅替换本机并保留一份撤销副本。其他设备不会改变。再次同步可发布为新版本。'
      ],[['back','返回列表'],['restore','恢复到本机',true]]);
      if(result==='back')continue;
      if(result==='restore'){
        if((await metadata(ctx))?.sha!==head?.sha)fail('浏览历史期间云端已更新，请重新选择版本。');
        replaceLocal(local,selected.save,head?baseline(ctx,{sha:head.sha,hash:null}):null,'已恢复历史版本');
      }
      return;
    }
  }
  async function run(mode){
    if(busy)return;
    const automatic=mode==='auto'||mode==='change';
    const revisionAtStart=changed;
    const base=baseRecord();
    busy=true;
    const inputs=el('cloudSync').querySelectorAll('input:not(#cloudAuto):not(#cloudMinutes),button');
    inputs.forEach(b=>b.disabled=true);
    summary.textContent='';
    if(!automatic)msg('正在检查存档…');
    try{
      await queue;
      const local={save:localSave()};
      local.hash=await hash(local.save);
      if(automatic && (!linked(base)||mode==='change' && local.hash===base.hash))return;
      if(mode==='history')return await history(local);
      const ctx=await connect();
      if(automatic && (base.id!==ctx.id || base.branch!==ctx.branch)){hold('仓库或默认分支已更换');return;}
      const remote=await readCloud(ctx,null,automatic?base:null);
      const canApply=()=>linked(base) && changed===revisionAtStart && baseRecord()?.sha===base.sha;
      if(automatic && !canApply())return;
      const state=compare(ctx,local,remote);
      if(automatic){
        if(state==='same'){
          if(remote.sha!==base.sha)synced(ctx,remote);
          msg('自动检查 · 本机与云端一致 · '+date(now()));
        }else if(state==='push'){
          await upload(ctx,local,remote);
        }else if(state==='pull'){
          if(edited()){
            msg('云端有新进度，编辑结束后再载入。');
            waitForEdit();
            return;
          }
          const head=await metadata(ctx);
          if(!canApply()||edited()||head?.sha!==remote.sha)return;
          replaceLocal(local,remote.save,baseline(ctx,remote));
        }else{
          hold(state==='conflict'?'两端都有修改':labels[state]);
          msg(labels[state],true);
        }
        return;
      }
      msg(labels[state]+(remote?' · '+date(remote.save.savedAt)+' · '+remote.sha.slice(0,8):''));
      summary.textContent='本机 · '+describe(local.save)+(remote && state!=='same'?'　云端 · '+describe(remote.save):'');
      if(mode==='check')return;
      if(state==='same'){
        unchanged(local);synced(ctx,remote);return;
      }
      let action=state==='push'?'upload':'';
      if(!action){
        const lines=['本机 · '+describe(local.save)];
        if(remote)lines.push('云端 · '+date(remote.save.savedAt)+' · '+describe(remote.save));
        lines.push(remote?'整份存档替换，不合并。使用云端前会保留一份本机副本。':
          '确认从此设备创建首份存档。包含玩家 ID、装备、种子历史和备忘录，不含 Token 和 SeedKey。');
        const buttons=remote?[['download','使用云端存档',true]]:[['upload','上传本机存档',true]];
        if(state==='first'||state==='conflict')buttons.push(['overwrite','用本机覆盖云端']);
        action=await choose(labels[state]+' · '+ctx.repo,lines,buttons);
        if(action==='overwrite')action=await choose('确认覆盖云端',['即将把本机存档写入 '+ctx.repo+'。原云端版本仍可在历史中找到。'],[['upload','确认上传本机存档']]);
      }
      if(action==='upload')await upload(ctx,local,remote);
      if(action==='download'){
        const head=await metadata(ctx);
        if(head?.sha!==remote.sha)fail('云端已更新，请重新同步。');
        replaceLocal(local,remote.save,baseline(ctx,remote));
      }
    }catch(e){
      const error=e.name==='QuotaExceededError'?'本机存储空间不足，请先导出备份，释放空间后再试。':
        e.name==='AbortError'||e instanceof TypeError?'未能连接 GitHub 或请求超时，请检查网络后重新检查版本。':
        e instanceof SyntaxError?'存档无法解析，已停止同步。':e.message;
      msg((automatic?'自动同步未完成 · ':'')+error,true);
    }finally{
      busy=false;inputs.forEach(b=>b.disabled=false);
      autoStatus();
      if(retry){retry=false;soon();}
    }
  }
  el('cloudCheck').onclick=()=>run('check');
  el('cloudSyncNow').onclick=()=>run('sync');
  el('cloudHistory').onclick=()=>run('history');
})();
