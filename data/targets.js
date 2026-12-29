/* 部位与主技能精确匹配，小技能按多重集合匹配。空格代表不限。 */
const GearTargets=(()=>{
  const C=CALC, slots=['head','clothes','shoes'], cn=['头','身','脚'];
  const slotName=slot=>cn[slots.indexOf(slot)]||slot;
  const key='splat3_targets_v1';
  const itemKey=g=>slotName(g.slot)+':'+g.name;
  const skills=g=>GEARS.includes(g)&&g.plan?g.plan:{main:g.main||g.plan?.main,subs:g.subs||g.plan?.subs||[]};
  const legal=(m,i)=>!m||C.G.wheel.includes(m)||[HEAD_ONLY,BODY_ONLY,FEET_ONLY][i].includes(m);
  function fits(g,target){
    if(target.slot && slotName(g.slot)!==slotName(target.slot))return false;
    if(target.name)return target.name===g.name;
    const {main,subs}=skills(g);
    if(target.main && main!==target.main)return false;
    const pool=subs.slice();
    return (target.subs||[]).filter(Boolean).every(s=>{
      const i=pool.indexOf(s);
      if(i<0)return false;
      pool.splice(i,1);
      return true;
    });
  }
  const matching=(t,view)=>(view==='done'?DONE:GEARS).filter(g=>fits(g,t));
  function badges(target,short=false){
    return ['done','library'].map(view=>matching(target,view).length?
      '<button type="button" class="calc-rate gear-status" data-gear-status="'+view+'" data-target="'+esc(JSON.stringify(target))+'">'+
      (view==='done'?'已完成':'待完成')+(short?'':'装备')+'</button>':'').join('');
  }
  const dataOf=btn=>matching(JSON.parse(btn.dataset.target),btn.dataset.gearStatus);
  let tip,anchor,closing;
  function hide(){clearTimeout(closing);tip?.remove();tip=anchor=null;}
  function leave(){closing=setTimeout(hide,150);}
  function show(btn){
    hide();
    const hits=dataOf(btn);
    if(!hits.length)return;
    anchor=btn;
    tip=document.createElement('div');
    tip.id='gearMatchTip';
    tip.onmouseenter=()=>clearTimeout(closing);
    tip.onmouseleave=leave;
    tip.setAttribute('role','tooltip');
    tip.innerHTML=hits.map(g=>{
      const {main,subs}=skills(g);
      return '<div class="work-gear">'+gearImg(g)+'<span>'+esc(g.slot+' · '+I18N.nGear(g.name))+'</span>'+comboHtml(main,subs)+'</div>';
    }).join('');
    document.body.append(tip);
    const r=btn.getBoundingClientRect();
    tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-8,r.left))+'px';
    tip.style.top=(r.bottom+tip.offsetHeight+8<innerHeight?r.bottom+5:Math.max(6,r.top-tip.offsetHeight-5))+'px';
  }
  for(const event of ['mouseover','focusin'])document.addEventListener(event,e=>{
    const b=e.target.closest('[data-gear-status]');
    if(b && b===anchor)clearTimeout(closing);
    else if(b)show(b);
  });
  for(const event of ['mouseout','focusout'])document.addEventListener(event,e=>{
    if(anchor?.contains(e.target) && !anchor.contains(e.relatedTarget))leave();
  });
  window.addEventListener('scroll',e=>{
    if(!anchor||e.target===tip)return;
    if(!anchor.isConnected||!anchor.matches(':hover,:focus-visible'))hide();
    else show(anchor);
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-gear-status]');
    if(!btn)return;
    hide();
    const view=btn.dataset.gearStatus, g=dataOf(btn)[0];
    if(!g)return;
    const done=view==='done';
    if(done){
      S.doneSlots=new Set([g.slot]);S.doneSkills.clear();S.circles=[2,2,2,2];
      S.doneSearch=$('#doneSearch').value=g.name;
    }else{
      S.libSlots=new Set([g.slot]);S.libSkills.clear();S.libDrinks.clear();
      S.search=$('#search').value=g.name;
    }
    $('.nav[data-view="'+view+'"]').click();
    const card=Array.from(document.querySelectorAll('.view.active .card')).find(el=>el.dataset.k===g._k);
    card?.scrollIntoView({block:'center'});
    card?.classList.add('gear-hit');
  });
  function limitsHtml(){
    const option=(id,label,value,max)=>'<div class="fl-limit"><label class="switchline"><span class="sw">'+
      '<input type="checkbox" data-cap="'+id+'" '+(id==='fragments'?'checked':'')+'><span class="sl"></span></span>'+label+'</label>'+
      (max?'<input aria-label="'+label+'" type="number" min="0" max="'+max+'" value="'+value+'" required data-limit="'+id+'" disabled>':'')+'</div>';
    return '<details class="route-limits"><summary>制作限制（每件装备）</summary><div class="frow">'+
      option('fragments','允许使用碎片')+option('advance','最大更新种子次数',3,10000)+option('drinks','最大饮料券使用次数',2,3)+'</div>'+
      '<div class="frow"><span>饮料券</span>'+
      C.G.wheel.map(id=>'<button class="chip on" aria-pressed="true" data-pool-id="'+id+'">'+C.skillIcon(id,18)+esc(C.skillName(id))+'</button>').join('')+
      '<button data-pool="all">全选</button><button data-pool="none">清空</button></div>'+
      '<div class="hint">默认搜索 30 次更新以内的路线。仅首槽可用碎片，饮料券次数按喝饮料取技能的次数计算。</div></details>';
  }
  function bindLimits(root,invalidate){
    const box=root.querySelector('.route-limits');
    box.oninput=e=>{
      if(e.target.dataset.cap){
        const input=box.querySelector('[data-limit="'+e.target.dataset.cap+'"]');
        if(input)input.disabled=!e.target.checked;
      }
      invalidate();
    };
    box.onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      for(const c of box.querySelectorAll('[data-pool-id]')){
        if(!btn.dataset.pool && c!==btn)continue;
        const on=btn.dataset.pool?btn.dataset.pool==='all':!c.classList.contains('on');
        c.classList.toggle('on',on);c.setAttribute('aria-pressed',String(on));
      }
      invalidate();
    };
    return ()=>{
      const limits={...limitsDefault(),fragments:box.querySelector('[data-cap=fragments]').checked?10:0,
        pool:Array.from(box.querySelectorAll('[data-pool-id].on'),c=>c.dataset.poolId)};
      for(const input of box.querySelectorAll('[data-limit]:enabled')){
        if(!input.validity.valid){box.open=true;input.reportValidity();return null;}
        limits[input.dataset.limit]=input.valueAsNumber;
      }
      return limits;
    };
  }
  function craft(g,subs,limits,shared={}){
    if(!g.brand||!g.seed||(g.subSlots??g.subs?.length??3)<subs.length)return null;
    const r=C.searchRoute(g.seed,g.brand,subs,limits.fragments>0,limits.advance,limits.drinks?limits.pool:[],false,[],
      {...shared,maxDrinks:limits.drinks,maxFragments:limits.fragments,fest:GEAR_DATA.isFest(g)});
    return r?{...r,gear:g,targetSubs:subs}:null;
  }
  const occupied=()=>new Set([...GEARS,...DONE].map(itemKey));
  function alternatives(routes,current,row){
    if(routes.length<2)return '<p class="hint">没有其他同代价装备</p>';
    return '<div class="route-options"><b>同代价装备 · '+routes.length+'</b>'+routes.map((r,i)=>{
      const g=r.gear;
      return '<label class="work-gear"><input type="radio" name="alt-'+row+'" data-replace="'+i+'" '+
        (itemKey(g)===itemKey(current.gear)?'checked':'')+'>'+gearImg({...g,slot:slotName(g.slot)})+
        '<span>'+esc(g.name)+C.subSlotBadge(g)+'<br><small>'+(r.existing?'可直接使用':'更新 '+r.advance+' · 饮料 '+r.drinks+' · 碎片 '+r.fragments)+'</small></span>'+
        comboHtml(g.main,r.targetSubs)+'</label>';
    }).join('')+'</div>';
  }
  function limitsDefault(){return {advance:30,drinks:3,fragments:10,pool:C.G.wheel};}
  function load(){
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    return saved?.length?saved:[{name:'未分组',items:[]}];
  }
  function save(groups,refresh=true){
    try{saveProgressValue(key,JSON.stringify(groups));}
    catch{alert('保存失败，请检查可用存储空间。');return false;}
    if(refresh&&S.view==='targets')render();
    return true;
  }
  const groupOptions=(groups,index)=>groups.map((g,i)=>'<option value="'+i+'" '+(index===i?'selected':'')+'>'+esc(g.name)+'</option>').join('');
  function editor(target={},group=0,index=-1){
    const groups=load();
    const a=[target.main||'',...(target.subs||[]).map(x=>x||'')];
    while(a.length<4)a.push('');
    const dialog=document.createElement('dialog');
    dialog.id='targetEdit';dialog.className='work-dialog';
    let part=target.slot||slots.find((s,i)=>legal(a[0],i)),pos=0;
    dialog.innerHTML='<div class="gl-heading"><h2>'+(index<0?'添加待做技能组合':'编辑技能组合')+'</h2><form method="dialog"><button>关闭</button></form></div>'+
      '<div class="row"><label>分组 <select id="targetGroup">'+groupOptions(groups,group)+'</select></label>'+
      '<label>部位 <select id="targetSlot">'+slots.map((s,i)=>'<option value="'+s+'">'+cn[i]+'</option>').join('')+'</select></label></div>'+
      '<div id="targetCombo"></div><div id="targetOptions"></div><p class="hint">空格表示不限。小技能顺序不限。</p><button class="primary" id="targetSave">保存组合</button>';
    document.body.append(dialog);
    const noteLabel = document.createElement('label');
    noteLabel.textContent = '备注 ';
    const noteInput = document.createElement('input');
    noteInput.id = 'targetNote';
    noteInput.type = 'text';
    noteInput.value = target.note || '';
    noteLabel.append(noteInput);
    dialog.insertBefore(noteLabel, dialog.querySelector('.hint'));
    const select=$('#targetSlot'),groupSel=$('#targetGroup');
    function draw(){
      select.value=part;
      for(const o of select.options)o.disabled=!legal(a[0],slots.indexOf(o.value));
      $('#targetCombo').innerHTML=a.map((id,i)=>'<button class="sc '+(i?'small':'big')+(pos===i?' picked':'')+'" data-pos="'+i+'">'+C.skillIcon(id||'Unknown',32)+'</button>').join('');
      const optionGroups = [['common', ['Unknown', ...C.G.wheel]], ...(!pos ? [['head', HEAD_ONLY], ['body', BODY_ONLY], ['feet', FEET_ONLY]] : [])];
      $('#targetOptions').innerHTML = optionGroups.map(([name, ids]) => '<div class="target-option-group '+name+'">'+ids.filter(id => id !== 'ExSkillDouble').map(id => '<button class="ghost" data-ability="'+id+'">'+C.skillIcon(id,26)+'</button>').join('')+'</div>').join('');
    }
    select.onchange=()=>{part=select.value;};
    dialog.onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      if(btn.dataset.pos!==undefined){pos=+btn.dataset.pos;draw();}
      if(btn.dataset.ability){
        a[pos]=btn.dataset.ability==='Unknown'?'':btn.dataset.ability;
        if(!legal(a[0],slots.indexOf(part)))part=slots.find((s,i)=>legal(a[0],i));
        pos=Math.min(3,pos+1);draw();
      }
    };
    $('#targetSave').onclick=()=>{
      if(!a.some(Boolean)){alert('请至少选择一个技能');return;}
      if(index>=0)groups[group].items.splice(index,1);
      const to=+groupSel.value;
      groups[to].items.splice(index>=0&&group===to?index:groups[to].items.length,0,{slot:part,main:a[0],subs:a.slice(1),done:!!target.done,note:noteInput.value});
      if(save(groups))dialog.close();
    };
    dialog.onclose=()=>dialog.remove();draw();dialog.showModal();
  }

  // 每件装备只能分配一次，优先覆盖最多的目标，再最小化总成本。
  function assign(rows){
    const keys=[...new Set(rows.flatMap(row=>row.map(r=>itemKey(r.gear))))];
    const n=rows.length,m=keys.length+n;
    const maps=rows.map(row=>new Map(row.map(r=>[itemKey(r.gear),r])));
    const units=r=>Math.round(r.cost*1000);
    const skip=1+rows.reduce((sum,row)=>sum+Math.max(0,...row.map(units)),0);
    const u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),via=[];
    for(let i=1;i<=n;i++){
      p[0]=i;
      const min=Array(m+1).fill(Infinity),used=new Set();
      let j=0;
      do{
        used.add(j);
        const k=p[j];
        let delta=Infinity,next=0;
        for(let t=1;t<=m;t++)if(!used.has(t)){
          const route=maps[k-1].get(keys[t-1]);
          const cost=t>keys.length?skip:route?units(route):Infinity;
          const d=cost-u[k]-v[t];
          if(d<min[t]){min[t]=d;via[t]=j;}
          if(min[t]<delta){delta=min[t];next=t;}
        }
        for(let t=0;t<=m;t++){
          if(used.has(t)){u[p[t]]+=delta;v[t]-=delta;}
          else min[t]-=delta;
        }
        j=next;
      }while(p[j]);
      do{p[j]=p[via[j]];j=via[j];}while(j);
    }
    const picks=rows.map(()=>null);
    keys.forEach((k,j)=>{if(p[j+1])picks[p[j+1]-1]=maps[p[j+1]-1].get(k);});
    return picks;
  }
  function routeFor(g,subs,limits){
    return subs.length?craft(g,subs,limits):{gear:g,mainOnly:true,advance:0,cost:0,targetSubs:[],drinks:0,fragments:0};
  }
  async function solveGroup(targets,limits,alive=()=>true){
    const busy=occupied(),db=Object.values(GEAR_DATA.load().gear).filter(g=>!busy.has(itemKey(g)));
    const rows=[];
    let last=performance.now();
    for(const t of targets){
      const routes=[],subs=t.subs.filter(Boolean);
      for(const g of db){
        if(g.slot!==t.slot || t.main && t.main!==g.main)continue;
        const r=routeFor(g,subs,limits);
        if(r)routes.push(r);
        if(performance.now()-last>30){
          await new Promise(resolve=>setTimeout(resolve,0));
          if(!alive())return null;
          last=performance.now();
        }
      }
      rows.push(routes.sort(C.compareRoutes));
    }
    const picks=assign(rows);
    return picks.map((r,i)=>({r,target:targets[i],options:r?rows[i].filter(x=>x.cost===r.cost):[],selected:!!r}));
  }
  const pending=group=>group.items.filter(t=>!t.done);
  function columns(body){
    return '<div class="target-cols">'+slots.map((slot,i)=>'<div class="target-col" data-part="'+slot+'"><h4>'+cn[i]+'</h4>'+body(slot)+'</div>').join('')+'</div>';
  }
  function planned(r){
    return {name:r.gear.name,slot:slotName(r.gear.slot),freshStart:!r.mainOnly,steps:C.routeSteps(r,r.targetSubs)};
  }
  // 存同价装备索引与选中状态。恢复时重新校验种子和占用情况，不信任存档中的操作路线。
  function pack(rows,limits){
    return {limits,weights:{...RouteWeights.values},rows:rows.map(({r,target,options,selected})=>({
      target,selected,pick:options.indexOf(r),
      options:options.map(o=>{
        const g=o.gear;
        return [g.slot+':'+g.name,g.seed,g.main,g.brand,g.subSlots,o.training];
      })
    }))};
  }
  function restore(group){
    const {weights,rows,limits}=group.solution;
    if(JSON.stringify(weights)!==JSON.stringify(RouteWeights.values)||
       JSON.stringify(group.solution.targets||rows.map(x=>x.target))!==JSON.stringify(pending(group)))return;
    const db=GEAR_DATA.load().gear,busy=occupied();
    const results=[];
    for(const row of rows){
      const {target,selected,pick}=row,options=[],subs=target.subs.filter(Boolean);
      let r=null;
      for(const [i,[key,seed,main,brand,count,training]] of row.options.entries()){
        const g=db[key];
        if(!g||busy.has(itemKey(g))||g.seed!=seed||g.main!=main||g.brand!=brand||g.subSlots!=count)continue;
        const o=routeFor(g,subs,limits);
        if(!o)continue;
        if(training)o.training=training;
        if(i===pick)r=o;
        options.push(o);
      }
      if(pick>=0&&!r)return;
      results.push({r,options,target,selected:!!r&&selected});
    }
    return results;
  }
  function preview(box,results,storeResult){
    const selected=results.filter(x=>x.selected);
    const used=new Set(selected.map(x=>itemKey(x.r.gear)));
    const db=GEAR_DATA.load();
    const plans=results.map(x=>x.r?planned(x.r):null);
    const slotGears=slot=>plans.filter((g,i)=>results[i].target.slot===slot&&results[i].selected);
    const ticketBar=(slot,gears)=>{
      const totals=DrinkPlan.summary(gears,null,db);
      const tickets=[...totals.tickets.entries()];
      return '<div class="result-xp">'+DrinkPlan.line(totals)+'</div>'+
        tickets.map(([id,n])=>'<div class="target-ticket" data-ticket="'+esc(id)+'">'+C.skillIcon(id,18)+esc(C.skillName(id))+' '+n+' 局</div>').join('');
    };
    function rowHtml({r,target,selected,options},i){
      if(!r)return '<div class="work-gear">'+comboHtml(target.main,target.subs)+'没有可分配的装备</div>';
      const g=r.gear;
      return '<div class="target-result"><input aria-label="加入待完成" type="checkbox" data-check="'+i+'" '+(selected?'checked':'')+'>'+
        '<details class="auto-item" data-pick="'+i+'"><summary class="work-gear">'+gearImg({...g,slot:slotName(g.slot)})+
        '<b>'+slotName(g.slot)+' · '+esc(g.name)+'</b>'+C.subSlotBadge(g)+comboHtml(g.main,r.targetSubs)+
        '<small>代价 '+r.cost+' · 更新 '+r.advance+' · 饮料抽取 '+r.drinks+' · 碎片 '+r.fragments+'</small>'+
        '<small>'+DrinkPlan.line(DrinkPlan.summary([plans[i]],null,db))+'</small></summary>'+
        AutoBuild.operationList(r,i,false)+alternatives(options,r,box.closest('[data-group-id]').dataset.groupId+'-'+i)+'</details></div>';
    }
    box.innerHTML=columns(slot=>ticketBar(slot,slotGears(slot))+results.map((x,i)=>x.target.slot===slot?rowHtml(x,i):'').join(''))+
      '<button class="primary" data-import '+(!selected.length||selected.length!==used.size?'disabled':'')+'>加入待完成（'+selected.length+' 件）</button>'+
      (selected.length!==used.size?' 有重复装备，请展开改选或取消勾选。':'');
    function redraw(){
      const open=Array.from(box.querySelectorAll('details[open]'),d=>d.dataset.pick);
      storeResult();
      preview(box,results,storeResult);
      for(const i of open)box.querySelector('[data-pick="'+i+'"]').open=true;
    }
    for(const el of box.querySelectorAll('[data-ticket]')){
      const slot=el.closest('[data-part]').dataset.part,ticket=el.dataset.ticket;
      const gears=slotGears(slot).filter(g=>stepDrinks(g.steps).includes(ticket));
      DrinkPlan.toolbar(el,gears,ticket,slotName(slot),changes=>{
        for(const [g,steps] of changes)results[plans.indexOf(g)].r.training=steps.filter(s=>s.t==='level');
        redraw();
        return true;
      });
    }
    box.onchange=e=>{
      const el=e.target;
      if(el.dataset.check!==undefined)results[+el.dataset.check].selected=el.checked;
      else if(el.dataset.replace!==undefined){
        const i=el.closest('details').dataset.pick,x=results[i];
        const next=x.options[+el.dataset.replace];
        const conflict=results.find(o=>o.selected&&o!==x&&itemKey(o.r.gear)===itemKey(next.gear));
        if(x.selected&&conflict){
          const swap=conflict.options.find(o=>itemKey(o.gear)===itemKey(x.r.gear));
          if(swap)conflict.r=swap;
          else if(confirm(next.gear.name+' 已用于另一条目标，取消那条目标的勾选？'))conflict.selected=false;
          else {redraw();return;}
        }
        x.r=next;
      }else return;
      redraw();
    };
    box.querySelector('[data-import]').onclick=()=>{
      try{
        C.addRoutes(selected.map(x=>x.r));
        for(const x of selected)x.selected=false;
        results.splice(0,results.length,...results.filter(x=>!selected.includes(x)));
        storeResult();
        render();
      }catch(e){alert(e.message);}
    };
  }
  function render(){
    const root=$('#view-targets'),groups=load();
    const limitsPanel=root.querySelector('.route-limits');
    root.innerHTML='<h2>待做技能组合</h2><div class="frow"><button class="primary" data-action="new">＋ 新建组合</button><button data-action="group">新建分组</button>'+
      '<span class="hint">拖动组合可更换分组。求解时仅跳过已勾选的组合。</span></div>'+limitsHtml()+
      groups.map(({name,items,fold={}},i)=>'<details class="target-panel" data-group-id="'+i+'" data-fold="group" '+(fold.group?'':'open')+'>'+
        '<summary><b>'+esc(name)+'</b> <span class="hint">'+slots.map((s,j)=>cn[j]+' '+items.filter(t=>t.slot===s).length).join(' · ')+'</span><span class="target-tools">'+
        '<button data-action="rename">重命名</button>'+(items.length||groups.length===1?'':'<button data-action="remove">删除分组</button>')+
        '<button data-action="new">＋ 添加</button><button class="primary" data-action="solve">求解本组</button></span></summary>'+
        '<details data-fold="items" '+(fold.items?'':'open')+'><summary>待做技能组合</summary>'+
        columns(slot=>items.map((t,j)=>t.slot!==slot?'':'<div data-index="'+j+'" draggable="true" class="target-row'+(t.done?' checked':'')+'"><span title="拖动到其他分组">⠿</span>'+
          '<input type="checkbox" aria-label="已完成" data-done '+(t.done?'checked':'')+'>'+comboHtml(t.main,t.subs)+
          (t.note ? '<span class="target-note">'+esc(t.note)+'</span>' : '')+
          badges(t,true)+'<span class="target-tools"><button data-action="find">检索</button><button data-action="edit">编辑</button><button data-action="delete">删除</button></span></div>').join(''))+
        '</details><details data-fold="results" '+(fold.results?'':'open')+'><summary>求解结果</summary>'+
        '<div class="target-preview"></div></details></details>').join('');
    if(limitsPanel)root.querySelector('.route-limits').replaceWith(limitsPanel);
    const panel=el=>el.closest('[data-group-id]');
    function display(box,group,rows,limits){
      const persist=()=>{
        if(rows.length)group.solution={...pack(rows,limits),targets:pending(group)};
        else delete group.solution;
        return save(groups,false);
      };
      persist();
      preview(box,rows,persist);
    }
    for(const section of root.querySelectorAll('[data-group-id]')){
      const group=groups[section.dataset.groupId],box=section.querySelector('.target-preview');
      for(const d of [section,...section.querySelectorAll('[data-fold]')]){
        d.ontoggle=()=>{
          if(!d.isConnected)return;
          const name=d.dataset.fold;
          if(!!group.fold?.[name]===!d.open)return;
          (group.fold??={})[name]=!d.open;
          save(groups,false);
        };
      }
      if(group.solution){
        const rows=restore(group);
        if(rows)display(box,group,rows,group.solution.limits);
        else box.textContent='组合、权重或装备状态已变，点击「求解本组」重新计算。';
      }else box.textContent='尚未求解';
    }
    const invalidate=()=>{
      for(const box of root.querySelectorAll('.target-preview')){
        box.textContent='制作限制已变，点击「求解本组」应用新条件。';
      }
    };
    const getLimits=bindLimits(root,invalidate);
    root.ondragstart=e=>{
      const row=e.target.closest('[data-index]');
      if(row)e.dataTransfer.setData('application/x-gear-target',panel(row).dataset.groupId+','+row.dataset.index);
    };
    root.ondragover=e=>{if(panel(e.target)&&e.dataTransfer.types.includes('application/x-gear-target'))e.preventDefault();};
    root.ondrop=e=>{
      const value=e.dataTransfer.getData('application/x-gear-target'),to=panel(e.target)?.dataset.groupId;
      if(!value||to==null)return;
      e.preventDefault();
      const [i,j]=value.split(',').map(Number);
      if(!groups[i]?.items[j]||!Number.isInteger(j))return;
      groups[to].items.splice(e.target.closest('[data-index]')?.dataset.index??groups[to].items.length,0,groups[i].items.splice(j,1)[0]);
      save(groups);
    };
    root.onchange=e=>{
      if(!e.target.matches('[data-done]'))return;
      groups[panel(e.target).dataset.groupId].items[e.target.closest('[data-index]').dataset.index].done=e.target.checked;
      save(groups);
    };
    root.onclick=async e=>{
      const action=e.target.closest('[data-action]')?.dataset.action;
      if(!action)return;
      const section=panel(e.target),i=+(section?.dataset.groupId||0),j=+e.target.closest('[data-index]')?.dataset.index;
      const group=groups[i],t=group.items[j];
      if(action==='new')return editor({},i);
      if(action==='edit')return editor(t,i,j);
      if(action==='find')return C.filterPopularGear(t.main,t.subs.filter(Boolean),t.slot);
      if(action==='group'||action==='rename'){
        const name=prompt('分组名称',action==='rename'?group.name:'')?.trim();
        if(!name)return;
        if(action==='group')groups.push({name,items:[]});else group.name=name;
      }else if(action==='remove')groups.splice(i,1);
      else if(action==='delete'){if(!confirm('删除这条技能组合？'))return;group.items.splice(j,1);}
      else if(action==='solve'){
        const limits=getLimits();if(!limits)return;
        section.open=true;
        section.querySelector('[data-fold=results]').open=true;
        const todo=pending(group);
        const box=section.querySelector('.target-preview');
        if(!todo.length){box.textContent='本组没有需要制作的组合。';return;}
        box.innerHTML='<p>正在分配装备…</p>';
        const token=box.firstChild,alive=()=>token.isConnected;
        try{
          const rows=await solveGroup(todo,limits,alive);
          if(alive())display(box,group,rows,limits);
        }catch(err){if(alive())box.textContent=err.message;}
        return;
      }else return;
      save(groups);
    };
  }
  C.register('targets',render);
  return {badges,editor,limitsHtml,bindLimits,limitsDefault,craft,alternatives,assign,solveGroup};
})();
