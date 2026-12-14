'use strict';
const $=id=>document.getElementById(id), stage=$('stage');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const labels=['Mahalle','Park Yolu','Okul Yolu'];
let firstAnswers=Object.create(null),deck=[],index=0,score=0,phase='welcome',miss=0,tried=new Set,correction=[],name='',serial=0,mute=false,drag=null,held=null,audio=null,ctx=null;
const secs=(n)=>reduce.matches?30:n;
const GAME_ID='tr-metin-postanesi-seyirce-v1';
let saveInFlight=false,savedRound=null;
const gameModules=location.protocol==='file:'?Promise.resolve(null):import('../yildiz-ligi-oyun-kaydi.js?v=4').catch(()=>null);
const account=gameModules.then(async m=>{
 if(!m)return null;
 const {data:{user}}=await m.db.auth.getUser();
 if(!user)return null;
 const {data:p}=await m.db.from('profiles').select('display_name,role,active').eq('id',user.id).maybeSingle();
 return p?.active&&p.role==='student'?p:null;
}).catch(()=>null);
async function saveFinished(){
 const packet=savedRound;
 if(!packet||saveInFlight)return;
 const net=$('leagueResult'),retry=$('retryLeague');
 saveInFlight=true;retry.hidden=true;net.textContent='Yıldız Ligi puanı kontrol ediliyor…';
 try{
  const m=await gameModules;
  if(!m){if(location.protocol==='file:'){net.textContent='Çevrimdışı alıştırma. Yıldız Ligi puanı yazılmadı.';return}throw Error('Bağlantı kurulamadı.')}
  const {data:{session}}=await m.db.auth.getSession();
  if(!session||!(await account)){net.textContent='Alıştırma tamamlandı. Yıldız Ligi için aktif öğrenci hesabıyla giriş yapın.';return}
  let timer;
 const out=await Promise.race([m.saveLeagueScore(packet),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Bağlantı zaman aşımı')),14000)})]).finally(()=>clearTimeout(timer));
  if(savedRound!==packet)return;
  if(out.league_paused)net.textContent='22.30–07.00 arasında Yıldız Ligi puanı verilmez. Puan saatlerinde tekrar oynayabilirsin.';
  else if(out.legacy_period)net.textContent='Bu oyundan şu anda Yıldız Ligi puanı alınamıyor.';
  else if(out.already)net.textContent='Bu oyundan daha önce '+out.score+' puan kaydedildi. Tekrar oynadığında yeni puan eklenmez.';
  else if(out.practice)net.textContent='Alıştırma tamamlandı. Yıldız Ligi için öğrenci oturumu gerekir.';
  else net.textContent='Yıldız Ligi’ne '+out.added+' puan kaydedildi.';
 }catch{
  if(savedRound===packet){net.textContent='Puan henüz kaydedilemedi. Bağlantıyı kontrol edip yeniden deneyin.';retry.hidden=false}
 }finally{saveInFlight=false}
}
$('retryLeague').onclick=saveFinished;
const shuffled=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b};
function chooseDeck(){return [1,2,3].flatMap(level=>shuffled(BANK.filter(q=>q[1]===level)).slice(0,5));}
function cancelAudio(){if(audio){audio.pause();audio=null}if('speechSynthesis' in window)speechSynthesis.cancel()}
function tone(pattern){
 if(mute||!(window.AudioContext||window.webkitAudioContext))return;
 try{ctx??=new (window.AudioContext||window.webkitAudioContext)();ctx.resume().catch(()=>{});
 const notes={open:[523,660],right:[523,659,784],hint:[440,392],finish:[523,659,784,1046]}[pattern]||[];
 notes.forEach((f,i)=>{const t=ctx.currentTime+.095*i,osc=ctx.createOscillator(),g=ctx.createGain();osc.frequency.setValueAtTime(f,t);osc.type='sine';g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.095,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.21);osc.connect(g).connect(ctx.destination);osc.start(t);osc.stop(t+.22)})}catch{}
}
function say(text,key,allowName=false,delay=0){
 cancelAudio();if(mute)return;const now=serial;
 setTimeout(()=>{if(mute||now!==serial)return;const useVoice='speechSynthesis' in window&&speechSynthesis.getVoices().filter(v=>v.localService&&/^tr(-|_|$)/i.test(v.lang)).sort((a,b)=>Number(!a.localService)-Number(!b.localService))[0];
 if((allowName&&useVoice)||(!CLIPS[key]&&useVoice)){const s=new SpeechSynthesisUtterance(text);s.lang='tr-TR';s.voice=useVoice;s.rate=.92;speechSynthesis.speak(s);return}
 if(CLIPS[key]){audio=new Audio('data:audio/mpeg;base64,'+CLIPS[key]);audio.volume=.8;audio.play().catch(()=>{})}
 },delay)
}
function show(state){
 phase=state;stage.dataset.state=state;
 for(const id of ['welcome','packet','delivery','finish'])$(id).hidden=id!==state;
 $('travelText').hidden=!['travel','arrive'].includes(state);
 if(state!=='delivery')endDrag();
}
function updateHUD(done){
 $('counter').textContent=(phase==='welcome'?0:Math.min(15,done?index+1:index))+' / 15';
 $('points').querySelector('b').textContent=score;
 $('routeFill').style.width=(phase==='welcome'?0:(index+(done?1:0))/15*100)+'%';
 const stop=Math.min(2,Math.floor(index/5));
 $('stopName').textContent=phase==='finish'?'Rota tamamlandı':(stop+1)+'. Durak · '+labels[stop];
 $('waypoint').querySelector('span').textContent=labels[stop]+' durağı';
 [...document.querySelectorAll('.steps b')].forEach((x,i)=>x.classList.toggle('active',i<=stop&&phase!=='welcome'));
}
function walk(){
 serial++;cancelAudio();const seq=serial;
 const atNewStop=index%5===0;
 const postman=$('postman');
 const duration=secs(1720);
 show('travel');stage.classList.remove('walk');void stage.offsetWidth;stage.classList.add('walk');
 stage.dataset.district=String(Math.floor(index/5));
 stage.style.setProperty('--route-x',(-1.02*(index+1)).toFixed(2)+'%');
 stage.style.setProperty('--route-step',String(index+3));
 $('travelText').textContent=atNewStop?labels[Math.floor(index/5)]+' durağına gidiliyor…':'Postacı sıradaki adrese yürüyor…';
 updateHUD(false);
 const frames=['1','0','2','0'];
 let ticker=null;
 if(!reduce.matches){
  let step=0;postman.dataset.pose=frames[step];
  ticker=setInterval(()=>{if(seq!==serial){clearInterval(ticker);return}postman.dataset.pose=frames[++step%4];},150);
 }
 setTimeout(()=>{clearInterval(ticker);delete postman.dataset.pose;if(seq!==serial)return;stage.classList.remove('walk');show('packet');$('open').focus({preventScroll:true});},duration);
}
function start(){
 name='';firstAnswers=Object.create(null);savedRound=null;deck=chooseDeck();index=0;score=0;correction=[];walk();
 account.then(p=>{if(p&&phase!=='welcome')name=String(p.display_name??'').trim().split(/\s+/)[0].slice(0,24)});
}
function setFeedback(text,kind){const el=$('feedback');el.textContent=text;el.className='feedback '+kind}
function open(){
 if(phase!=='packet')return;serial++;cancelAudio();tone('open');miss=0;tried=new Set;held=null;
 const q=deck[index];$('sample').textContent=q[2];$('label').textContent='ZARF '+String(index+1).padStart(2,'0');
 $('counter').textContent=(index+1)+' / 15';
 $('next').hidden=true;$('parcel').classList.remove('placed');
 setFeedback('Zarfı sürükle veya bir kutuya dokun.','neutral');
 const options=shuffled([q[3],...q[4]]);
 $('boxes').replaceChildren();
 options.forEach((choice,i)=>{const b=document.createElement('button');b.type='button';b.className='mailbox';b.dataset.choice=choice;b.setAttribute('aria-label',(i+1)+'. '+choice);b.innerHTML='<span class="slot" aria-hidden="true"></span><span class="box-label"></span>';b.querySelector('.box-label').textContent=choice;b.addEventListener('click',()=>answer(b));$('boxes').append(b)});
 show('delivery');$('letter').focus({preventScroll:true});
}
function answer(b){
 if(phase!=='delivery'||$('stage').dataset.state!==phase||!b||b.disabled||held!==null)return;
 const q=deck[index],choice=b.dataset.choice;
 if(!Object.hasOwn(firstAnswers,q[0]))firstAnswers[q[0]]=choice;
 if(choice===q[3]){
  held=choice;if(miss===0)score+=10;else correction.push({q,label:q[3]});
  updateHUD(true);$('parcel').classList.add('placed');b.classList.remove('reveal');b.classList.add('correct');
  document.querySelectorAll('.mailbox').forEach(x=>x.disabled=true);
  setFeedback((miss===0?'✓ +10 · ':'✓ Teslim edildi · ')+q[6],'good');tone('right');
  say((miss?'Doğru kutuyu buldun.':'Tebrikler'+(name?', '+name:'')+'!')+' '+q[6],q[0]+'-ok',!!name,240);
  $('next').hidden=false;$('next').innerHTML=index===14?'Okula Ulaş <span>›</span>':'Sonraki Zarf <span>›</span>';
  // On phones this also brings the control into view without moving the text before the result.
  $('next').focus({preventScroll:true});return;
 }
 if(tried.has(choice))return;
 tried.add(choice);miss++;b.disabled=true;b.classList.add('incorrect');tone('hint');
 if(miss===1){setFeedback('Bir daha düşün: '+q[5],'hint');say('Bir daha düşün. '+q[5],q[0]+'-hint',false,150)}
 else{setFeedback('Bu metin '+q[3].toLocaleLowerCase('tr-TR')+' türünde. İşaretli kutuya teslim et.','hint');say('Birlikte teslim edelim. '+q[6],q[0]+'-ok',false,150);
  const good=[...$('boxes').children].find(x=>x.dataset.choice===q[3]);good.classList.add('reveal');good.focus({preventScroll:true});}
}
function arrive(){
 serial++;cancelAudio();const seq=serial;show('arrive');$('travelText').textContent='Son zarf teslim edildi. Okul kapısından içeri giriyoruz…';
 setTimeout(()=>{if(seq!==serial)return;show('finish');updateHUD(true);$('finalScore').textContent=score;
 $('finalDetail').textContent=(score/10)+' ilk denemede doğru · 15 zarf teslim edildi';
 $('again').disabled=true;
 savedRound={game_id:GAME_ID,rounds:deck.map(q=>({id:q[0],answer:firstAnswers[q[0]]}))};
 saveFinished().finally(()=>{$('again').disabled=false});
 $('review').hidden=!correction.length;$('review').open=false;$('reviewList').replaceChildren(...correction.map(o=>{const li=document.createElement('li');li.textContent=o.label+' · '+o.q[6];return li}));
 if(!reduce.matches){let frag=document.createDocumentFragment();for(let i=0;i<28;i++){const e=document.createElement('i');e.className='confetti';e.style.cssText='--x:'+(19+Math.random()*68)+'%;--d:'+(Math.random()*160-80)+'px;--delay:'+(Math.random()*.9)+'s;--color:'+['#e45d50','#ffd666','#53bc8b','#5ac9ef'][i%4];frag.append(e);setTimeout(()=>e.remove(),3100)}stage.append(frag)}
 tone('finish');say('Tebrikler'+(name?', '+name:'')+'! Süleymaniye Okulları Seyirce Şubesi’ne ulaştın.','finish',!!name,350);$('again').focus({preventScroll:true});
 },secs(2060));
}
function next(){
 if(phase!=='delivery'||held===null||$('next').hidden)return;
 if(index===14){arrive();return}index++;walk()
}
function endDrag(){
 const p=$('parcel');drag=null;p.classList.remove('dragging');p.style.transform='';
 document.querySelectorAll('.mailbox.target').forEach(z=>z.classList.remove('target'));
}
const hit=(x,y)=>[...$('boxes').children].find(b=>{const r=b.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom&&!b.disabled;});
$('parcel').addEventListener('pointerdown',e=>{if(phase!=='delivery'||held!==null||!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.classList.add('dragging')});
$('parcel').addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;e.currentTarget.style.transform='translate('+(e.clientX-drag.x)+'px,'+(e.clientY-drag.y)+'px) rotate(-9deg)';const b=hit(e.clientX,e.clientY);document.querySelectorAll('.mailbox').forEach(x=>x.classList.toggle('target',x===b));});
$('parcel').addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const b=hit(e.clientX,e.clientY);endDrag();if(b)answer(b)});
$('parcel').addEventListener('pointercancel',endDrag);$('parcel').addEventListener('lostpointercapture',endDrag);
$('parcel').addEventListener('click',()=>{if(phase==='delivery'&&held===null)$('boxes').querySelector(':not(:disabled)').focus({preventScroll:true})});
$('start').onclick=start;$('open').onclick=open;$('next').onclick=next;$('again').onclick=()=>{serial++;cancelAudio();index=0;score=0;stage.dataset.district='0';stage.style.setProperty('--route-x','0%');stage.style.setProperty('--route-step','0');show('welcome');updateHUD(false);$('start').focus({preventScroll:true})};
$('read').onclick=()=>{if(phase==='delivery'){const q=deck[index];say(q[2],q[0]+'-read')}};
$('mute').onclick=()=>{mute=!mute;$('mute').setAttribute('aria-pressed',String(mute));$('mute').innerHTML=mute?'🔇 <span>Ses kapalı</span>':'🔊 <span>Ses açık</span>';if(mute)cancelAudio();else tone('open')};
$('how').onclick=()=>$('help').showModal();
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('fullscreen').title='Bu tarayıcı tam ekranı desteklemiyor'}};
document.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||$('help').open||/INPUT|TEXTAREA/.test(e.target.tagName))return;
 if(phase==='delivery'&&held===null&&['1','2','3'].includes(e.key)){e.preventDefault();answer($('boxes').children[Number(e.key)-1]);}
});
if(!document.documentElement.requestFullscreen)$('fullscreen').hidden=true;
if('speechSynthesis' in window){speechSynthesis.getVoices();}
show('welcome');updateHUD(false);
