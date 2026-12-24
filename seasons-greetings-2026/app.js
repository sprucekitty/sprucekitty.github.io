(function(){
'use strict';
const C=window.POSTCARD_CONFIG, cards=[...C.cards,C.finale], rawSound=window.PostcardSound, $=id=>document.getElementById(id);
const safeAudio=(method,...args)=>{try{return Promise.resolve(rawSound?.[method]?.(...args)).catch(e=>console.warn('Audio:',e))}catch(e){console.warn('Audio:',e);return Promise.resolve()}};
const S={begin:()=>safeAudio('begin'),setEnabled:on=>safeAudio('setEnabled',on),setHidden:on=>safeAudio('setHidden',on),wind:on=>safeAudio('wind',on),effect:name=>safeAudio('effect',name)};
const copy={
 fi:{finale:'Lopputervehdys',open:'Avaa sinetti',card:'Kortti',album:'Kuvagalleria',info:'Tietoa',nav:'Navigointi',lang:'Kieli',mute:'Mykistä äänet',unmute:'Laita äänet päälle',prev:'Edellinen kortti',next:'Seuraava kortti',play:'Jatka diaesitystä',pause:'Tauota',replay:'Palaa kirjekuoreen',flip:'Käännä kortti',missing:'Lisää kuva',cards:'Kortit',home:'Palaa kirjekuoreen'},
 en:{finale:'Christmas greeting',open:'Open the seal',card:'Card',album:'Gallery',info:'About',nav:'Navigation',lang:'Language',mute:'Mute sound',unmute:'Turn sound on',prev:'Previous card',next:'Next card',play:'Resume slideshow',pause:'Pause',replay:'Back to envelope',flip:'Turn the card over',missing:'Add image',cards:'Cards',home:'Back to envelope'}
};
const storage={get(k){try{return localStorage.getItem('turku-postcards-v010:'+k)}catch{return null}},set(k,v){try{localStorage.setItem('turku-postcards-v010:'+k,v)}catch{}}};
let language=storage.get('lang')||((navigator.language||'fi').startsWith('fi')?'fi':'en');if(!copy[language])language='fi';
const OPEN_LIFT_MS=920, FLIGHT_MS=580;
let flightAnimation=null, returnStack=null;
let sound=storage.get('sound')!=='off', view='envelope', activeNav='card', mailedDate=null, started=false, envelopeMotion=null, envelopeTimer=null, envelopeGeneration=0, galleryOrigin=null, windState=false;
const t=k=>copy[language][k], L=(obj,key)=>language==='en'?obj[key+'En']??obj[key]:obj[key];
const aria=(el,label)=>{el.setAttribute('aria-label',label);el.title=label};
const icon=(name)=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const localDate=(d)=>d.getDate()+'.'+(d.getMonth()+1)+'.'+d.getFullYear();
function ensureDate(){if(!mailedDate)mailedDate=localDate(new Date());return mailedDate}
const views={envelope:$('envelopeView'),viewer:$('viewerView'),album:$('albumView'),info:$('infoView')};
const imageCache=new Map();
function loadImage(src){if(!imageCache.has(src)){imageCache.set(src,new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=src}))}return imageCache.get(src)}
function imageInto(el,src,alt,shortLabel=''){const current=el.querySelector('img');if(current&&el.dataset.src===src){current.alt=alt;return}el.dataset.src=src;const fallback=document.createElement('div');fallback.className='placeholder';fallback.innerHTML=icon('paw');const title=document.createElement('span');title.textContent=shortLabel||t('missing');fallback.append(title);const fname=document.createElement('small');fname.textContent=src.split('/').pop();fallback.append(fname);el.replaceChildren(fallback);loadImage(src).then(img=>{if(img&&el.isConnected&&el.contains(fallback)){const node=img.cloneNode(false);node.alt=alt;node.draggable=false;el.replaceChildren(node)}})}
function setNav(nav){
 activeNav=nav;
 document.querySelectorAll('[data-nav]').forEach(b=>b.dataset.nav===nav?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 $('viewerTitle').textContent=t(nav);
}
function showView(name,nav=name==='album'?'album':name==='info'?'info':'card'){
 if(name!=='envelope'&&envelopeMotion)cancelEnvelopeMotion();
 const leaving=view==='viewer'&&name!=='viewer';view=name;
 if(leaving)engine.pause();
 Object.entries(views).forEach(([key,el])=>el.hidden=key!==name);
 setNav(nav);if(name!=='viewer')syncWind();if(name==='album')renderAlbum();
}
function syncSound(setState=false){if(setState)S.setEnabled(sound);$('soundBtn').innerHTML=icon(sound?'sound':'mute');aria($('soundBtn'),t(sound?'mute':'unmute'));$('soundBtn').setAttribute('aria-pressed',String(sound))}
function unlock(effect){S.begin().then(()=>{if(effect&&view!=='info')S.effect(effect)}).catch(()=>{})}
function windFor(s){return s.phase==='front'&&cards[s.index]?.snow===true}
function syncWind(){const on=view==='viewer'&&windFor(engine.snapshot());if(on!==windState){windState=on;S.wind(on)}}
const label=i=>L(cards[i],'title')||t('finale');
function snowLayer(photo){const layer=document.createElement('div');layer.className='snow';layer.setAttribute('aria-hidden','true');for(let i=0;i<42;i++){let f=document.createElement('i');f.className='flake';f.style.cssText='--left:'+Math.random()*100+'%;--sz:'+(1+Math.random()*3)+'px;--op:'+(0.35+Math.random()*.55)+';--dur:'+(5+Math.random()*8)+'s;--delay:'+(-Math.random()*13)+'s;--drift:'+(Math.random()*40-20)+'px';layer.append(f)}photo.append(layer)}
function postal(date){const el=document.createElement('div');el.className='postal';const stamp=document.createElement('div');stamp.className='stamp';stamp.innerHTML=icon('paw');stamp.setAttribute('aria-hidden','true');const seal=document.createElementNS('http://www.w3.org/2000/svg','svg');seal.setAttribute('viewBox','0 0 120 120');seal.classList.add('postmark');seal.setAttribute('role','img');seal.setAttribute('aria-label','Turku · Åbo '+date);seal.innerHTML='<g stroke="currentColor" fill="none" stroke-width="1.5"><circle cx="60" cy="60" r="52"/><circle cx="60" cy="60" r="42"/><path d="M37 78q6 -5 12 0t12 0t12 0t12 0"/></g><text x="60" y="35" font-size="12" letter-spacing="2">TURKU</text><text x="60" y="62" font-size="15" class="stamp-date"></text><text x="60" y="98" font-size="11" letter-spacing="2">ÅBO</text>';seal.querySelector('.stamp-date').textContent=date;el.append(stamp,seal);return el}
function makeBack(i){
 const c=cards[i];
 const back=document.createElement('div');back.className='face back';const post=postal(ensureDate());
 if(i<C.cards.length){const num=document.createElement('span');num.className='card-number';num.textContent='no.'+(i+1);post.append(num)}
 back.append(post);const msg=document.createElement('div');msg.className='message';
 if(i<C.cards.length){const title=document.createElement('h2');title.className='card-title';title.textContent=label(i);msg.append(title)}
 else msg.classList.add('greeting-message');
 const story=document.createElement('p');story.className='card-story';story.textContent=L(c,'story');msg.append(story);back.append(msg);return back;
}
function makeTop(i,depth=0){
 const c=cards[i], card=document.createElement('div');card.className='card';card.dataset.depth=String(depth);card.dataset.index=i;
 const inner=document.createElement('div');inner.className='card-inner';
 const front=document.createElement('div');front.className='face front';const photo=document.createElement('div');photo.className='photo';
 const media=document.createElement('div');media.className='photo-media';imageInto(media,c.src,L(c,'alt'),label(i));photo.append(media);front.append(photo);inner.append(front);card.append(inner);
 if(depth!==0){card.setAttribute('aria-hidden','true');card.setAttribute('inert','');return card}
 inner.tabIndex=0;inner.setAttribute('role','button');aria(inner,t('flip')+' – '+label(i));
 inner.append(makeBack(i));
 inner.addEventListener('click',()=>{if(!ignoreClick)engine.manualFlip()});inner.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();engine.manualFlip()}});return card
}
// Use the card's real layout for both body text and the five-line greeting.
let fitKey='';
function fitCardText(deck,index,property,baseProperty,samples){
 const probe=makeBack(index);probe.classList.add('fit-probe');probe.setAttribute('aria-hidden','true');probe.setAttribute('inert','');
 probe.style.setProperty(property,'var('+baseProperty+')');deck.append(probe);
 const msg=probe.querySelector('.message'),title=probe.querySelector('.card-title'),story=probe.querySelector('.card-story');
 const max=parseFloat(getComputedStyle(story).fontSize);
 if(!Number.isFinite(max)||max<=0){probe.remove();return}
 function fits(size){
  probe.style.setProperty(property,size+'px');
  for(const sample of samples){
   if(title)title.textContent=sample.title;story.textContent=sample.story;
   if(msg.scrollHeight>msg.clientHeight||msg.scrollWidth>msg.clientWidth||story.scrollWidth>story.clientWidth)return false;
  }
  return true;
 }
 let size=max;
 while(size>6&&!fits(size))size=Math.max(6,size-.5);
 probe.remove();deck.style.setProperty(property,size+'px');
}
const textSamples=list=>list.flatMap(c=>['','En'].map(suffix=>({title:c['title'+suffix],story:c['story'+suffix]})));
function fitReadingText(force=false){
 if(view!=='viewer')return;
 const deck=$('deck'),width=deck.clientWidth,height=deck.clientHeight;
 if(!width||!height)return;
 const key=width+':'+height;if(!force&&fitKey===key)return;
 fitCardText(deck,0,'--card-reading-size','--reading-size',textSamples(C.cards));
 fitCardText(deck,cards.length-1,'--greeting-size','--card-title-size',textSamples([C.finale]));
 fitKey=key;
}
function renderDeck(s){
 const deck=$('deck');deck.replaceChildren();
 const visible=Math.min(4,cards.length-s.index);
 for(let d=visible-1;d>0;d--){
  if(d===1){deck.append(makeTop(s.index+1,1));continue}
  const el=document.createElement('div');el.className='card';el.dataset.depth=d;el.setAttribute('aria-hidden','true');deck.append(el)
 }
 deck.append(makeTop(s.index));if(s.phase==='turn')prepareTurn(s);fitReadingText();renderFace(s)
}
function renderFace(s){
 const card=$('deck').querySelector('[data-depth="0"]');if(!card)return;
 const back=s.phase==='flip'||s.phase==='back'||(s.phase==='turn'&&s.fromPhase==='back');
 card.classList.toggle('is-back',back);card.classList.toggle('leaving',s.phase==='turn');card.classList.toggle('leave-right',s.phase==='turn'&&s.direction<0);
 card.querySelector('.front').setAttribute('aria-hidden',String(back));card.querySelector('.back').setAttribute('aria-hidden',String(!back));
 const photo=card.querySelector('.photo'),old=photo.querySelector('.snow');
 const snowy=windFor(s)&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(snowy&&!old)snowLayer(photo);else if(!snowy&&old)old.remove();
 syncWind()
}
function prepareTurn(s){
 const deck=$('deck'),under=deck.querySelector('[data-depth="1"]');
 if(!under)deck.append(makeTop(s.target,1));else if(Number(under.dataset.index)!==s.target)under.replaceWith(makeTop(s.target,1))
}
function updateControls(s){
 const moving=s.phase==='turn';$('prevBtn').disabled=$('nextBtn').disabled=$('playBtn').disabled=moving;
 const action=s.finished?'replay':s.running?'pause':'play';$('playBtn').innerHTML=icon(action);aria($('playBtn'),t(action));
 document.querySelectorAll('.paw-btn').forEach((b,i)=>{b.disabled=moving;b.classList.toggle('active',i===s.index);b.classList.toggle('seen',i<s.index);i===s.index?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current')});
 $('status').textContent=s.running?'':label(s.index)
}
const engine=new window.PostcardPlayback({count:cards.length,timing:C.timing,onChange(s,reason){
 if(view!=='viewer')return;
 if(['start','next'].includes(reason))renderDeck(s);else {if(reason==='turn')prepareTurn(s);renderFace(s)}
 if(reason==='flip'||reason==='manualFlip')S.effect('flip');if(reason==='turn')S.effect('page');updateControls(s)
}});
function makePaws(){const el=$('paws');el.replaceChildren();cards.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='paw-btn';b.innerHTML=icon('paw');aria(b,label(i));b.addEventListener('click',()=>engine.select(i));el.append(b)})}
function renderAlbum(){const grid=$('albumGrid');grid.replaceChildren();cards.forEach((card,i)=>{const b=document.createElement('button');b.type='button';b.className='album-item';aria(b,label(i));const media=document.createElement('div');media.className='album-img';imageInto(media,card.src,L(card,'alt'),label(i));b.append(media);b.addEventListener('click',()=>{galleryOrigin=i;unlock();startViewer(i,false,'album')});grid.append(b)})}
function startViewer(index,autoplay,nav='card'){started=true;ensureDate();showView('viewer',nav);engine.start(index,autoplay)}
function clearEnvelopeVisuals(){
 if(flightAnimation){flightAnimation.cancel();flightAnimation=null}
 if(returnStack){returnStack.remove();returnStack=null}
 $('envelopeFlight').hidden=true;$('envelopeFlight').replaceChildren();
 $('envelopeView').classList.remove('handoff','return-flight');$('viewerView').classList.remove('opening-preview');
 $('envelope').classList.remove('opening','instant-pose','returning');$('openBtn').disabled=false;
 if(view==='envelope')$('viewerView').hidden=true;
}
function cancelEnvelopeMotion(){clearTimeout(envelopeTimer);envelopeMotion=null;envelopeGeneration++;clearEnvelopeVisuals()}
function finishOpening(g){if(g!==envelopeGeneration||envelopeMotion!=='open'||view!=='envelope')return;envelopeMotion=null;clearEnvelopeVisuals();startViewer(0,true)}
// Both directions share the same flight surface, geometry and duration.
function animateFlight(stack,from,to,done){
 const flight=$('envelopeFlight');
 if(!flight.animate||!from.width||!from.height||!to.width||!to.height)return false;
 flight.replaceChildren(stack);Object.assign(flight.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});flight.hidden=false;
 const dx=to.left-from.left,dy=to.top-from.top,sx=to.width/from.width,sy=to.height/from.height;
 try{flightAnimation=flight.animate([{transform:'translate(0px,0px) scale(1,1)'},{transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')'}],{duration:FLIGHT_MS,easing:'cubic-bezier(.22,.7,.25,1)',fill:'forwards'})}catch(_){return false}
 envelopeTimer=setTimeout(done,FLIGHT_MS);return true
}
function flyStack(g){
 if(g!==envelopeGeneration||envelopeMotion!=='open'||view!=='envelope')return;
 const letter=$('envLetter'),viewer=$('viewerView');
 viewer.classList.add('opening-preview');viewer.hidden=false;
 const from=letter.getBoundingClientRect(),to=$('deck').getBoundingClientRect();
 $('envelopeView').classList.add('handoff');
 if(!animateFlight(letter.querySelector('.envelope-stack').cloneNode(true),from,to,()=>finishOpening(g)))finishOpening(g)
}
function openEnvelope(){
 if(envelopeMotion)return;envelopeMotion='open';mailedDate=localDate(new Date());
 const g=++envelopeGeneration;$('openBtn').disabled=true;$('envelope').classList.add('opening');unlock('open');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 envelopeTimer=setTimeout(async()=>{if(g!==envelopeGeneration)return;
 await loadImage(C.cards[0].src);
 if(g!==envelopeGeneration)return;
 if(reduce)finishOpening(g);else flyStack(g);
 },reduce?30:OPEN_LIFT_MS);
}
function closeEnvelope(){
 if(envelopeMotion||view!=='viewer'||!engine.finished)return;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){resetEnvelope();return}
 const deck=$('deck'),letter=$('envLetter'),envelope=$('envelope'),envView=$('envelopeView'),from=deck.getBoundingClientRect();
 // Keep the visible greeting on top while the collected stack returns.
 const stack=document.createElement('div');stack.className='envelope-stack';stack.setAttribute('aria-hidden','true');stack.setAttribute('inert','');
 stack.append(deck.querySelector('[data-depth="0"]').cloneNode(true));
 showView('envelope');envelopeMotion='close';const g=++envelopeGeneration;$('openBtn').disabled=true;
 envelope.classList.add('opening','instant-pose');envView.classList.add('return-flight');
 const to=letter.getBoundingClientRect();envelope.classList.remove('instant-pose');
 function land(){
  if(g!==envelopeGeneration||envelopeMotion!=='close')return;
  // Resume from the same landing position inside the envelope, behind its pocket.
  if(flightAnimation){flightAnimation.cancel();flightAnimation=null}
  $('envelopeFlight').hidden=true;letter.append(stack);returnStack=stack;envView.classList.remove('return-flight');
  letter.getBoundingClientRect();envelope.classList.add('returning');
  envelopeTimer=setTimeout(()=>{
   if(g!==envelopeGeneration)return;
   envelope.classList.remove('opening');
   envelopeTimer=setTimeout(()=>{if(g===envelopeGeneration)resetEnvelope()},700);
  },650);
 }
 if(!animateFlight(stack,from,to,land))resetEnvelope()
}
function resetEnvelope(){if(envelopeMotion)cancelEnvelopeMotion();showView('envelope');started=false;mailedDate=null;galleryOrigin=null;$('openBtn').focus({preventScroll:true})}
function goNav(name){
 if(name==='card'){resetEnvelope()}else if(name==='album'){
  if(view==='album')return;showView('album');if(galleryOrigin!==null)$('albumGrid').children[galleryOrigin]?.focus({preventScroll:true})
 }else showView('info')
}
const paragraphs=(el,items)=>el.replaceChildren(...items.map(x=>{const p=document.createElement('p');p.textContent=x;return p}));
function applyLang(){
 document.documentElement.lang=language;document.title=L(C,'title');$('brand').textContent=L(C,'title');$('footerProduct').textContent=L(C,'title')+' · v'+C.version;
 aria($('brand'),t('home'));$('envTitle').textContent=t('card');aria($('openBtn'),t('open'));
 imageInto($('envelopePhoto'),cards[0].src,L(cards[0],'alt'),label(0));
 document.querySelectorAll('[data-nav]').forEach(b=>b.textContent=t(b.dataset.nav));$('nav').setAttribute('aria-label',t('nav'));document.querySelector('.langs').setAttribute('aria-label',t('lang'));
 document.querySelectorAll('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===language)));
 $('albumTitle').textContent=t('album');$('aboutTitle').textContent=t('info');$('viewerTitle').textContent=t(activeNav);
 $('infoTitle').textContent=L(C,'infoTitle');$('guideTitle').textContent=L(C,'guideTitle');paragraphs($('infoText'),L(C,'info'));paragraphs($('guideText'),L(C,'guide'));
 aria($('prevBtn'),t('prev'));aria($('nextBtn'),t('next'));$('paws').setAttribute('aria-label',t('cards'));syncSound();makePaws();
 if(view==='viewer'){
  const card=$('deck').querySelector('[data-depth="0"]'),i=engine.index,c=cards[i],title=card.querySelector('.card-title');
  if(title)title.textContent=label(i);card.querySelector('.card-story').textContent=L(c,'story');aria(card.querySelector('.card-inner'),t('flip')+' – '+label(i));
  for(const node of $('deck').querySelectorAll('[data-index]')){const j=Number(node.dataset.index);imageInto(node.querySelector('.photo-media'),cards[j].src,L(cards[j],'alt'),label(j))}
  updateControls(engine.snapshot())
 }else if(view==='album')renderAlbum()
}
$('openBtn').addEventListener('click',openEnvelope);$('brand').addEventListener('click',resetEnvelope);document.querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>goNav(b.dataset.nav)));document.querySelectorAll('[data-lang]').forEach(b=>b.addEventListener('click',()=>{if(language===b.dataset.lang)return;language=b.dataset.lang;storage.set('lang',language);applyLang()}));
$('soundBtn').addEventListener('click',()=>{sound=!sound;storage.set('sound',sound?'on':'off');syncSound(true);if(sound&&started)unlock()});
$('playBtn').addEventListener('click',()=>{if(engine.finished){closeEnvelope();return}if(!engine.running)unlock();engine.toggle()});$('prevBtn').addEventListener('click',()=>engine.step(-1));$('nextBtn').addEventListener('click',()=>engine.step(1));
let ptr=null,ignoreClick=false,ignoreTimer=null;
$('cardStage').addEventListener('pointerdown',e=>{if(e.target.closest('.card-inner'))ptr={id:e.pointerId,x:e.clientX,y:e.clientY}});
$('cardStage').addEventListener('pointerup',e=>{
 if(!ptr||ptr.id!==e.pointerId)return;const dx=e.clientX-ptr.x,dy=e.clientY-ptr.y;ptr=null;
 if(Math.abs(dx)>45&&Math.abs(dx)>1.3*Math.abs(dy)){ignoreClick=true;clearTimeout(ignoreTimer);ignoreTimer=setTimeout(()=>ignoreClick=false,450);engine.step(dx<0?1:-1)}
});
$('cardStage').addEventListener('pointercancel',()=>ptr=null);
document.addEventListener('keydown',e=>{if(view!=='viewer')return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();engine.step(e.key==='ArrowRight'?1:-1)}else if(e.key==='Escape'){goNav('album')}});
document.addEventListener('visibilitychange',()=>{S.setHidden(document.hidden);if(document.hidden)engine.suspend();else engine.resume()});matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{if(view==='viewer')renderFace(engine.snapshot())});
if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(()=>fitReadingText());observer.observe($('deck'))}
else window.addEventListener('resize',()=>fitReadingText());
document.fonts?.ready.then(()=>fitReadingText(true));
document.documentElement.style.setProperty('--flip-ms',C.timing.flipMs+'ms');document.documentElement.style.setProperty('--turn-ms',C.timing.turnMs+'ms');applyLang();S.setEnabled(sound);showView('envelope');cards.forEach(c=>loadImage(c.src));
})();
