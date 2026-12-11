const add=(p,t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;p.append(n);return n};
const fold=(root,title)=>{const d=add(root,'details');d.className='student-growth-fold';add(d,'summary',title);return add(d,'div')};
const rows=x=>Array.isArray(x)?x:x?[x]:[];
const sub=a=>rows(a.lesson_homework_submissions)[0];
export async function renderLearningGrowth(root,db,role,account,active){
 if(!active())return;
 root.replaceChildren();const wrap=add(root,'div');wrap.className='panel';
 const status=add(wrap,'p','Gelişim özeti yükleniyor…');status.setAttribute('role','status');
 const read=()=>active()&&root.contains(wrap);
 try{
  const field=role==='teacher'?'teacher_id':'student_id';
  const ar=await db.from('lesson_homework_assignments').select('id,test_id,title,subject,ends_at,lesson_homework_submissions(answers,completed_at,correct_count,league_points)').eq(field,account).eq('cancelled',false).lte('starts_at',new Date().toISOString()).order('ends_at',{ascending:false}).limit(role==='teacher'?500:120);
  if(ar.error)throw ar.error;if(!read())return;const tasks=ar.data||[];
  if(role==='teacher'){
   const delivered=tasks.filter(a=>Array.isArray(sub(a)?.answers));
   let tests=[];if(delivered.length){const rr=await db.from('lesson_homework_tests').select('id,questions').in('id',[...new Set(delivered.map(a=>a.test_id))]);if(rr.error)throw rr.error;tests=rr.data||[];}
   if(!read())return;status.remove();add(wrap,'h2','Sınıf Nerede Takıldı?');add(wrap,'p','Gönderdiğiniz online ödevlerde yalnızca teslim edilen yanıtlar sayılır. Teslim etmeyenler yanlış sayılmaz.');
   const bank=new Map(tests.map(x=>[x.id,x.questions]));const stats=new Map();
   for(const a of delivered){const questions=bank.get(a.test_id);if(!Array.isArray(questions))continue;const answers=sub(a).answers;questions.forEach((q,i)=>{if(!Number.isInteger(q.correct_index)||!Number.isInteger(answers[i]))return;const key=a.test_id+':'+i;let s=stats.get(key);if(!s){s={total:0,wrong:0,subject:a.subject,title:a.title,q};stats.set(key,s)}s.total++;if(answers[i]!==q.correct_index)s.wrong++});}
   const items=[...stats.values()].filter(s=>s.wrong>0).sort((a,b)=>b.wrong-a.wrong||b.wrong/b.total-a.wrong/a.total).slice(0,12);
   if(!items.length)add(wrap,'p',delivered.length?'Teslim edilen ödevlerde gösterilecek yanlış cevap yok.':'Henüz teslim edilmiş online ödev yok.');
   for(const s of items){const d=add(wrap,'details');add(d,'summary',s.subject+' · '+s.wrong+'/'+s.total+' yanlış · '+s.title);add(d,'p',s.q.prompt);add(d,'p',s.q.rationale||'Çözüm açıklaması eklenmemiş.');}
   return;
  }
  status.remove();add(wrap,'h2','Öğrenci ve Veli Gelişimi');
   const overview=fold(wrap,'Öğrenci ve Veli Gelişim Özeti');
  add(overview,'p','Burada yalnızca açık olan öğrenci hesabının online ödevleri görünür. Velinizle birlikte inceleyebilirsiniz.');
  const completed=tasks.filter(a=>sub(a)?.completed_at).length;add(overview,'p',completed+' teslim edildi · '+(tasks.length-completed)+' teslim edilmedi');
  const list=tasks.length?add(overview,'ul'):null;for(const a of tasks){const s=sub(a),done=s?.completed_at;add(list,'li',a.subject+' · '+a.title+' — '+(done?'Teslim edildi'+(s.correct_count!=null?' · '+s.correct_count+' doğru':''):new Date(a.ends_at)<new Date()?'Süresi doldu · Teslim edilmedi':'Teslim edilmedi'));}if(!tasks.length)add(overview,'p','Henüz bu öğrenciye gönderilmiş ödev yok.');
  const mistakes=fold(wrap,'Yanlışlarımdan Öğreniyorum');add(mistakes,'p','Teslim ettiğin ödevlerin süresi dolduğunda yanlış cevap açıklamaları burada görünür.');
  const wrong=await db.rpc('my_closed_homework_mistakes');if(!read())return;
  if(wrong.error){add(mistakes,'p','Yanlış cevaplar şu anda yüklenemedi.');return;}
  if(!rows(wrong.data).length)add(mistakes,'p','Şu an gösterilecek yanlış cevap yok.');
  for(const s of rows(wrong.data)){const d=add(mistakes,'details');add(d,'summary',s.subject+' · '+s.title);add(d,'p',s.prompt);add(d,'p','Senin cevabın: '+(s.picked??'—'));add(d,'p','Doğru cevap: '+(s.correct??'—'));if(s.rationale)add(d,'p',s.rationale);}
 }catch{if(read()){if(!status.isConnected)wrap.append(status);status.textContent='Gelişim özeti yüklenemedi. Bu, kayıt olmadığı anlamına gelmez.'}}
}