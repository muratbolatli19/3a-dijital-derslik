const create=(root,tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;root.append(e);return e};
const button=(root,label,listener)=>{const b=create(root,'button',label);b.type='button';b.onclick=listener;return b};
export async function demoHomeworkTest(db,ref){
 const {data:{session}}=await db.auth.getSession();
 if(!session)throw Error('Oturum sona erdi. Lütfen yeniden giriş yap.');
 // Match the existing online test centre's request headers.
 const res=await fetch('https://zhmkyfouskthqgrhvhqp.supabase.co/functions/v1/online-test-api',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:'sb_publishable_YcqB4BO9knYzHk4KKLye3A_ilBb6I9u','Content-Type':'application/json'},body:JSON.stringify({action:'list'})});
 if(!res.ok)throw Error('Sorular yüklenemedi.');
 const data=await res.json();
 const test=data?.tests?.find(t=>t.id===ref&&t.mode!=='game');
 if(!test||!Array.isArray(test.questions)||!test.questions.length)throw Error('Bu test şu anda açık değil.');
 return test;
}
export async function homeworkReader(root,a,{back,link,loadTest,submit,active,date,initial,practice=false}){
 const view=create(root,'section');view.className='hw-reader';
 button(view,'← Ödevlerime dön',back).className='alt';
 const h=create(view,'h3',a.title);h.tabIndex=-1;
 const due=create(view,'p',practice?'Alıştırma · Yıldız Ligi puanı vermez.':'Son teslim: '+date(a.ends_at));due.className='hw-reader-due';
 if(a.instructions)create(view,'p',a.instructions).className='hw-reader-note';
 h.focus();
 if(a.kind!=='online'){
  if(link){const l=create(view,'a',a.kind==='pdf'?'PDF’yi indir':'Ödev içeriğini aç');l.href=link;l.target='_blank';l.rel='noopener';l.className='hw-do'}
  create(view,'p','Bu ödev türünde otomatik teslim doğrulaması henüz yok. İçeriği açmak teslim sayılmaz.');
  return;
 }
 const status=create(view,'p','Sorular hazırlanıyor…');status.setAttribute('role','status');
 let test;
 try{test=await loadTest(a.content_ref)}catch(e){if(active()&&view.isConnected){status.textContent=e.message;button(view,'Soruları yeniden yükle',()=>{view.remove();homeworkReader(root,a,{back,link,loadTest,submit,active,date,initial,practice})}).className='alt'}return;}
 if(!active()||!view.isConnected)return;
 const items=test.questions;
 if(items.some(q=>typeof q.prompt!=='string'||!Array.isArray(q.options)||q.options.length<2)){status.textContent='Bu testin soru biçimi açılamadı.';return}
 const version=JSON.stringify(items.map(q=>[q.prompt,q.options]));
 const draft=initial.version===version?initial.answers:Array(items.length).fill(null);
 initial.version=version;initial.answers=draft;
 const progress=create(view,'progress');progress.max=items.length;progress.setAttribute('aria-label','Cevaplanan soru sayısı');
 const form=create(view,'form');form.className='hw-questions';
 items.forEach((q,i)=>{
  const field=create(form,'fieldset');create(field,'legend',(i+1)+'. '+q.prompt);
  q.options.forEach((opt,k)=>{
   const label=create(field,'label');const radio=create(label,'input');radio.type='radio';radio.name='cevap-'+i;radio.value=k;radio.checked=draft[i]===k;
   create(label,'span',String.fromCharCode(65+k)+') '+opt);
   radio.onchange=()=>{draft[i]=k;paint()};
  });
 });
 const bottom=create(form,'div');bottom.className='hw-submit-area';
 const summary=create(bottom,'p');summary.id='hw-delivery-hint';
 const delivery=create(bottom,'button',practice?'Alıştırmayı bitir':'Ödevi teslim et');delivery.type='submit';delivery.setAttribute('aria-describedby',summary.id);
 const feedback=create(bottom,'p');feedback.setAttribute('role','status');
 let sending=false,delivered=false;
 function paint(){
  const count=draft.filter(x=>x!==null).length;
  progress.value=count;status.textContent=count+' / '+items.length+' soru cevaplandı';
  delivery.disabled=sending||delivered||count!==items.length;
  summary.textContent=practice?(count===items.length?'Cevapların hazır. Sonucunu görebilirsin.':'Kalan: '+(items.length-count)):count===items.length?'Bütün soruları cevapladın. Ödevini teslim edebilirsin.':'Teslim etmek için tüm soruları cevapla. Kalan: '+(items.length-count);
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(delivery.disabled||!active()||!view.isConnected)return;
  if(!practice&&Date.now()>=Date.parse(a.ends_at)){feedback.textContent='Teslim süresi doldu.';return}
  sending=true;paint();const fields=[...form.querySelectorAll('fieldset')];fields.forEach(f=>f.disabled=true);feedback.textContent=practice?'Sonucun hesaplanıyor…':'Teslim kaydediliyor…';
  try{const r=await submit([...draft]);delivered=true;if(view.isConnected)feedback.textContent=practice?r.correct+' / '+r.total+' doğru. Yıldız Ligi puanı eklenmedi.':'Ödev teslim edildi.'}
  catch(e){if(view.isConnected)feedback.textContent=e.message||'Teslim kaydedilemedi. Tekrar dene.'}
  finally{sending=false;if(!delivered)fields.forEach(f=>f.disabled=false);paint()}
 };
 paint();
}
