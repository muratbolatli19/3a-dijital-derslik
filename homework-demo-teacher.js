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
 if(completion)return 'Öğrenci tamamladı olarak işaretledi';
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

export async function renderManagedHomework(root,db,role,active){
 const teacher=role==='teacher';
 const panel=add(root,'article');panel.className='panel';
 add(panel,'h3',teacher?'Demo öğrenciye ödev ver':'Öğretmenimin verdiği ödevler');
 add(panel,'p',teacher?'Alıcı: yalnızca Demo Öğrenci. Saatler Türkiye saatidir. Atamalar sınıfa açılmaz.':'Ödev bağlantısı başlangıç ve bitiş saatleri arasında burada açılır. Mevcut ders içerikleri kendi menülerinde erişilebilir kalır.');
 if(teacher){
  const form=add(panel,'form');
  const kind=field(form,'Ödev türü','select');
  kind.replaceChildren(...Object.entries(kinds).map(([key,label])=>new Option(label,key)));
  const resource=field(form,'Yayımdaki içerik','select');resource.required=true;
  const instructions=field(form,'Öğretmen notu (isteğe bağlı)','textarea');instructions.maxLength=1200;
  const dates=add(form,'div');dates.className='grid';
  const start=field(dates,'Başlangıç tarihi ve saati','datetime-local');start.required=true;
  const end=field(dates,'Bitiş tarihi ve saati','datetime-local');end.required=true;
  const submit=add(form,'button','Demo Öğrenciye ata');submit.type='submit';
  const message=add(form,'p');message.setAttribute('role','status');
  let items=[], seq=0, saving=false;
  async function refreshCatalog(){
   const version=++seq;items=[];submit.disabled=true;resource.disabled=true;
   resource.replaceChildren(new Option('İçerikler yükleniyor…',''));
   try{
    const list=await catalog(db,kind.value);
    if(version!==seq||!active())return;
    items=list;
    resource.replaceChildren(new Option(items.length?'İçerik seçin':'Bu türde yayımlanmış içerik yok',''),...items.map(([text,ref])=>new Option(text,ref)));
    resource.disabled=!items.length;submit.disabled=!items.length;
   }catch{
    if(version!==seq||!active())return;
    resource.replaceChildren(new Option('İçerikler alınamadı',''));
    message.textContent='İçerik listesi alınamadı. Türü değiştirip yeniden deneyin.';
   }
  }
  kind.onchange=()=>{message.textContent='';refreshCatalog()};
  form.onsubmit=async e=>{
   e.preventDefault();
   if(saving||!active())return;
   const startDate=asIstanbulTime(start.value),endDate=asIstanbulTime(end.value),item=items.find(x=>x[1]===resource.value);
   if(!startDate||!endDate||endDate<=startDate||endDate.getTime()<=Date.now()){message.textContent='Bitiş, başlangıçtan ve şu anki saatten sonra olmalı.';return}
   if(!item){message.textContent='Önce bir içerik seçin.';return}
   saving=true;submit.disabled=true;message.textContent='Kaydediliyor…';
   try{
    const r=await db.from('homework_demo_assignments').insert({kind:kind.value,title:item[0].slice(0,180),content_ref:item[1],instructions:instructions.value.trim(),starts_at:startDate.toISOString(),ends_at:endDate.toISOString()});
    if(!active())return;
    if(r.error){message.textContent='Atama kaydedilemedi. Tarihleri kontrol edip tekrar deneyin.';return}
    resource.value='';instructions.value='';message.textContent='Yalnızca Demo Öğrenciye atandı.';
    await refreshList();
   }catch{if(active())message.textContent='Atama doğrulanamadı. Tekrar denemeden önce listeyi yenileyin.'}
   finally{saving=false;submit.disabled=!items.length}
  };
  refreshCatalog();
 }
 const statusHeading=add(panel,'h3',teacher?'Ödev Durumu · Demo Öğrenci':'Ödev Durumu');
 const statusHint=add(panel,'p',teacher?'Demo Öğrenci “Tamamladım” dediğinde durum bu ekranda otomatik güncellenir.':'Aktif ödevlerin kalan süresini ve gönderdiklerini burada görebilirsin.');
 const controls=add(panel,'div');btn(controls,'Listeyi yenile',()=>refreshList());
 const list=add(panel,'div');list.setAttribute('aria-live','polite');
 let listSeq=0,lastKey='',refreshing=false;
 async function refreshList(silent=false){
  if(silent&&refreshing)return;
  const version=++listSeq;refreshing=true;
  if(!silent&&!list.childNodes.length)add(list,'p','Atamalar yükleniyor…');
  try{
   const {rows,dones}=await loadHomeworkStatus(db);
   if(version!==listSeq||!active())return;
   const completed=new Map(dones.map(x=>[x.assignment_id,x.completed_at]));
   const key=JSON.stringify([rows,dones.map(x=>[x.assignment_id,x.completed_at]).sort(),rows.map(a=>assignmentStatus(a,completed.get(a.id)))]);
   if(silent&&(key===lastKey||list.querySelector('[data-homework-confirm]')))return;
   lastKey=key;
   list.replaceChildren();
   if(!rows.length)add(list,'p',teacher?'Henüz tarihli ödev atanmadı.':'Öğretmeniniz henüz tarihli bir ödev vermedi.');
   for(const a of rows){
    const done=completed.get(a.id),state=assignmentStatus(a,done);
    const box=add(list,'section');box.className='panel';
    add(box,'h4',a.title);
    add(box,'p',kinds[a.kind]+' · '+state);
    if(state==='Açık')deadlinePill(box,a);
    add(box,'p','Başlangıç: '+formatter.format(new Date(a.starts_at))+' | Bitiş: '+formatter.format(new Date(a.ends_at)));
    if(a.instructions)add(box,'p',a.instructions).style.whiteSpace='pre-wrap';
    if(done)add(box,'p','Bildirim saati: '+formatter.format(new Date(done)));
    const info=add(box,'p');info.setAttribute('role','status');
    if(teacher&&!a.cancelled){
     const retract=btn(box,'Ödevi geri çek',()=>{
      retract.hidden=true;info.textContent='Demo Öğrenci bu atamayı artık görmeyecek.';
      const confirm=btn(box,'Geri çekmeyi onayla',async()=>{
       confirm.disabled=true;
       try{const r=await db.from('homework_demo_assignments').update({cancelled:true}).eq('id',a.id).eq('cancelled',false).select('id').maybeSingle();if(r.error||!r.data)throw Error();if(active())await refreshList()}
       catch{if(active()){info.textContent='İşlem doğrulanamadı. Listeyi yenileyin.';confirm.disabled=false}}
      });
      confirm.dataset.homeworkConfirm='true';
      const cancel=btn(box,'Vazgeç',()=>{confirm.remove();cancel.remove();retract.hidden=false;info.textContent=''});
     });
    }
    if(!teacher&&(state==='Açık'||(done&&Date.now()<new Date(a.ends_at).getTime()))){
     const url=href(a);
     if(url){
      const link=add(box,'a',a.kind==='pdf'?'İndirilebilir ödevi aç':'İçeriği aç');
      link.href=url;link.target='_blank';link.rel='noopener';
      link.onclick=e=>{if(!active()||Date.now()>=new Date(a.ends_at).getTime()){e.preventDefault();refreshList()}};
     }
     if(!done){
      const finish=btn(box,'Tamamladım',async()=>{
       finish.disabled=true;info.textContent='Öğretmen ekranına kaydediliyor…';
       try{const r=await db.from('homework_demo_completions').insert({assignment_id:a.id});if(r.error&&r.error.code!=='23505')throw Error();if(active())await refreshList()}
       catch{if(active()){info.textContent='Kayıt alınamadı. Teslim süresini kontrol edip listeyi yenileyin.';finish.disabled=false}}
      });
      add(box,'p','Tamamladım dediğinde öğretmeninin ödev ekranına kaydedilir. İçerik puanın değişmez.');
     }
    }
   }
  }catch{
   if(!silent&&version===listSeq&&active()){lastKey='';list.replaceChildren();add(list,'p','Ödev listesi alınamadı. Listeyi yenileyin.')}
  }finally{if(version===listSeq)refreshing=false}
 }
 await refreshList();
 if(active())liveHomework(root,active,()=>refreshList(true),5);
}
