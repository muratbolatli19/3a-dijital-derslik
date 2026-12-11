import {homeworkReader} from './odev-coz.js?v=2';
const add=(p,t,s='')=>{const n=document.createElement(t);n.textContent=s;p.append(n);return n};
const button=(p,s,fn,cls)=>{const b=add(p,'button',s);b.type='button';b.onclick=fn;if(cls)b.className=cls;return b};
const fmt=new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Istanbul'});
const date=x=>fmt.format(new Date(x));
const formatLocal=d=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}).format(d).replace(' ','T');
const toDate=s=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)?Date.parse(s+':00+03:00'):NaN;
const field=(p,s,t)=>{const l=add(p,'label');add(l,'span',s);const e=add(l,t==='select'||t==='textarea'?t:'input');if(e.tagName==='INPUT')e.type=t;return e};
async function rows(db,role,id){
 let q=db.from('lesson_homework_assignments').select('id,batch_id,test_id,title,subject,instructions,starts_at,ends_at,cancelled,student_id,lesson_homework_submissions(completed_at,correct_count,league_points)').order('ends_at');
 q=role==='teacher'?q.eq('teacher_id',id):q.eq('student_id',id).eq('cancelled',false);
 const {data,error}=await q;
 if(error)throw error;
 return (data||[]).map(a=>{const s=Array.isArray(a.lesson_homework_submissions)?a.lesson_homework_submissions[0]:a.lesson_homework_submissions;return {...a,done:s?.completed_at||null,correct:s?.correct_count??null,points:s?.league_points??null}});
}
export function renderAssignedHomework(root,db,id,active,onSaved=()=>{},showEmpty=false){
 root.replaceChildren();root.hidden=true;root.className='hw-shell hw-study private-homework-home';
 let showing=false,signature='',snapshot=[],busy=false,drafts=new Map();
 const status=add(root,'p');status.setAttribute('role','status');status.hidden=true;
 const body=add(root,'div');const reader=add(root,'div');reader.hidden=true;
 async function refresh(){
  if(!active()||busy)return;
  busy=true;
  try{
   const data=await rows(db,'student',id);
   if(!active())return;
   snapshot=data;
   if(showing&&!data.some(x=>x.id===showing&&!x.cancelled&&!x.done&&Date.parse(x.ends_at)>Date.now())){
    reader.replaceChildren();reader.hidden=true;body.hidden=false;showing=false;status.hidden=false;status.textContent='Bu ödev artık teslim edilemiyor.';
   }
   draw();
  }catch{/* Do not show a blank assignment section on a transport error. */}
  finally{busy=false}
 }
 function draw(force=false){
  root.hidden=!snapshot.length&&!showEmpty;
  const now=Date.now(), open=snapshot.filter(a=>!a.done&&now<Date.parse(a.ends_at)), done=snapshot.filter(a=>a.done);
  const expired=snapshot.filter(a=>!a.done&&now>=Date.parse(a.ends_at));
  const key=JSON.stringify([open,done,expired]);
  if(!force&&key===signature)return;signature=key;
  body.replaceChildren();
  if(!snapshot.length){if(showEmpty)add(body,'p','Şu anda sana gönderilmiş ödev yok.');return;}
  const card=add(body,'section');card.className='panel homework-home';card.dataset.hasHomework=String(open.length>0);
  add(card,'h3','📝 Ödev Durumu');
  if(open.length)add(card,'p',open.length+' yeni ders ödevin var.');if(open.length)add(card,'small','Doğru başına 10 puan. 22.30–07.00 arasında teslim alınır, Yıldız Ligi puanı verilmez.');
  function list(parent,arr,kind){
   for(let a of arr){
    const item=add(parent,'article');item.className='hw-assigned-row';
    const content=add(item,'div');add(content,'strong',a.subject+' · '+a.title);add(content,'small',a.done?'Teslim: '+date(a.done):'Son teslim: '+date(a.ends_at));if(a.correct!==null)add(content,'small',a.correct+' doğru · Yıldız Ligi +'+a.points+' puan');
    if(kind==='active')button(item,'Ödevi yap',()=>openTest(a),'hw-do');
    else add(item,'span',kind==='done'?'Teslim edildi':'Süresi doldu').className='hw-badge';
   }
  }
  list(card,open,'active');
  if(done.length){const fold=add(card,'details');add(fold,'summary','Tamamlanan ödevler ('+done.length+')');list(fold,done,'done')}
  if(expired.length){const fold=add(card,'details');add(fold,'summary','Süresi dolan ödevler ('+expired.length+')');list(fold,expired,'expired')}
 }
 function openTest(a){
  if(!active()||Date.now()>=Date.parse(a.ends_at))return refresh();
  showing=a.id;body.hidden=true;reader.hidden=false;reader.replaceChildren();status.hidden=true;
  if(!drafts.has(a.id))drafts.set(a.id,{});
  const back=()=>{showing=false;reader.hidden=true;reader.replaceChildren();body.hidden=false;body.querySelector('button')?.focus()};
  homeworkReader(reader,{...a,title:a.subject+' · '+a.title,kind:'online'},{back,active,date,initial:drafts.get(a.id),loadTest:async()=>{
   let r=await db.rpc('open_lesson_homework',{p_assignment_id:a.id});
   if(r.error||!Array.isArray(r.data?.questions)||!r.data.questions.length)throw Error('Bu ödev şu anda açılamıyor.');
   return r.data;
  },submit:async answers=>{
   let r=await db.from('lesson_homework_submissions').insert({assignment_id:a.id,answers}).select('correct_count,league_points').maybeSingle();
   if(r.error&&r.error.code!=='23505')throw Error('Ödev kaydedilemedi. Teslim süresini ve bağlantını kontrol et.');
   if(!active())return;
   drafts.delete(a.id);back();status.hidden=false;status.textContent='Ödevin teslim edildi.'+(r.data?.correct_count!=null?' '+r.data.correct_count+' doğru · Yıldız Ligi +'+r.data.league_points+' puan.':'');await refresh();void Promise.resolve().then(onSaved).catch(()=>{});
  }});
 }
 refresh();
 const timer=setInterval(()=>{if(!active()||!root.isConnected){clearInterval(timer);return}if(!document.hidden)refresh()},10000)
}
export function renderTeacherHomeworkBank(root,db,id,active,renderDemo){
 root.replaceChildren();
 const panel=add(root,'section');panel.className='panel hw-shell hw-study hw-bank';
 const header=add(panel,'div');header.className='hw-overview';
 add(header,'span','ÖĞRETMEN PANELİ').className='hw-eyebrow';add(header,'h3','Ödev Yönetimi');
 add(header,'p','Ödevi inceleyin, gönderin ve teslimleri aynı yerden takip edin.');
 const toolbar=add(panel,'div');toolbar.className='hw-management-toolbar';
 const tabs=add(toolbar,'div');tabs.className='hw-manage-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Ödev yönetimi');
 let quickMode=false;
 const bankTab=button(tabs,'Ödev Testleri',()=>{quickMode=false;openTab(0);syncQuick()},'alt');
 const historyTab=button(tabs,'Ödev Takibi',()=>openTab(1),'alt');
 tabs.prepend(historyTab);
 const quick=button(toolbar,'＋ Hızlı Ödev Ver',()=>{quickMode=true;openTab(0);syncQuick();test.focus()},'hw-do');
 quick.setAttribute('aria-controls','hw-management-body-0');
 const history=add(panel,'section'),bank=add(panel,'section');
 const bodies=[bank,history],tabButtons=[bankTab,historyTab];
 tabButtons.forEach((b,i)=>{b.id='hw-management-tab-'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls','hw-management-body-'+i);b.onkeydown=e=>{
  if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();
  const j=e.key==='Home'?0:e.key==='End'?1:1-i;openTab(j);tabButtons[j].focus();
 };const body=bodies[i];body.id='hw-management-body-'+i;body.setAttribute('role','tabpanel');body.setAttribute('aria-labelledby',b.id)});
 function openTab(j){quick.setAttribute('aria-expanded',String(j===0&&quickMode));tabButtons.forEach((b,i)=>{b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;bodies[i].hidden=i!==j});if(j===1)drawHistory()}
 const bankGrid=add(bank,'div');bankGrid.className='hw-management-grid';
 const controls=add(bankGrid,'div');
 const bankTitle=add(controls,'h4','Testi seç ve incele');
 const quickNote=add(controls,'p','Bir online ödev testi seçin, alıcıyı ve tarihleri belirleyin. Gönderim onayınız olmadan öğrenci ekranına düşmez.');quickNote.className='hw-quick-note';quickNote.hidden=true;
 const testRow=add(controls,'div');testRow.className='hw-management-pick';
 const test=field(testRow,'Ödev testi','select');test.required=true;
 const inspect=button(testRow,'İncele',()=>viewTest(bankPreview,test.value), 'alt');inspect.disabled=true;
 const bankPreview=add(bankGrid,'aside');bankPreview.className='hw-management-preview';bankPreview.setAttribute('aria-label','Test içeriği');
 add(bankPreview,'p','İncele’ye dokunduğunuzda sorular ve cevap anahtarı burada açılır.');
 const form=add(controls,'form');form.className='hw-bank-form';form.hidden=true;
 const openForm=button(controls,'Ödev olarak ver',()=>{form.hidden=false;scope.focus()},'hw-do');openForm.disabled=true;
  const scope=field(form,'Kime gönderilecek?','select');scope.required=true;
 scope.replaceChildren(new Option('Alıcı seçin',''),new Option('Öğrenci seç','selection'),new Option('3/A’nın tamamı (Demo hariç)','class'));
 const roster=add(form,'fieldset');roster.hidden=true;add(roster,'legend','Öğrencileri seçin');
 const rosterWrap=add(roster,'div');rosterWrap.className='hw-assigned-roster';
 const start=field(form,'Başlangıç (Türkiye saati)','datetime-local'),end=field(form,'Son teslim (Türkiye saati)','datetime-local');
 start.value=formatLocal(new Date());end.value=formatLocal(new Date(Date.now()+86400000));start.required=true;end.required=true;
 const notes=field(form,'Öğretmen notu (isteğe bağlı)','textarea');notes.maxLength=1200;
 const save=add(form,'button','Gönder');save.type='submit';save.className='hw-do';save.disabled=true;
 const msg=add(form,'p');msg.setAttribute('role','status');
 const loadStatus=add(controls,'p');loadStatus.setAttribute('role','status');
 const historyGrid=add(history,'div');historyGrid.className='hw-management-grid';
 const sent=add(historyGrid,'div');add(sent,'h4','Gönderilen ödevler');const results=add(sent,'div');const historyStatus=add(sent,'p');historyStatus.setAttribute('role','status');
 const historyPreview=add(historyGrid,'aside');historyPreview.className='hw-management-preview';historyPreview.setAttribute('aria-label','Gönderilen ödevin içeriği');add(historyPreview,'p','Gönderilen bir ödevi inceleyerek sorularını ve teslim durumunu görün.');
 const revisions=new WeakMap();
 function resetPreview(target,message){revisions.set(target,{});target.replaceChildren();add(target,'p',message)}
 async function viewTest(target,ref,batch=null){
  if(!ref||!active())return;
  const rev={};revisions.set(target,rev);target.replaceChildren();
  const loading=add(target,'p','Test soruları yükleniyor…');loading.setAttribute('role','status');
  try{
   const {data,error}=await db.from('lesson_homework_tests').select('title,subject,week_number,questions').eq('id',ref).maybeSingle();
   if(!active()||revisions.get(target)!==rev)return;
   if(error||!data||!Array.isArray(data.questions))throw Error();
   target.replaceChildren();
   const title=add(target,'h4',data.subject+' · '+data.title);title.tabIndex=-1;
   add(target,'small',data.week_number+'. Hafta · '+data.questions.length+' soru · Yalnızca öğretmen');
   if(batch?.length){
    const a=batch[0];add(target,'p','Son teslim: '+date(a.ends_at));
    const record=add(target,'details');add(record,'summary','Öğrenci teslimleri ('+batch.length+')');
    const names=new Map(students.map(p=>[p.id,p.display_name]));
    const roster=add(record,'ul');
    batch.forEach(item=>add(roster,'li',(names.get(item.student_id)||'Öğrenci')+' · '+(item.done?'Teslim: '+date(item.done)+(item.correct!==null?' · '+item.correct+' doğru · '+item.points+' puan':''):item.cancelled?'Geri çekildi':'Teslim edilmedi')));
   }
   const list=add(target,'ol');
   data.questions.forEach(q=>{
    if(!q||typeof q.prompt!=='string')return;
    const item=add(list,'li');add(item,'strong',q.prompt);
    const options=add(item,'ul');const ix=q.correct_index;
    (Array.isArray(q.options)?q.options:[]).forEach((o,k)=>{
     const li=add(options,'li',String.fromCharCode(65+k)+') '+o+(k===ix?' ✓ Doğru cevap':''));
     if(k===ix)li.className='hw-review-correct';
    });
    if(q.rationale)add(item,'small',q.rationale);
   });
   title.focus();
  }catch{if(active()&&revisions.get(target)===rev){target.replaceChildren();add(target,'p','Test içeriği alınamadı.');button(target,'Tekrar dene',()=>viewTest(target,ref,batch),'alt')}}
 }

 let tests=[],students=[],saving=false,pending=null;
 const recipients=()=>scope.value==='class'?students.filter(x=>String(x.student_code)!=='1001').map(x=>x.id):scope.value==='selection'?[...rosterWrap.querySelectorAll(':checked')].map(x=>x.value):[];
 scope.onchange=()=>{roster.hidden=scope.value!=='selection';update()};
 function syncQuick(){bankTitle.textContent=quickMode?'Hızlı Ödev Ver':'Testi seç ve incele';quickNote.hidden=!quickMode;openForm.hidden=quickMode;form.hidden=!quickMode;}
 roster.onchange=update;test.onchange=()=>{
  if(!quickMode)form.hidden=true;resetPreview(bankPreview,'Seçtiğiniz testi açmak için İncele’ye dokunun.');update()
 };
 function update(){inspect.disabled=openForm.disabled=!test.value;save.disabled=saving||!test.value||!recipients().length}
 async function drawHistory(){
  try{
   const all=await rows(db,'teacher',id);if(!active())return;results.replaceChildren();
   const groups=new Map();
   all.forEach(x=>{if(!groups.has(x.batch_id))groups.set(x.batch_id,[]);groups.get(x.batch_id).push(x)});
   if(!groups.size)add(results,'p','Henüz ödev gönderilmedi.');
   [...groups.values()].reverse().forEach(batch=>{
    const a=batch[0],others=batch.filter(x=>!x.cancelled);const row=add(results,'article');row.className='hw-assigned-row';const desc=add(row,'div');
    add(desc,'strong',a.subject+' · '+a.title);add(desc,'small',date(a.ends_at)+' · '+others.filter(x=>x.done).length+'/'+others.length+' teslim');
    const actions=add(row,'div');actions.className='hw-management-actions';
    button(actions,'İncele',()=>viewTest(historyPreview,a.test_id,batch),'alt');
    if(!others.length){add(actions,'span','Geri çekildi');return}
    const b=button(actions,'Geri çek',()=>{if(!window.confirm('Bu ödev seçili öğrencilerin ekranından kaldırılsın mı?'))return;
     b.disabled=true;db.from('lesson_homework_assignments').update({cancelled:true}).eq('batch_id',a.batch_id).eq('teacher_id',id).then(r=>{
      if(r.error){historyStatus.textContent='Ödev geri çekilemedi.';b.disabled=false}else{historyStatus.textContent='Ödev geri çekildi.';resetPreview(historyPreview,'İncelemek için bir ödev seçin.');drawHistory();}
     })},'alt');
   });
  }catch{results.textContent='Gönderim kayıtları yüklenemedi.'}
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(saving||!active())return;
  const ids=recipients(),t=tests.find(x=>x.id===test.value),begin=toDate(start.value),finish=toDate(end.value);
  if(!t||!ids.length||!Number.isFinite(begin)||!Number.isFinite(finish)||finish<=Math.max(begin,Date.now())){msg.textContent='Testi, alıcıyı ve geçerli tarih aralığını seçin.';return}
  if(!window.confirm(t.subject+' · '+t.title+' — '+ids.length+' öğrenciye gönderilsin mi?'))return;
  saving=true;update();msg.textContent='Gönderiliyor…';
  const note=notes.value.trim(),key=JSON.stringify([t.id,ids,begin,finish,note]);
  if(pending?.key!==key)pending={key,batch:crypto.randomUUID()};
  try{
   let r=await db.from('lesson_homework_assignments').insert(ids.map(student_id=>({batch_id:pending.batch,test_id:t.id,student_id,title:t.title,subject:t.subject,instructions:note,starts_at:new Date(begin).toISOString(),ends_at:new Date(finish).toISOString()})));
   if(r.error){if(r.error.code!=='23505')throw r.error;
    const prev=await db.from('lesson_homework_assignments').select('id',{head:true,count:'exact'}).eq('batch_id',pending.batch).eq('teacher_id',id);
    if(prev.error||prev.count!==ids.length)throw r.error;
   }
   if(active()){msg.textContent=ids.length+' öğrenciye gönderildi.';pending=null;scope.value='';rosterWrap.querySelectorAll('input').forEach(x=>x.checked=false);scope.onchange();await drawHistory()}
  }catch{if(active())msg.textContent='Gönderim doğrulanamadı. Listeyi kontrol edip yeniden deneyin.'}
  finally{saving=false;update()}
 };
 async function load(){
  test.replaceChildren(new Option('Yükleniyor…',''));
  try{
   const [tr,sr]=await Promise.all([
    db.from('lesson_homework_tests').select('id,title,subject,week_number').order('week_number',{ascending:false}).order('subject'),
    db.from('profiles').select('id,display_name,student_code').eq('role','student').eq('active',true).order('display_name')]);
   if(tr.error||sr.error)throw Error();if(!active())return;
   tests=tr.data||[];students=sr.data||[];
   test.replaceChildren(new Option(tests.length?'Ödev testi seçin':'Katalogda henüz test yok',''),...tests.map(t=>new Option(t.week_number+'. Hafta · '+t.subject+' · '+t.title,t.id)));
   students.forEach(s=>{const l=add(rosterWrap,'label');const c=add(l,'input');c.type='checkbox';c.value=s.id;add(l,'span',s.display_name)});
   update();
  }catch{if(active()){test.replaceChildren(new Option('Ödev testleri yüklenemedi',''));loadStatus.textContent='Ödev testleri alınamadı.';button(loadStatus,'Tekrar dene',()=>{loadStatus.replaceChildren();load()},'alt')}}
 }
 openTab(1);load();
}
