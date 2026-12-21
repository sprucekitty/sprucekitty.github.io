/* Joulukortti 2026 – staattinen sovellus. Ei päivämäärälukitusta tai avaushistoriaa. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let PREFIX = 'turku_card_2026_';
  const views = ['welcome','gallery','info','viewer'];
  const storage = {
    get(k) { try { return localStorage.getItem(PREFIX + k); } catch { return null; } },
    set(k,v) { try { localStorage.setItem(PREFIX + k, v); } catch {} }
  };
  const ui = {
    fi:{ card:'Joulukortti', gallery:'Kuvagalleria', info:'Tietoa', open:'Avaa joulukortti', menu:'Valikko', soundOn:'Äänet päällä', soundOff:'Äänet pois', previous:'Edellinen kuva', next:'Seuraava kuva', pause:'Tauota', play:'Jatka', replay:'Katso uudelleen', close:'Sulje', missing:'Kuva puuttuu', configError:'Joulukortin asetuksia ei voitu ladata.', loading:'Ladataan kuvia…' },
    en:{ card:'Christmas card', gallery:'Gallery', info:'About', open:'Open Christmas card', menu:'Menu', soundOn:'Sound on', soundOff:'Sound off', previous:'Previous image', next:'Next image', pause:'Pause', play:'Resume', replay:'Watch again', close:'Close', missing:'Image unavailable', configError:'Christmas card settings could not be loaded.', loading:'Loading images…' }
  };
  let language = storage.get('language') || (navigator.language.toLowerCase().startsWith('fi') ? 'fi' : 'en');
  if (!ui[language]) language = 'fi';
  let sound = storage.get('sound') === 'on';
  let config, view = 'welcome', mode = 'auto', index = 0, playing = false, ended = false, switching = false;
  let timer = null, turnTimer = null, menuOpen = false, focusReturn = null, returnView = 'welcome';
  let turnToken = 0, layoutQueued = false, galleryRendered = false, cardsReady = false, preloadGeneration = 0;
  let coverChoices = null;
  const CARD_RATIO = 9/16;
  const landscape = matchMedia('(orientation: landscape)');
  const mediaCache = new Map();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const t = key => ui[language][key];
  const localized = (o,k) => language === 'en' ? (o[k+'En'] ?? o[k]) : o[k];
  const aria = (el,label) => { el.setAttribute('aria-label',label); el.title = label; };
  function loadConfig() {
    return fetch('config.json',{cache:'no-cache'}).then(response => {
      if (!response.ok) throw Error('config.json: '+response.status);
      return response.json();
    });
  }
  function validate(c) {
    if (!c || !Array.isArray(c.cards) || c.cards.length !== 12 || !c.cover?.mobileImage || !c.cover?.desktopImage) throw Error('Invalid config');
    if (new Set(c.cards.map(x=>x.src)).size !== 12 || c.cards.some(x=>!x.src)) throw Error('Invalid cards');
    if (!Number.isFinite(c.intervalSeconds) || c.intervalSeconds < 2) throw Error('Invalid interval');
    return c;
  }
  // Store a single decoded image request per source.
  function loadImage(src) {
    if (!mediaCache.has(src)) {
      const image = new Image();
      const request = new Promise(resolve => {
        image.onload = async () => {
          try { if (image.decode) await image.decode(); } catch {}
          resolve(image);
        };
        image.onerror = () => resolve(null);
        image.src = src;
      });
      mediaCache.set(src,request);
    }
    return mediaCache.get(src);
  }
  async function prepareMedia(card, target) {
    target.setAttribute('role','img');
    target.setAttribute('aria-label',localized(card,'alt') || localized(card,'title'));
    const loaded=await loadImage(card.src);
    if (!target.isConnected) return;
    if (loaded) {
      const img = loaded.cloneNode(false);
      img.alt=''; img.draggable=false;
      target.replaceChildren(img);
    } else {
      const message = document.createElement('div');
      message.className = 'media-missing';
      message.textContent = t('missing');
      target.replaceChildren(message);
      console.warn('Card image unavailable:',card.src);
    }
  }
  function updateMediaLanguage(media, card) {
    media.setAttribute('aria-label',localized(card,'alt') || localized(card,'title'));
    const missing=media.querySelector('.media-missing');
    if(missing) missing.textContent=t('missing');
  }
  function renderGallery() {
    if(galleryRendered) return;
    const grid = $('calendarGrid');
    grid.replaceChildren();
    config.cards.forEach((card,i) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'gallery-card';
      btn.dataset.index = String(i);
      aria(btn,localized(card,'title'));
      const media = document.createElement('div');
      media.className = 'card-media';
      btn.append(media); grid.append(btn);
      prepareMedia(card,media);
      btn.addEventListener('click',()=>openViewer('manual',i,btn));
    });
    galleryRendered=true;
  }
  function updateStartControls() {
    for(const button of [$('startBtn'),$('navDrawer').querySelector('[data-view="card"]')]) {
      if(!button) continue;
      button.disabled=!cardsReady;
      button.textContent=button.id==='startBtn'?t(cardsReady?'open':'loading'):t('card');
    }
  }
  async function preloadCards() {
    const generation=++preloadGeneration;
    cardsReady=false;updateStartControls();
    // Load in the background while the home or gallery remains usable.
    // Once settled, automatic playback can give every card its full interval.
    await Promise.all(config.cards.map(c=>loadImage(c.src)));
    if(generation!==preloadGeneration) return;
    cardsReady=true;updateStartControls();
  }
  function renderInfo() {
    const content = $('infoContent');
    content.replaceChildren(...localized(config,'info').map(text => {
      const p = document.createElement('p'); p.textContent = text; return p;
    }));
    $('infoTitle').textContent = localized(config,'infoTitle');
  }
  function renderLanguage() {
    document.documentElement.lang = language;
    document.title = localized(config,'title');
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-language]').forEach(el => el.setAttribute('aria-pressed',String(el.dataset.language === language)));
    $('welcomeTitle').textContent = localized(config,'greeting');
    $('homeBtn').textContent = localized(config,'title');
    $('footerProduct').textContent = localized(config,'title')+' · v'+config.version;
    if (!$('coverError').hidden) $('coverError').textContent=t('missing');
    aria($('menuBtn'),t('menu')); aria($('prevBtn'),t('previous')); aria($('nextBtn'),t('next')); aria($('closeBtn'),t('close'));
    $('view-viewer').setAttribute('aria-label',t('card'));
    $('navDrawer').setAttribute('aria-label',t('menu'));
    updateSoundButton(); updateStartControls();
    renderInfo();
    if (galleryRendered) $('calendarGrid').querySelectorAll('.gallery-card').forEach(button=>{
      const card=config.cards[Number(button.dataset.index)];
      aria(button,localized(card,'title'));
      updateMediaLanguage(button.querySelector('.card-media'),card);
    });
    if (view === 'viewer') {
      document.querySelectorAll('.postcard').forEach(el=>{
        const m = el.querySelector('.card-media'), card = config.cards[Number(el.dataset.index)];
        if(m && card) updateMediaLanguage(m,card);
      });
      updateViewerControls();
    }
    requestLayout();
  }
  function updateSoundButton() {
    $('soundBtn').setAttribute('aria-pressed',String(sound));
    aria($('soundBtn'), t(sound?'soundOn':'soundOff'));
  }
  function activateSound() {
    if (sound && !window.XmasAudio.running && !window.XmasAudio.setEnabled(true)) {
      sound=false; storage.set('sound','off'); updateSoundButton();
    }
  }
  function syncAudio() {
    // Intent is set even while muted or suspended: enabling sound
    // afterwards must start the correct music for the current view.
    const jingle = view === 'viewer' && (mode === 'manual' || (playing && !ended && !menuOpen));
    window.XmasAudio.setMode(jingle?'jingle':'ambient');
  }
  function setMenu(on) {
    menuOpen = !!on;
    $('navDrawer').hidden = !menuOpen;
    $('navBackdrop').hidden = !menuOpen;
    $('menuBtn').setAttribute('aria-expanded',String(menuOpen));
    if (menuOpen) $('navDrawer').querySelector('button').focus();
    else if ($('navDrawer').contains(document.activeElement)) $('menuBtn').focus();
  }
  function clearTimer() { clearTimeout(timer); timer = null; }
  function cancelTransition() { clearTimeout(turnTimer); ++turnToken; switching = false; }
  function leaveViewer() {
    clearTimer(); cancelTransition();
    playing = false; ended = false;
    $('deck').replaceChildren();
  }
  function showView(name) {
    if (view === 'viewer' && name !== 'viewer') leaveViewer();
    setMenu(false);
    view = name;
    views.forEach(v=>{ $('view-'+v).hidden = v !== name; });
    document.body.classList.toggle('viewer-active',name === 'viewer');
    syncAudio();
    $('appMain').scrollTop = 0;
    $('navDrawer').querySelectorAll('[data-view]').forEach(b=>{
      const current = name === 'viewer' ? (mode === 'auto'?'card':'gallery') : name;
      b.dataset.view === current ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current');
    });
    if (name === 'gallery') renderGallery();
    requestLayout();
  }
  function sizeDeck() {
    if (view !== 'viewer') return;
    const stage = $('cardStage'), deck = $('deck');
    const card = deck.querySelector('.postcard');
    if (!card) return;
    const area = stage.getBoundingClientRect();
    const style = getComputedStyle(card);
    const px = key => parseFloat(style[key]) || 0;
    const frameX = px('paddingLeft')+px('paddingRight')+px('borderLeftWidth')+px('borderRightWidth');
    const frameY = px('paddingTop')+px('paddingBottom')+px('borderTopWidth')+px('borderBottomWidth');
    const ratio = CARD_RATIO;
    // Laske ensin kuvan 9:16-sisämitat ja lisää vasta sitten paperikehys.
    const maxW = area.width < 640 ? area.width-44 : Math.min(area.width-100,520);
    const maxH = area.height-28;
    const imageW = Math.max(0,Math.min(maxW-frameX,(maxH-frameY)*ratio));
    const imageH = imageW/ratio;
    Object.assign(deck.style,{width:(imageW+frameX)+'px',height:(imageH+frameY)+'px'});
    deck.style.setProperty('--snow-travel',(imageH+20)+'px');
  }
  function makeCard(cardIndex,depth) {
    const card = document.createElement('div');
    card.className = 'postcard'; card.dataset.index = String(cardIndex);
    const media = document.createElement('div'); media.className = 'card-media';
    card.append(media);
    setDepth(card,depth);
    return {card,media};
  }
  function setDepth(el,depth) {
    el.dataset.depth = String(depth);
    el.style.zIndex = String(8-depth);
    el.setAttribute('aria-hidden',String(depth !== 0));
    const existing = el.querySelector('.card-snow');
    const shouldSnow = depth===0 && config.cards[Number(el.dataset.index)].snow && !reducedMotion.matches;
    if(shouldSnow && !existing) {
      const snow = document.createElement('div');
      snow.className = 'snow-layer card-snow';
      snow.setAttribute('aria-hidden','true');
      populateSnow(snow,64);
      el.append(snow);
    } else if(!shouldSnow && existing) existing.remove();
  }
  function renderDeck() {
    const deck = $('deck'); deck.replaceChildren();
    for(let d=3; d>=0;d--) {
      const i=(index+d)%config.cards.length;
      const {card,media} = makeCard(i,d);
      deck.append(card); prepareMedia(config.cards[i],media);
    }
    requestLayout();
    updateViewerControls();
  }
  function updateViewerControls() {
    $('prevBtn').hidden = $('nextBtn').hidden = mode !== 'manual';
    $('playbackControls').hidden = mode !== 'auto';
    const btn = $('playBtn');
    btn.dataset.state = ended?'ended':playing?'playing':'paused';
    aria(btn,t(ended?'replay':playing?'pause':'play'));
    $('liveStatus').textContent = localized(config.cards[index],'title');
  }
  function schedule() {
    clearTimer();
    if (view !== 'viewer' || mode !== 'auto' || !playing || document.hidden || menuOpen) return;
    // A card starts a full interval at the start of its transition.
    // The final card also gets its complete interval before replay.
    timer = setTimeout(()=>{
      timer=null;
      if (view !== 'viewer' || mode !== 'auto' || !playing || menuOpen || document.hidden) return;
      if (index >= config.cards.length-1) {
        playing=false; ended=true; updateViewerControls(); syncAudio();
      } else turn(1,true);
    },config.intervalSeconds*1000);
  }
  function openViewer(kind, i=0, origin=null) {
    if(kind==='auto' && !cardsReady) return;
    if(view === 'viewer') leaveViewer();
    returnView = kind === 'manual' ? 'gallery' : 'welcome';
    focusReturn = origin;
    mode = kind; index = Math.max(0,Math.min(config.cards.length-1,i));
    playing = kind === 'auto'; ended = false;
    showView('viewer');
    renderDeck();
    activateSound();
    schedule();
    requestAnimationFrame(()=>{ if(view === 'viewer') (mode==='auto'?$('playBtn'):$('closeBtn')).focus({preventScroll:true}); });
  }
  function finishTurn(token) {
    if (token !== turnToken || view !== 'viewer') return;
    switching = false;
    $('deck').querySelectorAll('.is-leaving').forEach(el=>el.remove());
    turnTimer=null;
  }
  function transitionDuration(card) {
    const durations=getComputedStyle(card).transitionDuration.split(',').map(s=>{
      const value=parseFloat(s);return s.trim().endsWith('ms')?value:value*1000;
    });
    return Math.max(0,...durations.filter(Number.isFinite));
  }
  function turn(direction, automatic=false) {
    if(view !== 'viewer' || switching || menuOpen || (mode === 'auto' && !automatic)) return;
    const count = config.cards.length;
    const next = (index + direction + count) % count;
    clearTimer(); switching = true;
    const token = ++turnToken;
    const deck = $('deck');
    if (direction > 0) {
      const outgoing = deck.querySelector('[data-depth="0"]');
      // Keep the existing next cards on-screen; the top card actually leaves the pile.
      outgoing?.querySelector('.card-snow')?.remove();
      outgoing?.classList.add('is-leaving');
      outgoing?.setAttribute('aria-hidden','true');
      if(outgoing) outgoing.style.zIndex = '10';
      deck.querySelectorAll('.postcard:not(.is-leaving)').forEach(el=>setDepth(el,Number(el.dataset.depth)-1));
      const far = (next+3)%count;
      const {card,media} = makeCard(far,3); deck.prepend(card); prepareMedia(config.cards[far],media);
    } else {
      deck.querySelectorAll('.postcard').forEach(el=>{
        const depth = Number(el.dataset.depth)+1;
        if(depth>3) el.remove(); else setDepth(el,depth);
      });
      const {card,media} = makeCard(next,0);
      card.classList.add('is-new'); deck.append(card); prepareMedia(config.cards[next],media);
      void card.offsetWidth;
      card.classList.remove('is-new');
    }
    index = next; ended = false;
    updateViewerControls();
    const current=deck.querySelector('[data-depth="0"]');
    turnTimer = setTimeout(()=>finishTurn(token),transitionDuration(current)+20);
    if (automatic) schedule();
  }
  function togglePlay() {
    if (view !== 'viewer' || mode !== 'auto') return;
    if (ended) {
      cancelTransition(); index=0; ended=false; playing=true;
      renderDeck();
    } else { playing = !playing; updateViewerControls(); } syncAudio(); activateSound(); schedule();
  }
  function closeViewer() {
    const previous = focusReturn, destination = returnView;
    showView(destination);
    if(destination === 'gallery') {
      if (previous?.dataset.index !== undefined) $('calendarGrid').querySelector('[data-index="'+previous.dataset.index+'"]')?.focus();
      else { $('galleryTitle').setAttribute('tabindex','-1'); $('galleryTitle').focus(); }
    } else if (destination === 'welcome') $('startBtn').focus();
    focusReturn=null;
  }
  function populateSnow(target,count) {
    if (reducedMotion.matches) return;
    const frag = document.createDocumentFragment();
    for(let i=0;i<count;i++) {
      const s = document.createElement('span'); s.className='snowflake';
      s.style.setProperty('--x',Math.random()*100+'%');
      s.style.setProperty('--size',(1.4+Math.random()*3)+'px');
      s.style.setProperty('--alpha',(.23+Math.random()*.55).toFixed(2));
      s.style.setProperty('--duration',(9+Math.random()*15)+'s');
      s.style.setProperty('--delay',(-Math.random()*24)+'s');
      s.style.setProperty('--drift',(Math.random()*60-30)+'px');
      frag.append(s);
    }
    target.replaceChildren(frag);
  }
  function initSnow() {
    if (config.cover.snow && !reducedMotion.matches) populateSnow($('snowLayer'),84);
    else $('snowLayer').replaceChildren();
  }
  function changeMenu(on) {
    setMenu(on); syncAudio();
    if(menuOpen) clearTimer(); else schedule();
  }
  function bindEvents() {
    $('homeBtn').addEventListener('click',()=>showView('welcome'));
    $('startBtn').addEventListener('click',()=>openViewer('auto'));
    $('menuBtn').addEventListener('click',()=>changeMenu(!menuOpen));
    $('navBackdrop').addEventListener('click',()=>changeMenu(false));
    $('navDrawer').querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
      const v=b.dataset.view; if(v==='card')openViewer('auto');else showView(v);
    }));
    document.querySelectorAll('[data-language]').forEach(b=>b.addEventListener('click',()=>{
      language=b.dataset.language;storage.set('language',language);renderLanguage();
    }));
    $('soundBtn').addEventListener('click',()=>{
      sound=!sound;storage.set('sound',sound?'on':'off');
      syncAudio();
      const ok=window.XmasAudio.setEnabled(sound);
      if(sound&&!ok){sound=false;storage.set('sound','off');}
      updateSoundButton();
    });
    $('prevBtn').addEventListener('click',()=>turn(-1));
    $('nextBtn').addEventListener('click',()=>turn(1));
    $('playBtn').addEventListener('click',togglePlay);
    $('closeBtn').addEventListener('click',closeViewer);
    document.addEventListener('click',e=>{if(!e.target.closest('#soundBtn'))activateSound();},true);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){ if(menuOpen){changeMenu(false);}else if(view==='viewer')closeViewer(); return;}
      if(view==='viewer'&&mode==='manual'&&!menuOpen) {
        if(e.key==='ArrowRight'){e.preventDefault();turn(1);}
        if(e.key==='ArrowLeft'){e.preventDefault();turn(-1);}
      }
    });
    // Pyyhkäisy toimii myös manuaalisessa tilassa; pystysuuntaa ei tulkita kortin vaihdoksi.
    let pointer=null;
    $('cardStage').addEventListener('pointerdown',e=>{
      if(mode !== 'manual'||e.pointerType==='mouse'||e.target.closest('button'))return;
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    $('cardStage').addEventListener('pointerup',e=>{
      if(!pointer||e.pointerId!==pointer.id)return;
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer=null;
      if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4)turn(dx<0?1:-1);
    });
    $('cardStage').addEventListener('pointercancel',()=>pointer=null);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){clearTimer();window.XmasAudio.suspend();}
      else {syncAudio();window.XmasAudio.resume();schedule();}
    });
    window.addEventListener('resize',requestLayout);
    landscape.addEventListener?.('change',requestLayout);
    if(window.ResizeObserver)new ResizeObserver(requestLayout).observe($('appMain'));
    reducedMotion.addEventListener?.('change',()=>{
      initSnow();
      if(view==='viewer') {
        const card=$('deck').querySelector('[data-depth="0"]');
        if(card) setDepth(card,0);
      }
    });
  }
  function positionGreeting() {
    if (view !== 'welcome') return;
    const stage = $('view-welcome'), image = $('coverImage');
    if (!stage || !image) return;
    const area = stage.getBoundingClientRect();
    if (!area.width || !area.height) return;
    const chosen=preferredCover();
    const iw = chosen?.naturalWidth || (landscape.matches?16:9);
    const ih = chosen?.naturalHeight || (landscape.matches?9:16);
    const scale = Math.min(area.width/iw,area.height/ih);
    const w=iw*scale, h=ih*scale, wide=iw>ih;
    const short=h<380;
    const top=(area.height-h)/2+h*(wide ? (short ? .14 : .21) : .23);
    let size=Math.max(12,Math.min(wide?48:39,w*.074,h*(wide ? .07 : .055)));
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    if (ctx) {
      ctx.font='600 '+size+'px '+getComputedStyle($('welcomeTitle')).fontFamily;
      const longest=Math.max(...localized(config,'greeting').split('\n').map(line=>ctx.measureText(line).width));
      if(longest>w*.92) size*=w*.92/longest;
    }
    const gap = h>=500?Math.max(40,Math.min(48,h*.066)):Math.max(12,Math.min(40,h*.08));
    stage.style.setProperty('--cover-top',((area.height-h)/2)+'px');
    stage.style.setProperty('--cover-width',w+'px');
    stage.style.setProperty('--cover-height',h+'px');
    stage.style.setProperty('--greeting-top',top+'px');
    stage.style.setProperty('--greeting-width',Math.max(1,w*.94)+'px');
    stage.style.setProperty('--greeting-size',size+'px');
    stage.style.setProperty('--greeting-gap',gap+'px');
  }
  function preferredCover() {
    if(!coverChoices) return null;
    const preferred = landscape.matches?'desktop':'mobile';
    const other = landscape.matches?'mobile':'desktop';
    return coverChoices[preferred] || coverChoices[other];
  }
  function selectCover() {
    if(!coverChoices) return;
    const selected=preferredCover();
    const picture=$('coverPicture'), image=$('coverImage'), error=$('coverError');
    if (selected) {
      picture.hidden=false;
      if (image.src!==selected.src) image.src=selected.src;
      error.hidden=true;
    } else {
      image.removeAttribute('src'); picture.hidden=true;
      error.textContent=t('missing');
      error.hidden=false;
    }
  }
  function requestLayout() {
    if(layoutQueued) return;
    layoutQueued=true;
    requestAnimationFrame(()=>{
      layoutQueued=false;
      if(view==='viewer') sizeDeck();
      else if(view==='welcome') {selectCover();positionGreeting();}
    });
  }
  async function initCover() {
    const cover = config.cover;
    const [mobile,desktop] = await Promise.all([loadImage(cover.mobileImage),loadImage(cover.desktopImage)]);
    coverChoices={mobile,desktop};
    // Select immediately; coalesced resizing is independent of image callbacks.
    selectCover();
    requestLayout();
  }
  async function init() {
    try {
      config = validate(await loadConfig());
      renderLanguage(); bindEvents(); initSnow();
      // Enable navigation once config is ready; CTA waits for the 12 card loads.
      for(const button of document.querySelectorAll('.top-bar button,.nav-drawer button')) button.disabled=false;
      updateStartControls();
      showView('welcome');
      document.fonts?.ready.then(requestLayout);
      initCover();
      preloadCards();
    } catch(error) {
      console.error(error); $('appError').textContent=t('configError');$('appError').hidden=false;
      $('view-welcome').hidden=true;
    }
  }
  init();
})();
