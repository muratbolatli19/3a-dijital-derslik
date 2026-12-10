import { demoHomeworkTest, homeworkReader } from './odev-coz.js?v=2';
const kinds={online:'Online test',pdf:'İndirilebilir ödev (PDF)',game:'Oyun',reading:'Okuma'};
const reading=[
 ['Kayıp Anahtarın Sırrı','okuma-anlama.html?v=20261205-okuma-kaydi'],
 ['Küçük Serçenin Büyük Yolculuğu','okuma-anlama-serce.html?v=20261205-okuma-kaydi'],
 ['Toprağın Altındaki Milyon Yıllık Sır','okuma-anlama-fosil.html?v=20261205-okuma-kaydi']
];
const aliases={"tr-buyuk-harf-avı-v1":"buyuk-harf-balonu","mat-pizza-ustasi-v1":"pizza-ustasi","fen-tehlike-radari-v1":"tehlike-radari","hb-saglik-kalkani-v1":"saglik-kalkani","klasik-yuvarlama-koprusu-v1":"yuvarlama-koprusu","klasik-kelime-galaksisi-v1":"kelime-galaksisi","fb-fosil-avcilari-v1":"fosil-avcilari"};
const formatter=new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Istanbul'});
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const resourcePath=/^[a-z0-9_-]+\.html(?:\?(?:v|oyun)=[a-z0-9_-]+)?$/i;
const isRemoteGame=v=>resourcePath.test(v)&&!['derslik.html','oyun-test-merkezi.html'].includes(v.split('?')[0]);
const add=(p,t,c='')=>{const n=document.createElement(t);n.textContent=c;p.append(n);return n};
const btn=(p,c,fn)=>{const n=add(p,'button',c);n.type='button';n.onclick=fn;return n};
function field(p,name,type){
 const l=add(p,'label');l.style.cssText='display:grid;gap:5px;margin:0 0 12px';
 add(l,'span',name);
 const c=add(l,type==='select'?'select':type==='textarea'?'textarea':'input');
 if(!['select','textarea'].includes(type)) c.type=type;
 return c;
}
async function catalog(db,kind){
 if(kind==='reading')return reading;
 if(kind==='game'){
  const [res, rows]=await Promise.all([fetch('icerik-katalogu.json',{cache:'no-store'}),db.from('class_games').select('id').eq('published',true)]);
  if(!res.ok||rows.error)throw Error('Oyunlar alınamadı');
  const live=new Set((rows.data||[]).map(x=>x.id));
  const data=await res.json();
  return (data.items||[]).filter(g=>g.kind==='game'&&g.visibility==='shared'&&live.has(aliases[g.id]||g.id)&&isRemoteGame(g.url)).map(g=>[g.subject+' · '+g.title,g.url]);
 }
 const r=await db.from('online_tests').select('id,title,subject,pdf_url,questions,mode').eq('published',true).order('created_at',{ascending:false});
 if(r.error) throw r.error;
 return (r.data||[]).filter(x=>x.mode!=='game'&&(kind==='pdf'?!!x.pdf_url:Array.isArray(x.questions)&&x.questions.length>0)).map(x=>[x.subject+' · '+x.title,x.id]);
}
function href(a){
 if(a.kind==='online'||a.kind==='pdf')return uuid.test(a.content_ref)?'oyun-test-merkezi.html?section=tests&tab='+a.kind+'&odevtest='+encodeURIComponent(a.content_ref)+'&v=20261210-odev2':'';
 if(a.kind==='reading')return reading.some(x=>x[1]===a.content_ref)?a.content_ref:'';
 return a.kind==='game'&&isRemoteGame(a.content_ref)?a.content_ref:'';
}
export function asIstanbulTime(value){
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))return null;
 const date=new Date(value+':00+03:00');
 return Number.isFinite(+date)?date:null;
}
export function assignmentStatus(a,completion,now=Date.now()){
 if(a.cancelled)return 'Geri çekildi';
 if(completion)return 'Teslim edildi';
 if(now<new Date(a.starts_at).getTime())return 'Planlandı';
 if(now>=new Date(a.ends_at).getTime())return 'Süresi doldu';
 return 'Açık';
}

export function remainingLabel(ms){
 if(ms<=0)return 'Süre doldu';
 const totalMinutes=Math.ceil(ms/60000);
 const days=Math.floor(totalMinutes/1440), hours=Math.floor((totalMinutes%1440)/60), mins=totalMinutes%60;
 if(days)return days+' gün'+(hours?' '+hours+' saat':'')+' kaldı';
 if(hours)return hours+' saat'+(mins?' '+mins+' dk':'')+' kaldı';
 return mins+' dk kaldı';
}
async function loadHomeworkStatus(db){
 const [r,c]=await Promise.all([
  db.from('homework_demo_assignments').select('id,kind,title,content_ref,instructions,starts_at,ends_at,cancelled').order('starts_at',{ascending:false}),
  db.from('homework_demo_completions').select('assignment_id,completed_at')
 ]);
 if(r.error||c.error)throw Error('Ödev durumu alınamadı');
 return {rows:r.data||[],dones:c.data||[]};
}
function deadlinePill(parent,a,home=false){
 const n=add(parent,'strong','');n.dataset.homeworkDeadline=a.ends_at;n.className='homework-deadline';
 if(home){n.dataset.homeworkHomeDeadline='true';n.title='Son teslim: '+formatter.format(new Date(a.ends_at))}
 updateDeadlinePill(n);return n;
}
export function homeDeadlineLabel(left){
 if(left<=0)return remainingLabel(left);
 const day=86400000, rounded=Math.ceil(left/day);
 const label=rounded>=2&&rounded*day-left<=90*60000?rounded+' gün kaldı':remainingLabel(left);
 return 'Ödev teslimine '+label;
}
function updateDeadlinePill(n){
 const left=Date.parse(n.dataset.homeworkDeadline)-Date.now();
 n.textContent=n.dataset.homeworkHomeDeadline==='true'?homeDeadlineLabel(left):remainingLabel(left);
 n.dataset.urgent=left<=6*3600000?'true':'false';
}
function liveHomework(root,active,refresh,period){
 let ticks=0;
 const clock=setInterval(()=>{
  if(!active()){clearInterval(clock);return}
  if(document.hidden||!root.getClientRects().length)return;
  root.querySelectorAll('[data-homework-deadline]').forEach(updateDeadlinePill);
  if(++ticks%period===0)Promise.resolve(refresh()).catch(()=>{});
 },1000);
}
export function renderHomeworkHome(root,db,active,openHomework){
 root.replaceChildren();
 const panel=add(root,'section');panel.className='panel homework-home';
 const heading=add(panel,'h3','📝 Ödev Durumu');heading.style.margin='0 0 7px';
 const summary=add(panel,'p','Ödevlerin kontrol ediliyor…');summary.setAttribute('role','status');
 const detail=add(panel,'ul');detail.className='homework-home-list';
 btn(panel,'Ödevlerime git',openHomework);
 let snapshot=null,busy=false,key='',errored=false;
 function paint(){
  if(!snapshot||!active())return;
  const now=Date.now(), completed=new Set(snapshot.dones.map(r=>r.assignment_id));
  const available=snapshot.rows.filter(a=>!a.cancelled);
  const next=available.filter(a=>!completed.has(a.id)&&now>=Date.parse(a.starts_at)&&now<Date.parse(a.ends_at)).sort((a,b)=>Date.parse(a.ends_at)-Date.parse(b.ends_at));
  const planned=available.filter(a=>!completed.has(a.id)&&now<Date.parse(a.starts_at)).length;
  const finished=available.filter(a=>completed.has(a.id)).length;
  const late=available.filter(a=>!completed.has(a.id)&&now>=Date.parse(a.ends_at)).length;
  const signature=JSON.stringify([next.map(a=>[a.id,a.title,a.ends_at]),planned,finished,late,errored]);
  if(key===signature)return;key=signature;
  const caps=[next.length?next.length+' ödev bekliyor':'Şu anda açık ödev yok'];
  if(planned)caps.push(planned+' planlandı');
  if(finished)caps.push(finished+' tamamlandı');
  if(late)caps.push(late+' süresi doldu');
  summary.textContent=caps.join(' · ')+(errored?' · Son kayıtlar gösteriliyor.':'');
  detail.replaceChildren();
  next.slice(0,3).forEach(a=>{
    const entry=add(detail,'li');add(entry,'span',a.title);deadlinePill(entry,a,true);
  });
  panel.dataset.hasHomework=next.length?'true':'false';
 }
 async function sync(){
  if(busy||!active())return;
  busy=true;
  try{const data=await loadHomeworkStatus(db);if(!active())return;snapshot=data;errored=false;paint()}
  catch{if(active()){errored=true;if(snapshot)paint();else summary.textContent='Ödev durumu alınamadı. Ödevlerim bölümünden tekrar deneyebilirsin.'}}
  finally{busy=false}
 }
 sync();
 liveHomework(root,active,()=>{paint();return sync()},5);
}


export function homeworkGroup(a,done,now=Date.now()){
 const s=assignmentStatus(a,done,now);
 if(a.cancelled)return 'withdrawn';
 if(done)return 'done';
 if(s==='Açık')return 'active';
 return s==='Planlandı'?'planned':'expired';
}
const groupLabels={active:'Aktif',done:'Tamamlandı',planned:'Planlandı',expired:'Süresi doldu',withdrawn:'Geri çekildi'};
function statusTag(parent,key){
 const e=add(parent,'span',groupLabels[key]);e.className='hw-badge';e.dataset.hwState=key;return e;
}
function datesLabel(x){return formatter.format(new Date(x))}
function downloadPilotReport(rows,dones){
 const safe=v=>{let x=String(v??'');if(/^[\s]*[=+@\-]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"'};
 const header=['Ödev','İçerik türü','Öğrenci','Başlangıç','Bitiş','Durum','Bildirim saati'];
 const lines=rows.map(a=>[a.title,kinds[a.kind],'Demo Öğrenci',datesLabel(a.starts_at),datesLabel(a.ends_at),groupLabels[homeworkGroup(a,dones.get(a.id))],dones.has(a.id)?datesLabel(dones.get(a.id)):'']);
 const bytes='\ufeff'+[header,...lines].map(x=>x.map(safe).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob([bytes],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Dijital_Derslik_Demo_Odev_Raporu.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
export async function renderManagedHomework(root,db,role,active){
 const teacher=role==='teacher';
 const shell=add(root,'article');shell.className='panel hw-shell'+(teacher?'':' hw-study');
 const top=add(shell,teacher?'header':'div');top.className='hw-overview';
 if(!teacher)add(top,'span','ÇALIŞMA ALANIM').className='hw-eyebrow';
 add(top,'h3',teacher?'Ödev Takibi':'Ödevlerim');
 add(top,'p',teacher?'Demo Öğrenci · Atama ve tamamlanma takibi':'Teslim tarihlerini ve tamamladığın ödevleri buradan takip et.');
 const layout=add(shell,'div');layout.className=teacher?'hw-teacher-layout':'hw-student-layout';
 const main=add(layout,'section');main.className='hw-main';
 const control=add(main,'div');control.className='hw-control';
 let filter=null,csv=null;
 if(teacher){
  filter=field(control,'Durum filtresi','select');filter.replaceChildren(new Option('Tüm durumlar',''),...Object.entries(groupLabels).map(([key,label])=>new Option(label,key)));
  csv=btn(control,'Raporu indir',()=>{const rows=filtered(snapshot?.rows||[]);if(rows.length)downloadPilotReport(rows,mapDone())});
  csv.className='alt';csv.disabled=true;
 }
 const list=add(main,'div');list.className='hw-list';
 const notice=add(main,'p');notice.className='hw-notice';notice.setAttribute('role','status');
 let snapshot=null,refreshing=false,seq=0,lastKey='',openRows=new Set(),openedGroups=new Map(),drafts=new Map();
 const work=add(layout,'div');work.hidden=true;
 function openAssignment(a){
  if(!active()||homeworkGroup(a,mapDone().get(a.id))!=='active'){refresh(false);return}
  main.hidden=true;work.hidden=false;work.replaceChildren();
  let draft=drafts.get(a.id);if(!draft){draft={};drafts.set(a.id,draft)}
  function back(){work.replaceChildren();work.hidden=true;main.hidden=false;list.querySelector('[data-open-assignment="'+a.id+'"]')?.focus()}
  homeworkReader(work,a,{back,link:href(a),loadTest:ref=>demoHomeworkTest(db,ref),active,date:datesLabel,initial:draft,submit:async answers=>{
   const r=await db.from('homework_demo_completions').insert({assignment_id:a.id,answers});
   if(r.error&&r.error.code!=='23505')throw Error(r.error.code==='23514'?'Teslim doğrulanamadı. Soruları yeniden yükleyip tekrar dene.':'Teslim kaydedilemedi. Süreyi ve bağlantını kontrol et.');
   if(active()){drafts.delete(a.id);openedGroups.set('done',true);back();notice.textContent='Ödevin teslim edildi.';await refresh(false);list.querySelector('[data-hw-group="done"] summary')?.focus()}
  }});
 }
 function mapDone(){return new Map((snapshot?.dones||[]).map(r=>[r.assignment_id,r.completed_at]))}
 const sorted=rows=>[...rows].sort((a,b)=>new Date(a.ends_at)-new Date(b.ends_at));
 function filtered(rows){const dones=mapDone();return sorted(rows).filter(a=>!filter?.value||homeworkGroup(a,dones.get(a.id))===filter.value)}
 if(filter)filter.onchange=()=>paint(false);
 if(teacher){
  const formPanel=add(layout,'aside');formPanel.className='hw-form-panel';
  add(formPanel,'h4','Hızlı Ödev Oluştur');
  const form=add(formPanel,'form');
  const kind=field(form,'1. Ödev türü','select');kind.replaceChildren(...Object.entries(kinds).map(([k,label])=>new Option(label,k)));
  const resource=field(form,'2. Yayımdaki içerik','select');resource.required=true;
  const who=add(form,'p','Alıcı: Demo Öğrenci');who.className='hw-demo-target';
  const start=field(form,'3. Başlangıç tarihi ve saati','datetime-local');start.required=true;
  const end=field(form,'4. Bitiş tarihi ve saati','datetime-local');end.required=true;
  const instructions=field(form,'Öğretmen notu (isteğe bağlı)','textarea');instructions.maxLength=1200;
  const submit=add(form,'button','Demo Öğrenciye ata');submit.type='submit';
  const msg=add(form,'p');msg.setAttribute('role','status');
  let options=[],request=0,saving=false;
  async function refreshCatalog(){
   const n=++request;options=[];submit.disabled=true;resource.disabled=true;msg.textContent='';
   resource.replaceChildren(new Option('İçerikler yükleniyor…',''));
   try{
    const data=await catalog(db,kind.value);if(n!==request||!active())return;options=data;
    resource.replaceChildren(new Option(data.length?'İçerik seçin':'Bu türde yayımlanmış içerik yok',''),...data.map(([label,url])=>new Option(label,url)));
    resource.disabled=!data.length;submit.disabled=!data.length||saving;
   }catch{if(n===request&&active()){resource.replaceChildren(new Option('İçerikler alınamadı',''));msg.textContent='İçerikler alınamadı. Türü yeniden seçin.'}}
  }
  kind.onchange=refreshCatalog;
  form.onsubmit=async e=>{
   e.preventDefault();if(saving||!active())return;
   const first=asIstanbulTime(start.value),last=asIstanbulTime(end.value),item=options.find(x=>x[1]===resource.value);
   if(!item){msg.textContent='Önce bir içerik seçin.';return}
   if(!first||!last||last<=first||last.getTime()<=Date.now()){msg.textContent='Bitiş, başlangıçtan ve şu anki saatten sonra olmalı.';return}
   saving=true;submit.disabled=true;msg.textContent='Kaydediliyor…';
   try{
    const r=await db.from('homework_demo_assignments').insert({kind:kind.value,title:item[0].slice(0,180),content_ref:item[1],instructions:instructions.value.trim(),starts_at:first.toISOString(),ends_at:last.toISOString()});
    if(!active())return;
    if(r.error){msg.textContent='Atama kaydedilemedi. Tarihleri kontrol edip tekrar deneyin.';return}
    resource.value='';instructions.value='';msg.textContent='Demo Öğrenciye atandı.';await refresh(false);
   }catch{if(active())msg.textContent='Atama doğrulanamadı. Yeniden atamadan önce listeyi kontrol edin.'}
   finally{saving=false;submit.disabled=!options.length}
  };
  refreshCatalog();
 }
 function detailsLink(row,id,detail){
  const b=btn(row,openRows.has(id)?'Kapat':'İncele',()=>{
   const show=detail.hidden;
   detail.hidden=!show;b.textContent=show?'Kapat':'İncele';b.setAttribute('aria-expanded',String(show));
   if(show)openRows.add(id);else openRows.delete(id);
  });
  b.className='alt';
  b.setAttribute('aria-expanded',String(openRows.has(id)));
 }
 function renderTeacher(rows,dones){
  csv.disabled=!rows.length;
  if(!rows.length){add(list,'p','Bu durumda ödev bulunmuyor.');return}
  const table=add(list,'table');table.className='hw-table';
  const header=add(add(table,'thead'),'tr');
  ['Ödev','Bitiş tarihi','Tamamlayan','Durum','İşlem'].forEach(x=>{const th=add(header,'th',x);th.scope='col'});
  const body=add(table,'tbody');
  rows.forEach(a=>{
   const done=dones.get(a.id),status=homeworkGroup(a,done);
   const row=add(body,'tr');row.className='hw-table-row';
   function cell(label){const c=add(row,'td');c.dataset.label=label;return c}
   const title=cell('Ödev');add(title,'strong',a.title);add(title,'small',kinds[a.kind]);
   add(cell('Bitiş tarihi'),'time',datesLabel(a.ends_at)).dateTime=a.ends_at;
   add(cell('Tamamlayan'),'span',done?'1 / 1':'0 / 1');
   statusTag(cell('Durum'),status);
   const action=cell('İşlem');
   const sub=add(body,'tr');sub.className='hw-table-detail';sub.hidden=!openRows.has(a.id);
   detailsLink(action,a.id,sub);
   const content=add(sub,'td');content.colSpan=5;
   add(content,'h4',a.title);
   add(content,'p','Başlangıç: '+datesLabel(a.starts_at)+' · Bitiş: '+datesLabel(a.ends_at));
   const grid=add(content,'dl');grid.className='hw-detail-grid';
   const fields=[['Öğrenci','Demo Öğrenci'],['Durum',groupLabels[status]],['Sonuç',done?'Teslim kaydı var':'Henüz teslim yok'],['Teslim',done?datesLabel(done):'—']];
   fields.forEach(([k,v])=>{const f=add(grid,'div');add(f,'dt',k);add(f,'dd',v)});
   if(a.instructions)add(content,'p',a.instructions).className='hw-instructions';
   if(!a.cancelled){
    const msg=add(content,'p');msg.setAttribute('role','status');
    const retract=btn(content,'Ödevi geri çek',()=>{
     retract.hidden=true;msg.textContent='Demo Öğrenci bu atamayı artık görmeyecek.';
     const confirm=btn(content,'Onayla',async()=>{
      confirm.disabled=true;
      try{const r=await db.from('homework_demo_assignments').update({cancelled:true}).eq('id',a.id).eq('cancelled',false).select('id').maybeSingle();if(r.error||!r.data)throw Error();if(active())await refresh(false)}
      catch{if(active()){msg.textContent='İşlem doğrulanamadı. Listeyi kontrol edin.';confirm.disabled=false}}
     });confirm.dataset.homeworkConfirm='true';
     const cancel=btn(content,'Vazgeç',()=>{confirm.remove();cancel.remove();retract.hidden=false;msg.textContent=''});
    });retract.className='alt';
   }
  });
 }
 function renderStudent(rows,dones){
  const groups=[
   {id:'active',label:'Aktif ödevlerim',on:true,test:k=>k==='active',empty:'Şu anda aktif ödevin yok.'},
   {id:'done',label:'Tamamlanan ödevler',on:false,test:k=>k==='done',empty:'Henüz tamamlanan ödevin yok.'},
   {id:'other',label:'Planlanan ve süresi dolan ödevler',on:false,test:k=>k==='planned'||k==='expired'}
  ];
  for(const group of groups){
   const current=sorted(rows.filter(a=>group.test(homeworkGroup(a,dones.get(a.id)))));
   if(!current.length&&!group.empty)continue;
   const fold=add(list,'details');fold.className='hw-fold';fold.dataset.hwGroup=group.id;fold.open=openedGroups.get(group.id)??group.on;
   fold.ontoggle=()=>{if(fold.isConnected)openedGroups.set(group.id,fold.open)};
   const label=add(fold,'summary');add(label,'span',group.label);add(label,'span',String(current.length)).className='hw-count';
   if(!current.length){add(fold,'p',group.empty).className='hw-empty';continue}
   const flow=add(fold,'div');flow.className='hw-student-rows';
   for(const a of current){
    const done=dones.get(a.id),state=homeworkGroup(a,done);
    const box=add(flow,'section');box.className='hw-student-row';
    const title=add(box,'div');add(title,'h4',a.title);
    const meta=add(title,'div');meta.className='hw-row-meta';add(meta,'span',kinds[a.kind]);statusTag(meta,state);
    if(a.instructions)add(title,'p',a.instructions).className='hw-instructions';
    const dates=add(box,'div');dates.className='hw-deadline-cell';add(dates,'small','Bitiş tarihi');
    add(dates,'time',datesLabel(a.ends_at)).dateTime=a.ends_at;
    if(state==='active')deadlinePill(dates,a);
    if(state==='planned')add(dates,'small','Açılış: '+datesLabel(a.starts_at));
    if(done)add(dates,'small','Teslim: '+datesLabel(done));
    if(state==='active'){
     const actions=add(box,'div');actions.className='hw-row-actions';
     const open=btn(actions,'Ödevi yap',()=>openAssignment(a));open.className='hw-do';open.dataset.openAssignment=a.id;
    }
   }
  }
 }
 function paint(silent){
  if(!active()||!snapshot)return;
  const dones=mapDone(),full=snapshot.rows;
  const k=JSON.stringify([full,snapshot.dones.map(d=>[d.assignment_id,d.completed_at]).sort(),full.map(a=>homeworkGroup(a,dones.get(a.id))),filter?.value]);
  if(silent&&(k===lastKey||list.querySelector('[data-homework-confirm]')))return;
  lastKey=k;list.replaceChildren();
  if(teacher)renderTeacher(filtered(full),dones);else renderStudent(full,dones);
 }
 async function refresh(silent=false){
  if(silent&&refreshing)return;
  const n=++seq;refreshing=true;
  try{
   const data=await loadHomeworkStatus(db);
   if(n!==seq||!active())return;
   snapshot=data;paint(silent);
  }catch{if(!silent&&n===seq&&active())notice.textContent='Ödev bilgileri alınamadı. Tekrar deneyin.'}
  finally{if(n===seq)refreshing=false}
 }
 const reload=btn(control,'Yenile',()=>refresh(false));reload.className='alt';
 await refresh(false);
 if(active())liveHomework(root,active,()=>refresh(true),5);
}
