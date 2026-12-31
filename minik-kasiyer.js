const $=id=>document.getElementById(id);
const GAME_ID='mat-minik-kasiyer-v1';
const ASSET='assets/minik-kasiyer/';
const MAX=150, LIMIT=50000;
const DENOMS=[
 ...[5,10,20,50,100,200].map(n=>({id:'n'+n,v:n*100,l:n+' TL',chip:n===5?'5 TL kâğıt':n+' TL',type:'note',file:'notes/'+n+'.webp'})),
 {id:'c01',v:1,l:'1 kuruş',chip:'1 kuruş',type:'coin',file:'coins/01.webp',x:129,y:0,d:45,w:340},
 {id:'c05',v:5,l:'5 kuruş',chip:'5 kuruş',type:'coin',file:'coins/05.webp',x:110,y:2,d:44,w:309},
 {id:'c10',v:10,l:'10 kuruş',chip:'10 kuruş',type:'coin',file:'coins/10.webp',x:114,y:4,d:48,w:320},
 {id:'c25',v:25,l:'25 kuruş',chip:'25 kuruş',type:'coin',file:'coins/25.webp',x:105,y:3,d:46,w:293},
 {id:'c50',v:50,l:'50 kuruş',chip:'50 kuruş',type:'coin',file:'coins/50.webp',x:96,y:5,d:58,w:306},
 {id:'c100',v:100,l:'1 TL',chip:'1 TL',type:'coin',file:'coins/100.webp',x:83,y:0,d:55,w:272},
 {id:'c500',v:500,l:'5 TL',chip:'5 TL madenî',type:'coin',file:'coins/500.webp',x:85,y:1,d:55,w:272}
];
const BY_ID=Object.fromEntries(DENOMS.map(d=>[d.id,d]));
const ITEMS=['Defter','Kalemlik','Hikâye kitabı','Renkli kalemler','Sulu boya','Silgi','Cetvel','Beslenme kutusu'];
// All prices in kuruş, including 1, 5 and 10 kuruş in the hardest task.
const ROUNDS=[
 {role:'buyer',items:[[0,3800]],level:1,showTotal:true},
 {role:'buyer',items:[[2,5000]],level:1,showTotal:true},
 {role:'buyer',items:[[7,10000]],level:1,showTotal:true},
 {role:'buyer',items:[[2,12500],[4,7500]],level:2,showTotal:false},
 {role:'buyer',items:[[1,3200],[0,3100]],level:2,showTotal:false},
 {role:'buyer',items:[[3,3250],[6,2000]],level:2,showTotal:false},
 {role:'buyer',items:[[4,6500],[0,3850],[5,2025]],level:3,showTotal:false},
 {role:'buyer',items:[[7,15000],[2,5916]],level:3,showTotal:false},
 {role:'cashier',customer:1,items:[[0,3800],[1,3000]],payment:[10000],level:1,showTotal:true},
 {role:'cashier',customer:0,items:[[2,4200]],payment:[5000],level:1,showTotal:true},
 {role:'cashier',customer:2,items:[[7,7350]],payment:[10000],level:2,showTotal:true},
 {role:'cashier',customer:3,items:[[2,5500],[0,3600]],payment:[10000,2000],level:2,showTotal:false},
 {role:'cashier',customer:0,items:[[5,875],[6,1550],[3,2250]],payment:[5000],level:2,showTotal:false},
 {role:'cashier',customer:1,items:[[2,6000],[1,4000]],payment:[10000],level:3,showTotal:false},
 {role:'cashier',customer:2,items:[[2,5650],[1,3975],[4,4400]],payment:[20000],level:3,showTotal:false}
].map(r=>({...r,total:r.items.reduce((a,[_id,v])=>a+v,0),paid:(r.payment||[]).reduce((a,v)=>a+v,0)})).map(r=>({...r,target:r.role==='buyer'?r.total:r.paid-r.total}));
const demo=location.protocol==='file:'||new URLSearchParams(location.search).get('preview')==='1'||typeof globalThis.__LOCAL_CASH_PREVIEW__!=='undefined';
const league=demo?Promise.resolve(null):import('./hb-oyun-kaydi.js?v=20261222').then(m=>m.gameLeague(GAME_ID)).catch(()=>null);
let idx=0,score=0,phase='start',selected=[],firstAnswers=[],sound=true,name='',saving=false,packet=null,audio=null,tones=[];
const moneyFmt=v=>v%100===0?(v/100)+' TL':(v/100).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' TL';
const sum=()=>selected.reduce((a,id)=>a+BY_ID[id].v,0);
const praise=(word,fallback='Kasiyer')=>word+', '+(name||fallback)+'!';
function say(t){if(!sound||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='tr-TR';u.rate=.96;const voices=speechSynthesis.getVoices();const v=voices.find(v=>v.localService&&v.lang.toLowerCase().startsWith('tr'))||voices.find(v=>v.lang.toLowerCase().startsWith('tr'));if(v)u.voice=v;speechSynthesis.speak(u)}catch{}}
function unlock(){if(!sound)return;try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}}
function stop(){try{speechSynthesis.cancel()}catch{};for(const osc of tones){try{osc.stop()}catch{}}tones=[]}
function tone(ok){if(!sound)return;unlock();if(!audio||audio.state!=='running')return;for(const [i,f] of (ok?[670,880]:[230,180]).entries()){const o=audio.createOscillator(),g=audio.createGain();tones.push(o);const t=audio.currentTime+i*.12;o.frequency.value=f;o.type=ok?'sine':'triangle';g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.065,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.10);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.11);o.onended=()=>{tones=tones.filter(v=>v!==o);o.disconnect();g.disconnect()}}}
function feedback(s,mode=''){$('feedback').textContent=s;$('feedback').className='feedback'+(mode?' '+mode:'')}
function sprite(el,index){el.style.backgroundPosition=(index%4)*100/3+'% '+Math.floor(index/4)*50+'%'}
function note(d){let img=document.createElement('img');img.className='banknote-real';img.alt=d.l+' banknot, örnektir geçmez';img.src=ASSET+d.file;img.draggable=false;return img}
function coin(d){const el=document.createElement('div');el.className='coin-view';el.setAttribute('role','img');el.setAttribute('aria-label',d.l);const img=document.createElement('img');img.src=ASSET+d.file;img.alt='';img.draggable=false;img.style.width=(d.w/d.d*100)+'%';img.style.left=(-d.x/d.d*100)+'%';img.style.top=(-d.y/d.d*100)+'%';el.append(img);return el}
function paymentNote(v){return note(DENOMS.find(d=>d.type==='note'&&d.v===v))}
function renderDrawer(){for(const type of ['note','coin']){$(type==='note'?'notes':'coins').replaceChildren(...DENOMS.filter(d=>d.type===type).map(d=>{const b=document.createElement('button');b.className='cash-btn';b.dataset.denom=d.id;b.dataset.value=d.v;b.setAttribute('aria-label',d.chip+' ekle');const amount=document.createElement('span');amount.className='amount';amount.textContent=d.l;b.append(type==='coin'?coin(d):note(d),amount);b.addEventListener('click',()=>add(d.id));return b}))}}
function scoreUI(){const buyer=idx<8,first=buyer?0:8,end=buyer?8:15;const n=phase==='done'?7:phase==='transition'?8:idx-first+1;
 $('score').textContent=score;$('roundCount').textContent=n+' / '+(end-first);$('dots').replaceChildren(...ROUNDS.slice(first,end).map((_,i)=>{let b=document.createElement('span');b.className=i+first<idx||phase==='done'||phase==='transition'?'done':i+first===idx?'current':'';return b}))}
function trayUI(){const value=sum(),buyer=ROUNDS[idx].role==='buyer';$('selected').textContent=moneyFmt(value);if(buyer)$('change').textContent=moneyFmt(value);const p=$('chosen');p.replaceChildren();if(!selected.length){const s=document.createElement('span');s.textContent='Henüz para seçmedin.';p.append(s)}else{const counts=new Map();selected.forEach(id=>counts.set(id,(counts.get(id)||0)+1));for(const [id,c] of [...counts].sort((a,b)=>BY_ID[b[0]].v-BY_ID[a[0]].v)){const chip=document.createElement('span');chip.className='chip';chip.textContent=c+' × '+BY_ID[id].chip;p.append(chip)}}$('undo').disabled=phase!=='play'||!selected.length;$('clear').disabled=phase!=='play'||!selected.length;$('submit').disabled=phase!=='play';for(const b of $('money').querySelectorAll('.cash-btn'))b.disabled=phase!=='play'||value+Number(b.dataset.value)>LIMIT}
function add(id){const d=BY_ID[id];if(!d||phase!=='play'||sum()+d.v>LIMIT)return;unlock();selected.push(id);trayUI()}
function round(){const r=ROUNDS[idx],buyer=r.role==='buyer';phase='play';selected=[];$('app').classList.toggle('customer-mode',buyer);$('mission').textContent=buyer?'Ürünün ücretini tam öde!':'Doğru para üstünü hazırla!';$('difficulty').textContent=(buyer?'1. BÖLÜM • MÜŞTERİ':'2. BÖLÜM • KASİYER');$('missionHelp').textContent=buyer?(r.showTotal?'Ürünün fiyatına eşit ödeme yap.':'Ürünleri topla, sonra cüzdanından tam tutarı seç.'):(r.showTotal?'Fiyatları ve müşterinin ödemesini karşılaştır.':'Önce ürünlerin toplamını hesapla.');
 $('totalLabel').textContent=buyer?'Ürün tutarı':'Toplam';$('paidLabel').textContent=buyer?'Ödenecek':'Ödenen';$('changeLabel').textContent=buyer?'Seçilen':'Para üstü';
 $('total').textContent=r.showTotal?moneyFmt(r.total):'? TL';$('paid').textContent=buyer?(r.showTotal?moneyFmt(r.total):'? TL'):moneyFmt(r.paid);$('change').textContent=buyer?'0 TL':'? TL';$('terminalNote').textContent=buyer?'Yalnız tam ödeme kabul edilir.':r.showTotal?'Ödenenden toplamı çıkar.':'Önce ürünleri topla, sonra ödemeden çıkar.';
 $('products').replaceChildren(...r.items.map(([id,value])=>{const c=document.createElement('article');c.className='product';const ph=document.createElement('div');ph.className='photo';sprite(ph,id);ph.setAttribute('role','img');ph.setAttribute('aria-label',ITEMS[id]);const tag=document.createElement('div');tag.className='price';const t=document.createElement('span');t.textContent=ITEMS[id];const b=document.createElement('strong');b.textContent=moneyFmt(value);tag.append(t,b);c.append(ph,tag);return c}));
 const person=$('portrait'),customerNames=['Elif','Emir','Duru','Aras'];document.querySelector('.customer').classList.remove('accepted');
 if(buyer){person.style.backgroundPosition='center';person.setAttribute('aria-label','Kasiyer');$('customerName').textContent='Kasiyer';$('payment').replaceChildren();$('speech').textContent='Ödemeni alabilir miyim?'}else{sprite(person,8+r.customer);person.setAttribute('aria-label',customerNames[r.customer]+' isimli müşteri');$('customerName').textContent=customerNames[r.customer];$('payment').replaceChildren(...r.payment.map(paymentNote));$('speech').textContent='Para üstünü alabilir miyim?'}
 $('drawerTitle').textContent=buyer?'CÜZDANIM • GERÇEK PARALAR':'PARA ÇEKMECESİ • GERÇEK PARALAR';$('trayTitle').textContent=buyer?'ÖDEME TEPSİSİ':'PARA ÜSTÜ TEPSİSİ';
 $('next').hidden=true;$('submit').hidden=false;$('clear').hidden=false;$('submit').textContent=buyer?'Ödemeyi yap':'Para üstünü ver';
 feedback(buyer?'Cüzdanındaki paraları seç. Ürünlerin tam ücretini öde.':'Kasadaki paraları seç. Eksik veya fazla para üstü verme.');scoreUI();trayUI();}
function check(){if(phase!=='play')return;unlock();const r=ROUNDS[idx],v=sum(),buyer=r.role==='buyer';if(firstAnswers[idx]===undefined)firstAnswers[idx]=v;if(v!==r.target){tone(false);const prefix=name?name+', ':'';const tip=buyer?(v<r.target?'ödemen biraz eksik kaldı.':'ödemen biraz fazla oldu.'):(v<r.target?'verdiğin para üstü biraz eksik kaldı.':'verdiğin para üstü biraz fazla oldu.');const prompt=(prefix?prefix+tip:tip.charAt(0).toLocaleUpperCase('tr-TR')+tip.slice(1))+' Tekrar dene!';feedback(prompt,'bad');$('speech').textContent=prompt;say(prompt);return}
 phase='correct';const earned=firstAnswers[idx]===r.target?10:0;score+=earned;$('total').textContent=moneyFmt(r.total);if(buyer)$('paid').textContent=moneyFmt(r.total);$('change').textContent=moneyFmt(r.target);document.querySelector('.customer').classList.add('accepted');tone(true);
 if(buyer){$('speech').textContent='✓ Ödeme kabul edildi!';say(praise('Tebrikler','Müşteri')+' Ödemen tam. Teşekkür ederim.');feedback(praise('Tebrikler','Müşteri')+' Ödeme kabul edildi: '+moneyFmt(r.total)+(earned?' · +10 puan':' · Ödemen tam!'),'good')}
 else{$('speech').textContent='✓ Para üstü doğru!';say(praise('Aferin')+' Para üstü doğru.');feedback(praise('Aferin')+' '+moneyFmt(r.paid)+' − '+moneyFmt(r.total)+' = '+moneyFmt(r.target)+(earned?' · +10 puan':' · Doğru para üstü!'),'good')}
 $('submit').hidden=true;$('clear').hidden=true;$('next').hidden=false;$('next').textContent=idx===7?'Müşteri bölümü tamamlandı →':idx===14?'Oyunu tamamla →':buyer?'Sıradaki alışveriş →':'Sıradaki müşteri →';scoreUI();trayUI();$('next').focus({preventScroll:true})
}
function transition(){phase='transition';$('play').hidden=true;$('transition').hidden=false;$('sectionScore').textContent=praise('Tebrikler','Müşteri')+' İlk bölüm puanın: '+score+' / 80.';scoreUI();say(praise('Tebrikler','Müşteri')+' Şimdi kasiyer oluyorsun.');$('second').focus({preventScroll:true})}
async function save(){if(!packet||saving||demo)return;saving=true;$('restart').disabled=true;$('retry').hidden=true;$('leagueResult').textContent='Yıldız Ligi puanın kontrol ediliyor…';const current=packet;try{const g=await league;const out=g?await g.save(current):{text:'Bağlantı kurulamadı. Yeniden deneyebilirsin.',retry:true};if(packet===current){$('leagueResult').textContent=out.text;$('retry').hidden=!out.retry}}catch{if(packet===current){$('leagueResult').textContent='Puan henüz kaydedilemedi. Yeniden dene.';$('retry').hidden=false}}finally{saving=false;$('restart').disabled=false}}
function finish(){if(firstAnswers.length!==15||firstAnswers.some(v=>!Number.isInteger(v)))return;phase='done';packet=firstAnswers.slice();$('play').hidden=true;$('finish').hidden=false;$('congrats').textContent=praise('Tebrikler');$('resultScore').textContent=score+' / '+MAX;$('resultDetail').textContent=(score/10)+' görevi ilk denemede doğru tamamladın.';scoreUI();say(praise('Tebrikler')+' On beş görevin hepsini tamamladın.');if(demo){$('leagueResult').textContent='Ön izleme · Yıldız Ligi kaydı yapılmadı.'}else save()}
function start(){stop();unlock();if(demo){name=$('demoName').value.trim().split(/\s+/)[0].slice(0,25)}idx=0;score=0;firstAnswers=[];packet=null;selected=[];$('start').hidden=true;$('transition').hidden=true;$('finish').hidden=true;$('play').hidden=false;round()}
$('begin').onclick=start;$('restart').onclick=()=>{if(!saving){stop();$('finish').hidden=true;$('start').hidden=false;idx=0;score=0;phase='start';packet=null;scoreUI()}};$('submit').onclick=check;$('next').onclick=()=>{if(phase!=='correct')return;stop();if(idx===7)transition();else if(idx===14)finish();else{idx++;round()}};$('second').onclick=()=>{if(phase!=='transition')return;stop();idx=8;$('transition').hidden=true;$('play').hidden=false;round()};$('undo').onclick=()=>{if(phase==='play'&&selected.length){selected.pop();trayUI()}};$('clear').onclick=()=>{if(phase==='play'){selected=[];trayUI()}};$('retry').onclick=save;
$('sound').onclick=()=>{sound=!sound;$('sound').textContent=sound?'🔊':'🔇';$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Sesi kapat':'Sesi aç');if(sound)unlock();else stop()};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()}catch{feedback('Tam ekran desteklenmiyor. Telefonu yatay çevirebilirsin.')}};
window.addEventListener('pagehide',stop);if(demo){$('previewNote').hidden=false;$('demoLabel').hidden=false;for(const a of document.querySelectorAll('.back'))a.hidden=true}else league.then(g=>g?.account).then(p=>{name=p?.name||'';if(phase==='done')$('congrats').textContent=praise('Tebrikler')}).catch(()=>{});
renderDrawer();scoreUI();
