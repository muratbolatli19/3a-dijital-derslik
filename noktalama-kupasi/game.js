'use strict';
const Q=[
['Saat 8{ }de okulda olacağım.',0,'Rakamla yazılan sayılara gelen ekler kesme işaretiyle ayrılır.'],
['Sınıfımızın kütüphane köşesinde şu kitaplar var{ } masal, şiir ve öykü.',3,'Örnekler sıralanmadan önce iki nokta kullanılır.'],
['Papatya kelimesini hecelerine ayıralım: pa{ }pat-ya.',1,'Heceleri ayırmak için kısa çizgi kullanılır.'],
['Öğretmen sordu:\n{ } Kitaplarınız hazır mı?',2,'Satır başındaki konuşmada uzun çizgi kullanılır.'],
['Yarın Ankara{ }ya gideceğiz.',0,'Yer adına gelen yönelme eki kesme işaretiyle ayrılır.'],
['Okuma görevimiz 25{ }35. sayfaları kapsıyor.',1,'Sayfa aralığını göstermek için kısa çizgi kullanılır.'],
['Babam şöyle dedi{ } “Bugün birlikte kitap okuyalım.”',3,'Doğrudan aktarılan sözden önce iki nokta kullanılır.'],
['Ece arkadaşına seslendi:\n{ } Birlikte oynayalım mı?',2,'Konuşma satırının başında uzun çizgi kullanılır.'],
['Cumhuriyet Bayramı için 29 Ekim{ }de tören yaptık.',0,'Belirli bir tarihe gelen ek kesme işaretiyle ayrılır.'],
['Bir kelime satıra sığmadı:\nkaran{ }\nlık',1,'Satır sonunda hecesinden bölünen kelimeye kısa çizgi konur.'],
['Bir isteğim var{ } Defterini düzenli tut.',3,'Ardından açıklama gelen cümlenin sonuna iki nokta konur.'],
['Fidan{ }ın kitabı masada kalmış.',0,'Kişi adına gelen iyelik eki kesme işaretiyle ayrılır.'],
['Çınar cevap verdi:\n{ } Ben de yarışmaya katılacağım.',2,'Satır başında konuşan kişiyi belirtmek için uzun çizgi kullanılır.'],
['Matematik işleminde eksik işareti tamamla: 18 { } 7 = 11.',1,'Çıkarma işleminde kısa çizgi biçimindeki eksi işareti kullanılır.'],
['Çantama şunları koydum{ } cetvel, kalem ve silgi.',3,'Listeden önce iki nokta kullanılır.']
];
const symbols=['’','–','—',':'], labels=['kesme işareti','kısa çizgi','konuşma çizgisi','iki nokta'];
const $=id=>document.getElementById(id), canvas=$('fx'), court=$('court'), ctx=canvas.getContext('2d'), targets=[...document.querySelectorAll('.target')], ball=$('ball'), athlete=$('athlete');
let round=0, points=0, mistakes=0, picked=-1, doing=false, resolved=false, active=false, sound=true, drag=null, frame=0, token=0, name='', audio=null;
const GAME_ID='tr-noktalama-kupasi-v1', preview=new URLSearchParams(location.search).get('preview')==='1';
let firstAnswers=[], savedRound=null, saving=false, accountName='';
const gameModules=(preview||location.protocol==='file:')?Promise.resolve(null):import('../yildiz-ligi-oyun-kaydi.js?v=4').catch(()=>null);
const account=gameModules.then(async m=>{
 if(!m)return null;
 const {data:{user},error}=await m.db.auth.getUser();
 if(error||!user)return null;
 const {data:p}=await m.db.from('profiles').select('display_name,role,active').eq('id',user.id).maybeSingle();
 if(!p?.active||p.role!=='student')return null;
 return {id:user.id,name:String(p.display_name||'').trim().split(/\s+/)[0].slice(0,24)};
}).catch(()=>null);
account.then(p=>{accountName=p?.name||'';name=accountName;if(!p)$('leagueStart').textContent=preview?'Öğretmen önizlemesi · Lige puan yazılmaz.':'Alıştırma modu · Lig puanı için öğrenci hesabıyla giriş yap.';});
async function saveFinished(){
 if(!savedRound||saving)return;const packet=savedRound; const net=$('leagueResult'),retry=$('retryLeague');saving=true;retry.hidden=true;$('restart').disabled=true;
 try{
  if(preview||location.protocol==='file:'){net.textContent='Alıştırma bitti. Yıldız Ligi kaydı yapılmadı.';return}
  const m=await gameModules,p=await account;
  if(!m){throw Error('Bağlantı kurulamadı');}
  if(!p){net.textContent='Alıştırma tamamlandı. Yıldız Ligi için aktif öğrenci oturumu açın.';return}
  const {data:{user}}=await m.db.auth.getUser();if(user?.id!==p.id){net.textContent='Oturum değişti. Puan kaydetmek için yeniden giriş yapın.';return}
  net.textContent='Yıldız Ligi puanı kontrol ediliyor…';
  let timer;const out=await Promise.race([m.saveLeagueScore(packet),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Bağlantı zaman aşımı')),14000)})]).finally(()=>clearTimeout(timer));
  if(packet!==savedRound)return;
  if(out.league_paused)net.textContent='22.30–07.00 arasında Yıldız Ligi puanı verilmez. Puan saatlerinde tekrar oynayabilirsin.';
  else if(out.legacy_period)net.textContent='Bu oyundan şu anda Yıldız Ligi puanı alınamıyor.';
  else if(out.already)net.textContent='Bu oyundan daha önce '+out.score+' puan kaydedildi. Tekrar oynadığında yeni puan eklenmez.';
  else if(out.practice)net.textContent='Alıştırma tamamlandı. Yıldız Ligi için öğrenci oturumu gerekir.';
  else net.textContent='Yıldız Ligi’ne '+out.added+' puan kaydedildi.';
 }catch{if(packet===savedRound){net.textContent='Puan henüz kaydedilemedi. Bağlantıyı kontrol edip yeniden deneyin.';retry.hidden=false;}}
 finally{saving=false;$('restart').disabled=false;}
}
$('retryLeague').onclick=saveFinished;
const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const W=()=>court.clientWidth,H=()=>court.clientHeight, center=el=>{let r=el.getBoundingClientRect(),c=court.getBoundingClientRect();return{x:r.left-c.left+r.width/2,y:r.top-c.top+r.height/2}};
function resize(){const d=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(W()*d);canvas.height=Math.round(H()*d);ctx.setTransform(d,0,0,d,0,0);if(active&&!doing&&picked>=0)aimLine()}
new ResizeObserver(resize).observe(court);
const clear=()=>ctx.clearRect(0,0,W(),H());
function say(txt){if(!sound||!('speechSynthesis'in window))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(txt);u.lang='tr-TR';u.rate=.95;const tr=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('tr'));if(tr)u.voice=tr;speechSynthesis.speak(u)}catch(e){}}
function unlock(){if(!sound)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}}
function soundHit(kind){if(!sound)return;unlock();if(!audio)return;try{const t=audio.currentTime;const n=Math.floor(audio.sampleRate*(kind==='hit'?.08:.14));const b=audio.createBuffer(1,n,audio.sampleRate);let v=b.getChannelData(0);for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*Math.exp(-i/(n*.14));const src=audio.createBufferSource();src.buffer=b;const filter=audio.createBiquadFilter();filter.type='bandpass';filter.frequency.value=kind==='hit'?1400:450;filter.Q.value=.65;const g=audio.createGain();g.gain.value=.36;src.connect(filter).connect(g).connect(audio.destination);src.start(t);
const o=audio.createOscillator(),a=audio.createGain();o.type='sine';o.frequency.setValueAtTime(kind==='hit'?330:160,t);o.frequency.exponentialRampToValueAtTime(kind==='hit'?180:91,t+.09);a.gain.setValueAtTime(.15,t);a.gain.exponentialRampToValueAtTime(.001,t+.13);o.connect(a).connect(audio.destination);o.start(t);o.stop(t+.14)}catch{}}
function setPose(i){athlete.src=i===2?'noktalama-kupasi/pose2.png':'noktalama-kupasi/pose'+i+'.webp';athlete.className='athlete pose'+i}
for(let i=0;i<3;i++){const img=new Image();img.src=i===2?'noktalama-kupasi/pose2.png':'noktalama-kupasi/pose'+i+'.webp'}
function stats(){$('progress').textContent='🎯 Görev '+Math.min(15,round+1)+'/15';$('points').textContent='⭐ '+points+' puan';$('miss').textContent='Atış hatası: '+mistakes;$('meter').style.width=(points/150*100)+'%'}
function feedback(txt,type=''){$('hint').textContent=txt;$('hint').className='hint '+type}
function render(filled=false){const q=Q[round];if(!q)return;$('sentence').innerHTML=escape(q[0]).replace('{ }','<span class="gap">'+(filled?symbols[q[1]]:'?')+'</span>');stats();$('next').hidden=!filled;$('next').textContent=round===14?'Kupayı al 🏆':'Sonraki soru ›';$('hitBtn').disabled=filled||picked<0;ball.hidden=filled||doing;targets.forEach((t,i)=>{t.disabled=filled||doing;t.classList.toggle('aim',picked===i&&!filled)});}
function select(i){if(!active||doing||resolved||i<0||i>3)return;picked=i;targets.forEach((t,j)=>t.classList.toggle('aim',i===j));$('hitBtn').disabled=false;aimLine()}
function aimLine(){clear();if(picked<0||doing||resolved)return;const a=center(ball),b=center(targets[picked].querySelector('.disk'));ctx.setLineDash([4,8]);ctx.strokeStyle='#fff0a1';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+b.x)/2,b.y-H()*.15,b.x,b.y);ctx.stroke();ctx.setLineDash([])}
function drawBall(x,y,r){ctx.save();ctx.shadowColor='#151e3a60';ctx.shadowBlur=5;ctx.shadowOffsetY=3;const g=ctx.createRadialGradient(x-r*.3,y-r*.4,r*.15,x,y,r);g.addColorStop(0,'#fff6a0');g.addColorStop(.45,'#d7e944');g.addColorStop(1,'#879e16');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.strokeStyle='#fff8dc';ctx.lineWidth=Math.max(1,r*.12);ctx.beginPath();ctx.arc(x-r*.5,y,r*.72,-1.1,1.1);ctx.stroke();ctx.beginPath();ctx.arc(x+r*.5,y,r*.72,2.05,4.2);ctx.stroke();ctx.restore()}
function particles(x,y,good,ms){let n=good?14:7;const t=ms/450;for(let j=0;j<n;j++){const angle=j*2*Math.PI/n, rr=(8+W()*.055)*t;ctx.fillStyle=good?'#ffe47a':'#ffe4a9';ctx.globalAlpha=1-t;ctx.beginPath();ctx.arc(x+Math.cos(angle)*rr,y+Math.sin(angle)*rr,2+Math.sin(j)*.5,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}
function hit(i){if(!active||doing||resolved||i<0||i>3)return;select(i);if(firstAnswers[round]===undefined)firstAnswers[round]=i;unlock();const id=++token;doing=true;frame&&cancelAnimationFrame(frame);clear();const a=center(ball), b=center(targets[i].querySelector('.disk'));ball.hidden=true;targets.forEach(t=>t.disabled=true);$('hitBtn').disabled=true;setPose(1);feedback('🎾 Vuruş yapılıyor…');const speed=matchMedia('(prefers-reduced-motion:reduce)').matches?0.55:1;
setTimeout(()=>{if(id!==token)return;setPose(2);soundHit('hit');const t0=performance.now(),duration=780*speed;const r0=Math.max(8,W()*.022),r1=Math.max(3,W()*.009);
const fly=now=>{if(id!==token)return;clear();let t=Math.min(1,(now-t0)/duration),x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t-Math.sin(Math.PI*t)*H()*.22;drawBall(x,y,r0+(r1-r0)*t);if(t<1){frame=requestAnimationFrame(fly);return}const good=Q[round][1]===i;soundHit('target');targets[i].classList.remove('aim');targets[i].classList.add(good?'hit':'miss');const impactStart=performance.now();const impact=now2=>{if(id!==token)return;clear();const elapsed=now2-impactStart;if(elapsed<420*speed){particles(b.x,b.y,good,elapsed/speed);frame=requestAnimationFrame(impact)}else{clear();targets[i].classList.remove('hit','miss');setPose(0);doing=false;picked=-1;if(good){const gain=firstAnswers[round]===Q[round][1]?10:0;points+=gain;resolved=true;render(true);feedback((name?'Tebrikler, '+name+'!':'Tebrikler!')+(gain?' +10 puan. ':' Doğruyu buldun! ')+Q[round][2],'ok');say(name?'Tebrikler, '+name+'!':'Tebrikler!');$('next').focus({preventScroll:true})}else{mistakes++;render();feedback('Tekrar dene! Bu işaret burada uygun değil.','no');say('Tekrar dene!')}}};frame=requestAnimationFrame(impact)};frame=requestAnimationFrame(fly)},150*speed)}
function setNext(){if(!resolved)return;token++;if('speechSynthesis'in window)speechSynthesis.cancel();clear();if(round===14){active=false;$('finish').hidden=false;$('winner').textContent=name?'Tebrikler, '+name+'!':'Tebrikler!';$('endStats').textContent=points+' / 150 puan';$('endAttempts').textContent='Toplam atış hatası: '+mistakes;say('Tebrikler! Noktalama Kupası senin!');savedRound={game_id:GAME_ID,answers:firstAnswers.slice()};saveFinished();return}round++;resolved=false;render();feedback('🎾 Raketi yönlendir, topa vur!')}
function begin(){token++;frame&&cancelAnimationFrame(frame);clear();unlock();name=accountName;firstAnswers=[];savedRound=null;$('leagueResult').textContent='';$('retryLeague').hidden=true;round=points=mistakes=0;picked=-1;doing=resolved=false;active=true;setPose(0);$('start').hidden=true;$('finish').hidden=true;render();feedback('🎾 Topu hedefe sürükle veya hedefe dokun.')}
targets.forEach((t,i)=>t.addEventListener('click',()=>hit(i)));
$('hitBtn').addEventListener('click',()=>hit(picked));
$('next').addEventListener('click',setNext);
$('startBtn').addEventListener('click',begin);$('restart').addEventListener('click',begin);

function choosePoint(x,y){const c=court.getBoundingClientRect();let nearest=-1,distance=Infinity;targets.forEach((el,i)=>{const tr=el.querySelector('.disk').getBoundingClientRect();const cx=tr.left+tr.width/2,cy=tr.top+tr.height/2;const d=Math.hypot(x-cx,y-cy);if(d<distance){distance=d;nearest=i}});return nearest>=0&&y<c.top+c.height*.68?nearest:-1}
ball.addEventListener('pointerdown',e=>{if(!active||doing||resolved)return;unlock();drag={id:e.pointerId,x:e.clientX,y:e.clientY};ball.setPointerCapture(e.pointerId);e.preventDefault();setPose(1)});
ball.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const i=choosePoint(e.clientX,e.clientY);if(i!==-1)select(i)});
ball.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const i=choosePoint(e.clientX,e.clientY);drag=null;if(i>=0)hit(i);else {if(picked>=0)hit(picked);else {setPose(0);feedback('Topu filenin karşısındaki hedefe sürükle!')}}});
ball.addEventListener('pointercancel',()=>{drag=null;setPose(0);clear()});
document.addEventListener('keydown',e=>{if(!active||e.repeat||e.target.tagName==='INPUT')return;if(/^[1-4]$/.test(e.key)){e.preventDefault();hit(Number(e.key)-1)}});
$('sound').addEventListener('click',()=>{sound=!sound;$('sound').textContent=sound?'🔊 Ses açık':'🔇 Ses kapalı';$('sound').setAttribute('aria-pressed',String(sound));if(!sound&&'speechSynthesis'in window)speechSynthesis.cancel();else unlock()});
$('full').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else feedback('Bu cihazda tam ekran tarayıcı ayarlarına bağlıdır.')}catch(e){feedback('Tam ekran bu cihazda açılamadı.')}});
stats();
