export const warning='Bu çalışmayı daha önceden tamamladınız. Alıştırma için yapabilirsiniz, ancak Yıldız Ligi puanı vermez.';
let activeDialog;
export function acknowledge(){
 if(activeDialog)return activeDialog;
 if(!document.body)return Promise.resolve();
 activeDialog=new Promise(resolve=>{
  const d=document.createElement('dialog'), h=document.createElement('h2'), p=document.createElement('p'), b=document.createElement('button');
  d.id='derslik-replay-dialog';h.id='derslik-replay-title';p.id='derslik-replay-message';h.textContent='Alıştırma modu';p.textContent=warning;b.textContent='Devam Et';b.type='button';
  d.setAttribute('aria-labelledby',h.id);d.setAttribute('aria-describedby',p.id);
  const css=document.createElement('style');
  css.textContent='#derslik-replay-dialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(91vw,30rem);max-width:none;max-height:85dvh;overflow:auto;background:#fff;color:#24354c;border:1px solid #d7e4f2;border-radius:20px;padding:clamp(16px,5vw,27px);font:16px/1.45 system-ui;box-shadow:0 18px 55px #14275955;z-index:2147483647}#derslik-replay-dialog::backdrop{background:#14213988}#derslik-replay-dialog h2{color:#264e84;margin:0 0 8px;font-size:1.32rem}#derslik-replay-dialog p{color:#24354c;margin:0 0 16px}#derslik-replay-dialog button{width:100%;min-height:46px;padding:10px 16px;border:0;border-radius:11px;background:#245aa5;color:white;font:700 1rem system-ui;cursor:pointer}#derslik-replay-dialog button:focus-visible{outline:3px solid #e1a328;outline-offset:2px}';
  const before=document.activeElement;d.append(css,h,p,b);document.body.append(d);
  const done=()=>{d.remove();if(before?.isConnected&&before!==document.body)before.focus?.({preventScroll:true});resolve()};
  b.onclick=()=>{if(d.open&&typeof d.close==='function')d.close();else done()};
  d.addEventListener('close',done,{once:true});
  try{d.showModal()}catch{d.setAttribute('open','');d.setAttribute('role','dialog')}
  b.focus({preventScroll:true});
 }).finally(()=>{activeDialog=null});
 return activeDialog;
}
const seen=new WeakMap();
export async function warnOnce(owner,key){
 if(!seen.has(owner))seen.set(owner,new Set());
 const session=seen.get(owner);
 if(!session.has(key)){session.add(key);await acknowledge()}
}
const history={game:['class_game_scores','game_id'],test:['test_scores','test_id'],reading:['reading_comprehension_results','story_id'],task:['progress','activity_id','status','completed'],lesson:['learning_awards','lesson_id']};
export async function replayState(db,kind,id,opts={}){
 if(opts.completed===true)return {repeat:true,reason:'completed'};
 try{
  let who=opts.student;
  if(!who){
   const {data:{session}}=await db.auth.getSession();
   if(!session)return {repeat:false};
   who=session.user.id;
  }
  if(!id||!who)return {repeat:false};
  let h=null;
  const desc=history[kind];
  if(desc&&opts.completed===undefined&&kind!=='lesson'){
   let q=db.from(desc[0]).select(desc[1]).eq('student_id',who).eq(desc[1],id);
   if(desc[2])q=q.eq(desc[2],desc[3]);
   h=q.limit(1);
  }
  const [status,old]=await Promise.all([db.rpc('league_content_status_v2',{p_kind:kind,p_content:id}),h]);
  if(old?.data?.length)return {repeat:true,reason:'completed'};
  if(!status?.error&&status?.data===false)return {repeat:true,reason:'previous'};
 }catch{}
 return {repeat:false};
}
const routes={
 'buyuk-harf-balonu.html':'buyuk-harf-balonu','pizza-ustasi.html':'pizza-ustasi','tehlike-radari.html':'tehlike-radari',
 'saglik-kalkani.html':'saglik-kalkani','yuvarlama-koprusu.html':'yuvarlama-koprusu','kelime-galaksisi.html':'klasik-kelime-galaksisi-v1',
 'noktalama-okculuk.html':'tr-noktalama-dedektifleri-v1','renkli-saat-kasifleri.html':'mat-renkli-saat-kasifleri-v1','maden-kasifleri.html':'fen-maden-kasifleri-v1',
 'kelime-galaksisi-15.html':'tr-kelime-galaksisi-15-v1','fosil-avcilari.html':'fosil-avcilari','roma-arenasinda-yeniceri.html':'mat-roma-yeniceri-v1',
 'helikopter-operasyonu.html':'hb-trafik-helikopter-v1','sebep-sonuc-ekspresi.html':'tr-sebep-sonuc-ekspresi-v1','metin-postanesi.html':'tr-metin-postanesi-seyirce-v1',
 'kronometre-sampiyonu.html':'mat-kronometre-sampiyonu-v1','madde-avi.html':'fen-madde-avi-v1','trafik-kasifleri.html':'hb-trafik-kasifleri-seyirce-v1',
 'okuma-anlama.html':['reading','kayip-anahtar-1'],'okuma-anlama-serce.html':['reading','kucuk-serce-1'],'okuma-anlama-fosil.html':['reading','fosil-1'],'okuma-anlama-uzunluk.html':['reading','pano-otuz-santimetre-1-kampanya-202612'],'okuma-anlama-kutle.html':['reading','paylasim-terazisi-1-kampanya-202612'], 'okuma-anlama-paralarimiz.html':['reading','kucuk-alisveris-buyuk-iyilik-1-kampanya-202612']
};
export async function checkLaunch(){
 const route=routes[location.pathname.split('/').at(-1)];
 if(!route||new URLSearchParams(location.search).get('preview')==='1')return;
 const [kind,id]=Array.isArray(route)?route:['game',route];
 const connected=(async()=>{
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm');
  const db=createClient('https://zhmkyfouskthqgrhvhqp.supabase.co','sb_publishable_YcqB4BO9knYzHk4KKLye3A_ilBb6I9u');
  const {data:{session}}=await db.auth.getSession();if(!session)return null;
  const {data:profile}=await db.from('profiles').select('role,active').eq('id',session.user.id).maybeSingle();
  return profile?.role==='student'&&profile.active?{db,options:{student:session.user.id}}:null;
 })().catch(()=>null);
 const ready=(async()=>{
  const ctx=await bounded(connected);
  if(ctx&&(await bounded(replayState(ctx.db,kind,id,ctx.options)))?.repeat)await acknowledge();
 })();
 let pass=false,busy=false,booting=true;
 ready.finally(()=>{booting=false});
 // Hold the first Start control while the practice check is pending.
 document.addEventListener('click',async e=>{
  const b=e.target.closest?.('button');if(!b||pass||b.disabled)return;
  const again=(kind==='reading'&&b.id==='speedReset')||(kind==='game'&&(/^(again|replay|restart)$/i.test(b.id)||b.classList.contains('again')||/^(yeniden oyna|tekrar oyna|yeni rotaya çık)[.\s]*$/i.test(b.textContent.trim())));
  const start=/^(start|play|speedStart)$/i.test(b.id)||/^(oyuna başla|rotaya başla|başla)[.\s]*$/i.test(b.textContent.trim());
  if(!again&&!(booting&&start))return;
  e.preventDefault();e.stopImmediatePropagation();if(busy)return;busy=true;
  try{
   await ready;
   const ctx=again?await bounded(connected):null;
   if(ctx&&(await bounded(replayState(ctx.db,kind,id,ctx.options)))?.repeat)await acknowledge();
   if(b.isConnected){pass=true;b.click()}
  }finally{pass=false;busy=false}
 },true);
 await ready;

}
function bounded(p){let timer;return Promise.race([p,new Promise(r=>{timer=setTimeout(()=>r(null),3500)})]).finally(()=>clearTimeout(timer))}

