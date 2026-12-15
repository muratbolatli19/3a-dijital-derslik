const subjectNames=['Türkçe','Matematik','Fen Bilimleri','Hayat Bilgisi'];
const dayMs=86400000, baseDay=Date.parse('2026-11-23');
const weekIndex=s=>{const d=Date.parse(s);return Number.isFinite(d)?10+Math.round((d-baseDay)/(7*dayMs))+(s<'2026-11-16'?1:0):null};
function localDay(s){
 const date=new Date(s);if(!Number.isFinite(+date))return '';
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric'}).formatToParts(date).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function weekStart(s){const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d))return '';d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)}
const dateLabel=s=>new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Istanbul'}).format(new Date(s));
function contentWeek(title,date){
 const m=String(title).match(/\b(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?\s*\.?\s*Hafta\b/i);
 return m?m[1]+(m[2]?'–'+m[2]:'')+'. Hafta':weekLabel(weekStart(localDay(date)));
}
const weekLabel=d=>weekIndex(d)==null?'Hafta belirtilmemiş':weekIndex(d)+'. Hafta';
const key=(a,b)=>a+'|'+b;
const before=(time,boundary)=>Number.isFinite(Date.parse(time))&&Date.parse(time)<boundary;
const after=(time,boundary)=>Number.isFinite(Date.parse(time))&&Date.parse(time)>=boundary;
const cmp=(a,b)=>new Intl.Collator('tr').compare(a,b);
function namesMap(points){
 const map=new Map(),dup=new Set();
 for(const row of points||[]){if(map.has(row.name))dup.add(row.name);else map.set(row.name,row)}
 for(const name of dup)map.delete(name);return map;
}

export function buildPeriodModel(data,archive=false){
 const {cutAt,lessons,activities,progress,tests,scores,assignments,submissions,people}=data, limit=Date.parse(cutAt);
 if(!Number.isFinite(limit))throw Error('Dönem başlangıcı okunamadı.');
 const day=localDay(cutAt), firstWeek=weekStart(day), isTime=(x)=>archive?before(x,limit):after(x,limit);
 const lessonList=lessons.filter(l=>l.published&&!l.deleted_at&&l.week_start&&(archive?l.week_start<firstWeek:l.week_start>=firstWeek));
 const ls=new Set(lessonList.map(l=>l.id));const byLesson=new Map();
 for(const a of activities){if(a.deleted_at||!ls.has(a.lesson_id))continue;const list=byLesson.get(a.lesson_id)||[];list.push(a);byLesson.set(a.lesson_id,list)}
 for(const list of byLesson.values())list.sort((a,b)=>Number(a.ordinal)-Number(b.ordinal));
 const done=new Set(progress.filter(p=>p.status==='completed'&&isTime(p.updated_at)).map(p=>key(p.student_id,p.activity_id)));
 const activeTests=tests.filter(t=>t.published&&!t.pdf_url&&Number(t.questionCount)>0&&isTime(t.created_at));
 const scoreMap=new Map();
 for(const s of scores){if(!isTime(s.created_at))continue;const k=key(s.student_id,s.test_id),old=scoreMap.get(k);if(!old||Date.parse(s.created_at)>Date.parse(old.created_at))scoreMap.set(k,s)}
 const submitMap=new Map(submissions.filter(s=>isTime(s.completed_at)).map(s=>[s.assignment_id,s]));
 const byPerson=new Map();
 for(const a of assignments){if(a.cancelled||!(archive?before(a.created_at,limit):after(a.created_at,limit))||Date.parse(a.starts_at)>data.now)continue;
  const v=byPerson.get(a.student_id)||[];v.push(a);byPerson.set(a.student_id,v)}
 const points=namesMap(archive?data.archivePoints:data.activePoints);
 return people.map(person=>{
  const rows=[];
  for(const l of lessonList){
   const acts=byLesson.get(l.id)||[];
   if(!acts.length)continue;
   const missing=acts.filter(a=>!done.has(key(person.id,a.id))).map(a=>({title:a.prompt||'Etkinlik '+a.ordinal,order:a.ordinal}));
   rows.push({week:weekLabel(l.week_start),subject:l.subject,title:l.title,kind:'Ders etkinlikleri',status:!missing.length?'Tamamlandı':missing.length===acts.length?'Tamamlama kaydı yok':'Kısmen tamamlandı',done:acts.length-missing.length,total:acts.length,missing,needsReview:missing.length>0});
  }
  for(const t of activeTests){
   const result=scoreMap.get(key(person.id,t.id));const known=result?.correct_count!=null&&Number.isFinite(Number(result.correct_count));const c=known?Number(result.correct_count):null;
   rows.push({week:contentWeek(t.title,t.created_at),subject:t.subject,title:t.title,kind:/deneme|karma|genel tekrar/i.test(t.title)?'Online deneme':'Online test',status:result?'Sonuç kaydı var':'Sonuç kaydı yok',correct:c,questionCount:t.questionCount,missedCorrect:known?Math.max(0,t.questionCount-c):null,needsReview:!result||(known&&c<t.questionCount)});
  }
  for(const a of byPerson.get(person.id)||[]){
   const completion=submitMap.get(a.id);const open=Date.parse(a.ends_at)>(archive?limit:data.now);
   rows.push({week:contentWeek(a.title,a.starts_at),subject:a.subject,title:a.title,kind:'Online ödev',status:completion?'Teslim edildi':open?(archive?'Kapanışta süresi açıktı':'Teslim süresi açık'):'Teslim kaydı yok',correct:completion?.correct_count,needsReview:!completion&&!open});
  }
  rows.sort((a,b)=>(parseInt(b.week,10)||0)-(parseInt(a.week,10)||0)||cmp(a.subject,b.subject)||cmp(a.kind,b.kind)||cmp(a.title,b.title));
  return {person,rows,points:points.get(person.display_name)};
 }).sort((a,b)=>cmp(a.person.display_name,b.person.display_name));
}

async function paged(db,name,cols,order,apply=q=>q){
 const items=[];
 for(let from=0;from<25000;from+=500){
  let query=apply(db.from(name).select(cols));
  for(const field of order) query=query.order(field,{ascending:true});
  const r=await query.range(from,from+499);
  if(r.error)throw Error(name+' yüklenemedi.');
  items.push(...(r.data||[]));
  if((r.data||[]).length<500)return items;
 }
 throw Error('Kayıt sayısı güvenli rapor sınırını aştı.');
}
async function fetchData(db){
 const [archive,cycle,people,lessons,activities,progress,tests,scores,assignments,submissions]=await Promise.all([
  db.rpc('teacher_league_archives_v1'),db.rpc('league_points_v2'),
  paged(db,'profiles','id,display_name,active',['id'],q=>q.eq('role','student').eq('active',true)),
  paged(db,'lessons','id,title,subject,week_start,published,deleted_at',['id']),
  paged(db,'activities','id,lesson_id,ordinal,prompt,deleted_at',['id']),
  paged(db,'progress','student_id,activity_id,status,updated_at',['student_id','activity_id'],q=>q.eq('status','completed')),
  paged(db,'online_tests','id,title,subject,created_at,pdf_url,published,questions',['id'],q=>q.eq('published',true).is('pdf_url',null)),
  paged(db,'test_scores','id,student_id,test_id,correct_count,created_at',['id']),
  paged(db,'lesson_homework_assignments','id,student_id,title,subject,starts_at,ends_at,created_at,cancelled',['id'],q=>q.eq('cancelled',false)),
  paged(db,'lesson_homework_submissions','assignment_id,correct_count,completed_at',['assignment_id'])
 ]);
 if(archive.error)throw Error('Dönem sınırı ve arşiv okunamadı.');
 if(cycle.error)throw Error('Güncel Yıldız Ligi puanları okunamadı.');
 const latest=(archive.data||[]).filter(x=>x.is_final&&Number.isFinite(Date.parse(x.captured_at))).sort((a,b)=>Date.parse(b.captured_at)-Date.parse(a.captured_at))[0];
 if(!latest)throw Error('Onaylı dönem kapanışı bulunamadı. Eski kayıtlar güncel olarak gösterilmedi.');
 return {cutAt:latest.captured_at,archivePoints:latest.scores,activePoints:cycle.data,people,lessons,activities,progress,tests:tests.map(({questions,...t})=>({...t,questionCount:Array.isArray(questions)?questions.length:0})),scores,assignments,submissions,now:Date.now()};
}
function mk(tag,text,host){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(host)host.append(n);return n}
function chip(n,status){const c=mk('span',status,n);c.style.cssText='display:inline-block;padding:3px 9px;border-radius:999px;background:#eaf0fb;color:#243e68;font-weight:600';if(/Tamamlandı$|Teslim edildi|Sonuç kaydı var/.test(status))c.style.background='#e1f4e9';return c}
function details(parent,label){const host=mk('details',null,parent);host.className='teacher-fold';mk('summary',label,host);return host}
function cell(row,value){const td=mk('td',value,row);td.style.cssText='padding:8px;border-bottom:1px solid #d5deef;vertical-align:top';return td}
function fmt(r){
 if(r.kind==='Ders etkinlikleri')return r.done+'/'+r.total+' etkinlik tamamlandı';
 if(r.correct==null)return '';
 return r.kind==='Online ödev'?r.correct+' doğru':r.correct+'/'+r.questionCount+' doğru'+(r.missedCorrect>0?' · '+r.missedCorrect+' yanlış veya boş':'');
}
function csvDownload(rows,arch){
 const head=['Öğrenci','Hafta','Ders','Çalışma türü','Çalışma','Durum','Sonuç','Eksik görevler'];
 const data=[head,...rows.flatMap(x=>x.rows.map(r=>[x.person.display_name,r.week,r.subject,r.kind,r.title,r.status,fmt(r),(r.missing||[]).map(m=>m.title).join(' | ')]))];
 const esc=x=>{let s=String(x??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const url=URL.createObjectURL(new Blob(['\ufeff'+data.map(row=>row.map(esc).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=mk('a');a.href=url;a.download=arch?'3A-arsiv-ogrenci-raporu.csv':'3A-guncel-ogrenci-raporu.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function buildPane(host,model,mode,period){
 const filters=mk('div',null,host);filters.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin:.8rem 0';
 const mkSelect=(label,first,items)=>{const wrap=mk('label',label+' ',filters),s=mk('select',null,wrap);mk('option',first,s).value='';for(const [v,text] of items)mk('option',text,s).value=v;return s};
 const weeks=[...new Set(model.flatMap(x=>x.rows.map(r=>r.week)))].sort((a,b)=>(parseInt(b,10)||0)-(parseInt(a,10)||0));
 const week=mkSelect('Hafta','Tüm haftalar',weeks.map(x=>[x,x]));
 const subs=[...new Set(model.flatMap(x=>x.rows.map(r=>r.subject)))].sort((a,b)=>(subjectNames.includes(a)?subjectNames.indexOf(a):99)-(subjectNames.includes(b)?subjectNames.indexOf(b):99)||cmp(a,b));
 const subject=mkSelect('Ders','Tüm dersler',subs.map(x=>[x,x]));
 const student=mkSelect('Öğrenci','Tüm öğrenciler',model.map(x=>[x.person.id,x.person.display_name]));
 const exportBtn=mk('button','📥 Raporu CSV indir',filters);exportBtn.type='button';
 const out=mk('div',null,host);
 const going=()=>model.filter(x=>!student.value||x.person.id===student.value).map(x=>({...x,rows:x.rows.filter(r=>(!week.value||r.week===week.value)&&(!subject.value||r.subject===subject.value)&&(mode!=='missing'||r.needsReview))}));
 const draw=()=>{
  const rows=going();out.replaceChildren();exportBtn.disabled=!rows.some(x=>x.rows.length);
  const size=rows.filter(x=>x.rows.length).length;
  mk('p',mode==='missing'?size+' öğrencinin seçili çalışmalarda eksik veya incelemeye açık sonucu var.':rows.length+' öğrenci gösteriliyor.',out);
  if(!size){mk('p',mode==='missing'?'Seçili dönemde ve filtrelerde gösterilecek eksik yok.':'Seçili dönemde ve filtrelerde yayımlanmış çalışma bulunmuyor.',out);return}
  for(const x of rows){
   if(!x.rows.length)continue;
   const line=details(out,x.person.display_name+' · '+x.rows.length+' çalışma');line.open=!!student.value;
   if(x.points&&mode!=='missing')mk('p','⭐ Dönem toplamı: '+x.points.total+' · Ödev puanı: '+x.points.homework,line);
   const sc=mk('div',null,line);sc.style.cssText='overflow:auto;max-width:100%';
   const table=mk('table',null,sc);table.style.cssText='width:100%;min-width:580px;border-collapse:collapse;text-align:left';
   const header=mk('tr',null,mk('thead',null,table));
   for(const s of ['Hafta / Ders','Çalışma','Durum']){const th=mk('th',s,header);th.style.padding='8px'}
   const body=mk('tbody',null,table);
   for(const r of x.rows){const tr=mk('tr',null,body);
    cell(tr,r.week+' · '+r.subject);
    const desc=cell(tr,r.title);mk('small',r.kind,desc).style.display='block';
    const st=cell(tr,null);chip(st,r.status);if(fmt(r))mk('p',fmt(r),st).style.margin='5px 0';
    if(r.missing?.length){const sub=mk('details',null,st);mk('summary',r.missing.length+' eksik etkinliği göster',sub);const list=mk('ul',null,sub);for(const m of r.missing)mk('li',(m.order?'Etkinlik '+m.order+': ':'')+m.title,list)}
   }
  }
 };
 for(const input of [week,subject,student])input.addEventListener('change',draw);
 exportBtn.addEventListener('click',()=>csvDownload(going(),period==='archive'));draw();
}

export async function mountPeriodReports(db,host,active){
 if(!host)return;
 host.replaceChildren();
 const nav=mk('div',null,host);nav.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px';
 const now=mk('button','Bu Dönem',nav),old=mk('button','Geçmiş Dönem Arşivi',nav);
 for(const b of [now,old]){b.type='button';b.disabled=true}
 const slot=mk('div',null,host);
 const status=mk('p','Dönem raporları yükleniyor…',slot);status.setAttribute('role','status');
 try{
  const data=await fetchData(db);if(!active()||!slot.isConnected)return;
  const current=buildPeriodModel(data),archive=buildPeriodModel(data,true);
  function draw(arch){
   slot.replaceChildren();now.setAttribute('aria-pressed',String(!arch));old.setAttribute('aria-pressed',String(arch));
   mk('h3',arch?'Geçmiş Dönem Arşivi':'Bu Dönem',slot);
   mk('p',arch?dateLabel(data.cutAt)+' dönem geçişinden önceki kayıtlar. Geçmiş puanlar kapanış arşivinden gelir.':dateLabel(data.cutAt)+' tarihinde başlayan dönem. Önceki çalışmalar bu sayılara katılmaz.',slot);
   mk('p','“Sonuç kaydı yok” testin tamamlandığının sistemde doğrulanamadığı anlamına gelir. PDF açma ve yazdırma izlenmez. Testlerde yanlış ve boş ayırımı tutulmuyorsa toplamı gösterilir.',slot).className='muted';
   const rp=details(slot,'📊 Öğrenci Raporları'), mp=details(slot,'📌 Eksik Çalışmalar');
   rp.open=true;const model=arch?archive:current; buildPane(rp,model,'report',arch?'archive':'current');
   mp.addEventListener('toggle',()=>{if(mp.open&&mp.children.length===1)buildPane(mp,model,'missing',arch?'archive':'current')});
  }
  now.disabled=false;old.disabled=false;now.onclick=()=>draw(false);old.onclick=()=>draw(true);draw(false);
 }catch(e){if(active()&&status.isConnected)status.textContent='Rapor yüklenemedi: '+e.message}
}
