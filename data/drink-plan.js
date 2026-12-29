// 每次只优化一个部位的一种饮料。预练可以拆分，升级抽取保持原样。
const DrinkPlan = (() => {
  const slotKeys={头:'head',身:'clothes',脚:'shoes'};
  const tr=(cn,en)=>window.I18N?.lang==='en'?en:cn;
  const slotName=s=>tr(s,({头:'Head',身:'Body',脚:'Shoes'})[s]);
  const lookup=(g,db)=>db.gear[slotKeys[g.slot]+':'+g.name];

  // 扩槽只是一条普通提醒。保留手写步骤和已经完成的记录，不重复添加。
  function ensureExpansion(g,item){
    if(!Number.isInteger(item?.subSlots) || !g.steps?.length)return false;
    const pending=s=>s.t==='other' && s.autoExpandTo && !s.ok;
    const old=g.steps.findIndex(pending);
    if(old<0 && item.subSlots>=3)return false;
    const steps=old<0?g.steps:g.steps.filter(s=>!pending(s));
    const {levels,expandTo}=planSkillSlots({...g,steps},item);
    const hasReminder=steps.some(s=>s.t==='other' &&
      (s.autoExpandTo>=expandTo || (!s.autoExpandTo && /扩充槽位|扩槽|开槽|扩孔|增加小技能槽/.test(s.text))));
    const passed=steps.some(s=>s.ok && levels.get(s)>item.subSlots);
    let at=-1;
    if(expandTo && !hasReminder && !passed){
      const last=steps.findIndex(s=>fillsSlot(s) && levels.get(s)===item.subSlots);
      at=last>=0 ? last+1 : steps.findIndex(s=>levels.get(s)>item.subSlots);
      // 自然抽取后紧跟碎片替换时，两步属于同一槽。
      while(at>=0 && steps[at]?.t==='chunk_replace')at++;
    }
    if(at===old && (old<0 || g.steps[old].autoExpandTo===expandTo))return false;
    if(at>=0)steps.splice(at,0,{t:'other',text:'扩充槽位至 '+expandTo+' 槽',autoExpandTo:expandTo,ok:0});
    g.steps=steps;
    return true;
  }
  function refreshExpansions(db){
    let changed=false;
    for(const g of GEARS)if(ensureExpansion(g,lookup(g,db)))changed=true;
    return changed;
  }

  // 抽取始终占最后一局。预练可以单独安排，不改变抽取的饮料和种子。
  function split(st,n){
    const finish=st.t==='level'?0:1;
    return {prep:n-finish,finish};
  }
  function summary(gears,ticket=null,db=GEAR_DATA.load()){
    const result={plain:0,drink:0,other:0,items:[],tickets:new Map()};
    for(const g of gears){
      const item=lookup(g,db);
      const levels=new Map(),counts=estimateBattles(g,item,levels);
      const row={g,plain:0,drink:0,other:0,steps:[]};
      const last=Math.min(3,Math.max(0,...levels.values()));
      if(last>(item?.subSlots??3) && !g.steps.some(s=>s.ok && s.autoExpandTo>=last))row.expandTo=last;
      for(const [s,n] of counts){
        const d=s.t==='no_drink'?null:s.d;
        const k=!d?'plain':ticket&&d!==ticket?'other':'drink';
        row[k]+=n;
        result[k]+=n;
        if(d)result.tickets.set(d,(result.tickets.get(d)||0)+n);
        const level=levels.get(s);
        // 历史预练可能带有已过期的槽位号，仅修正明细显示，不改存档。
        if(s.t==='level')row.steps.push({s:{...s,x:level},n,k});
        else row.steps.push({s,n,k,level});
      }
      if(row.steps.length)result.items.push(row);
    }
    return result;
  }
  function line(s,ticket){
    const drink=ticket?esc(drinkLabel(ticket))+tr('饮料',' drink'):tr('喝饮料','Drink');
    return drink+' '+s.drink+tr(' 局 + 不喝饮料 ',' + plain ')+s.plain+tr(' 局','')+
      (s.other?tr(' · 其他饮料 ',' · other drinks ')+s.other+tr(' 局',''):'');
  }
  function analyze(gears,ticket){
    const db=GEAR_DATA.load();
    const totals={plain:0,plainFinish:0,drink:0,finish:0,options:[]};
    for(const g of gears){
      const item=lookup(g,db);
      const levels=new Map(),counts=estimateBattles(g,item,levels);
      g.steps.forEach((st,index)=>{
        const n=counts.get(st);
        if(!n)return;
        const {prep,finish}=split(st,n);
        if(st.t==='no_drink'||!st.d){
          totals.plain+=prep;
          totals.plainFinish+=finish;
        }else if(st.d===ticket){
          totals.drink+=prep;
          totals.finish+=finish;
        }
        if(st.t!=='drink'||st.d!==ticket||st.ok)return;
        let prev=index-1;
        while(prev>=0&&g.steps[prev].t==='other')prev--;
        const explicit=g.steps[prev]?.t==='level';
        const level=explicit?g.steps[prev]:{t:'level',x:levels.get(st),ok:0};
        if(level.ok||level.d&&level.d!==ticket||!explicit&&!prep)return;
        const pos=explicit?prev:index;
        function training(d){
          const steps=g.steps.slice(),change={...level,d};
          steps.splice(pos,explicit?1:0,change);
          return estimateBattles({...g,steps},item).get(change)||0;
        }
        const plain=training(''),drink=training(ticket);
        if(!plain&&!drink)return;
        totals.options.push({g,index:pos,level,slot:levels.get(st),insert:!explicit,wasDrink:!explicit||!!level.d,plain,drink});
      });
    }
    return totals;
  }
  // 先预留不可移动的升级局。再在每一段预练中选用券或不用券。
  function recommend({drink,finish,options},budget){
    const fixed=drink+finish-options.reduce((n,o)=>n+(o.wasDrink?o.drink:0),0);
    const room=Math.max(0,budget-fixed);
    const best=Array(room+1).fill(null);
    best[0]={saved:0,picks:[]};
    for(const opt of options){
      for(let n=room;n>=opt.drink;n--){
        const prev=best[n-opt.drink];
        if(!prev)continue;
        const saved=prev.saved+opt.plain-opt.drink;
        if(!best[n]||saved>best[n].saved)best[n]={saved,picks:[...prev.picks,opt]};
      }
    }
    return best.reduce((a,b)=>b&&b.saved>=a.saved?b:a).picks;
  }

  function editable(st,ticket){
    const m=st.ticketEdit;
    return !!m&&st.t==='level'&&!st.ok&&m.ticket===ticket&&(st.d||'')===(m.applied??m.ticket)&&
      Number.isSafeInteger(m.batch);
  }
  function lastBatch(gears,ticket){
    let last=0;
    for(const g of gears)for(const st of g.steps){
      if(editable(st,ticket||st.ticketEdit?.ticket))last=Math.max(last,st.ticketEdit.batch);
    }
    return last;
  }
  function save(changes){
    const previous=GEARS;
    GEARS=GEARS.map(g=>changes.has(g)?{...g,steps:changes.get(g)}:g);
    if(!saveStore()){
      GEARS=previous;
      alert(tr('保存失败，未更改预练。','Save failed. No changes applied.'));
      return false;
    }
    document.getElementById('statsDetail')?.remove();
    render();
    return true;
  }
  function apply(gears,picks,ticket,commit){
    const batch=Math.max(Date.now(),lastBatch(gears)+1);
    const changes=new Map();
    for(const {g,index,insert,level,use} of picks.slice().sort((a,b)=>b.index-a.index)){
      if(!changes.has(g))changes.set(g,g.steps.slice());
      const d=use?ticket:'';
      const st={...level,d,ticketEdit:{batch,ticket,insert,applied:d,previous:level.d,prior:level.ticketEdit}};
      changes.get(g).splice(index,insert?0:1,st);
    }
    return commit(changes);
  }
  function undo(gears,ticket,commit){
    const batch=lastBatch(gears,ticket),changes=new Map();
    let count=0;
    for(const g of gears){
      const steps=g.steps.slice();
      for(let i=steps.length-1;i>=0;i--){
        const st=steps[i],mark=st.ticketEdit;
        if(!editable(st,ticket)||mark.batch!==batch)continue;
        if(mark.insert)steps.splice(i,1);
        else{
          const old={...st};
          if(mark.prior)old.ticketEdit=mark.prior;else delete old.ticketEdit;
          if(mark.previous===undefined)delete old.d;else old.d=mark.previous;
          steps[i]=old;
        }
        changes.set(g,steps);
        count++;
      }
    }
    if(count&&confirm(tr('撤销上次优化的 '+count+' 个未完成预练步骤？已完成的操作保持不变。',
         'Undo '+count+' unfinished training changes? Completed steps stay unchanged.')))commit(changes);
  }

  function open(gears,ticket,slot,commit){
    const dialog=document.createElement('dialog');
    dialog.id='ticketDialog';
    dialog.className='ink-dialog';
    dialog.setAttribute('aria-labelledby','ticketTitle');
    dialog.innerHTML=`
      <div class="gl-heading"><b id="ticketTitle">${tr('优化饮料券','Optimize a ticket')}</b>
        <form method="dialog"><button class="ghost">${tr('关闭','Close')}</button></form></div>
      <div class="frow">
        <b>${slotName(slot)} · <span id="ticketIcon">${skillImg(ticket)}</span> ${esc(drinkLabel(ticket))}</b>
        <label>${tr('剩余局数','Matches left')}<input id="ticketBudget" type="number" min="1" max="20" step="1" value="20" required></label>
      </div>
      <div id="ticketCompare" aria-live="polite"></div>
      <div class="hint">${tr('开关只管预练。打开喝这款饮料，关闭不喝。最后一局仍按原计划喝饮料取技能。','Switch on to train with this drink, off to train without it. The final roll stays unchanged.')}</div>
      <div class="ticket-list"></div>
      <div class="ticket-footer"><span id="ticketNote" class="hint" role="status"></span>
        <button id="ticketApply" class="primary">${tr('应用调整','Apply changes')}</button></div>`;
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.onclick=e=>{if(e.target===dialog) {
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dialog.close();
    }};
    const find=s=>dialog.querySelector(s);
    const limit=find('#ticketBudget'),list=find('.ticket-list');
    const submit=find('#ticketApply'),note=find('#ticketNote'),table=find('#ticketCompare');
    const original=localStorage.getItem(STORE_KEY);
    const totals=analyze(gears,ticket);
    const choices=totals.options;
    function changes(){
      return choices.map((o,i)=>({...o,use:list.querySelector('[data-option="'+i+'"]').checked}))
        .filter(o=>o.insert||o.use!==o.wasDrink);
    }
    function compare(){
      const picks=changes();
      let plain=totals.plain,drink=totals.drink;
      for(const o of picks){
        plain+=o.plain*(Number(o.wasDrink)-Number(o.use));
        drink+=o.drink*(Number(o.use)-Number(o.wasDrink));
      }
      const left=limit.valueAsNumber-drink-totals.finish;
      const row=(label,before,after=before,cls='')=>'<tr class="'+cls+'"><th>'+label+'</th><td>'+
        (before===after?before:before+' → '+after)+'</td></tr>';
      table.innerHTML='<table><thead><tr><th>'+tr('预计局数','Estimates')+'</th><th>'+slotName(slot)+'</th></tr></thead><tbody>'+
        row(tr('本饮料预练','Drink training'),totals.drink,drink)+
        row(tr('本饮料升级','Drink rolls'),totals.finish)+
        row(tr('本饮料合计','Drink total'),totals.drink+totals.finish,drink+totals.finish,'ticket-total')+
        row(tr('不喝饮料预练','Plain training'),totals.plain,plain)+
        row(tr('不喝饮料升级','Plain rolls'),totals.plainFinish)+
        row(tr('不喝饮料合计','Plain total'),totals.plain+totals.plainFinish,plain+totals.plainFinish)+
        row(tr('可用余量','Room left'),left>=0?left:'<span class="ticket-over">'+tr('超出 ','Over ')+(-left)+'</span>')+
        '</tbody></table>';
      submit.disabled=!picks.length||left<0;
      note.textContent=left<0?tr('余量不足，减少用券预练或分批制作。','Not enough matches. Uncheck training or split the batch.'):
        !choices.length?tr('当前没有可调整的预练。','No eligible training.'):
        tr('将拆分 '+picks.filter(p=>p.insert).length+' 段，调整 '+picks.filter(p=>!p.insert).length+' 段。','Training changes: '+picks.length);
    }
    function preview(){
      if(!limit.checkValidity()){
        table.innerHTML=list.innerHTML='';
        note.textContent=tr('请输入 1 至 20 的整数。','Enter an integer from 1 to 20.');
        submit.disabled=true;
        return;
      }
      const selected=new Set(recommend(totals,limit.valueAsNumber));
      list.innerHTML=choices.map((o,i)=>
        '<label class="ticket-option"><span class="sw"><input type="checkbox" role="switch" aria-label="'+esc(o.g.name+' · 第 '+o.slot+' 槽用券预练')+'" '+
        (selected.has(o)?'checked ':'')+'data-option="'+i+'"><span class="sl"></span></span>'+gearImg(o.g)+
        '<span>'+esc(tr(o.g.name,window.I18N?.nGear(o.g.name)||o.g.name))+
        tr(' · 第 '+o.slot+' 槽'+(o.insert?' · 新增预练':''),' · Slot '+o.slot)+'</span>'+
        '<span class="ticket-modes"><span class="ticket-with">'+skillImg(ticket)+esc(drinkLabel(ticket))+' '+o.drink+tr(' 局',' matches')+
        '</span><span aria-hidden="true">/</span><span class="ticket-without">'+tr('不喝 '+o.plain+' 局','Plain '+o.plain+' matches')+'</span></span></label>').join('');
      compare();
    }
    limit.oninput=preview;
    list.onchange=compare;
    submit.onclick=()=>{
      if(original!==localStorage.getItem(STORE_KEY)){
        alert(tr('制作进度已更改，请刷新后重新预览。','Progress changed. Reload and preview again.'));
        return;
      }
      if(!submit.disabled&&apply(gears,changes(),ticket,commit))dialog.close();
    };
    preview();
    dialog.showModal();
  }
  function toolbar(el,gears,ticket,slot,commit=save){
    if(gears.length){
      const btn=document.createElement('button');
      btn.className='primary';
      btn.dataset.ticketOpen='';
      btn.setAttribute('aria-haspopup','dialog');
      btn.textContent=tr('优化饮料券','Optimize ticket');
      btn.onclick=()=>open(gears,ticket,slot,commit);
      el.append(btn);
    }
    if(lastBatch(gears,ticket)){
      const btn=document.createElement('button');
      btn.className='ghost';
      btn.dataset.ticketUndo='';
      btn.textContent=tr('撤销上次优化','Undo last optimization');
      btn.onclick=()=>undo(gears,ticket,commit);
      el.append(btn);
    }
  }
  return {toolbar,split,summary,line,analyze,recommend,ensureExpansion,refreshExpansions};
})();
