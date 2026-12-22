// Shared 3/A game account/league bridge. Preview never submits records.
export function gameLeague(gameId){
 const preview=new URLSearchParams(location.search).get('preview')==='1'||location.protocol==='file:';
 const modules=preview?Promise.resolve(null):import('./yildiz-ligi-oyun-kaydi.js?v=4').catch(()=>null);
 const account=modules.then(async m=>{
  if(!m)return null;
  const {data:{user},error}=await m.db.auth.getUser();if(error||!user)return null;
  const {data:p}=await m.db.from('profiles').select('display_name,role,active').eq('id',user.id).maybeSingle();
  return p?.active&&p.role==='student'?{id:user.id,name:String(p.display_name||'').trim().split(/\s+/)[0].slice(0,25)}:null;
 }).catch(()=>null);
 async function save(answers){
  if(preview)return {text:'Önizleme · Yıldız Ligi kaydı yapılmadı.'};
  try{
   const m=await modules,p=await account;
   if(!m)throw Error('Bağlantı kurulamadı');
   if(!p)return {text:'Alıştırma tamamlandı. Yıldız Ligi puanı için aktif öğrenci hesabıyla giriş yap.'};
   const {data:{user}}=await m.db.auth.getUser();if(user?.id!==p.id)return {text:'Oturum değişti. Puan kaydetmek için yeniden giriş yap.'};
   let timer;
   const out=await Promise.race([m.saveLeagueScore({game_id:gameId,answers:answers.slice()}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Bağlantı zaman aşımı')),14000)})]).finally(()=>clearTimeout(timer));
   if(out.league_paused)return {text:'22.30–07.00 arasında Yıldız Ligi puanı verilmez. Puan saatlerinde tekrar oynayabilirsin.'};
   if(out.legacy_period)return {text:'Bu oyundan şu anda Yıldız Ligi puanı alınamıyor.'};
   if(out.already)return {text:'Bu çalışmayı daha önce tamamladın. Alıştırma için oynayabilirsin, ancak Yıldız Ligi puanı vermez.'};
   if(out.practice)return {text:'Alıştırma tamamlandı. Yıldız Ligi puanı için öğrenci oturumu gerekir.'};
   return {text:'Yıldız Ligi’ne '+out.added+' puan kaydedildi.'};
  }catch{return {text:'Puan henüz kaydedilemedi. Bağlantıyı kontrol edip yeniden dene.',retry:true}}
 }
 return {account,save,preview};
}
