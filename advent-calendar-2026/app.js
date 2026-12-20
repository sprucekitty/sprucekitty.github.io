'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const views = ['stage', 'grid', 'scenes', 'info', 'welcome'];
    const orientation = matchMedia('(orientation: portrait)');
    const state = {
        view: 'stage',
        opened: new Set(),
        viewedScenes: new Set(),
        bonusViewed: false,
        bonusOpened: new Set(),
        bonusIndex: 0,
        modal: null,
        selected: null,
        opener: null,
        date: '',
        portrait: orientation.matches,
        bgKey: ''
    };
    let config, weeks, storageKey, sceneStorageKey, welcomeStorageKey, bonusOpenedKey, bonusViewedKey, timer;
    let soundEnabled = false, audioActivated = false, backgroundSequence = 0, backgroundTimer;
    let pendingOpening = null;
    let modalTransition = null;
    const soundKey = 'koala_advent_sound';
    const languageKey = 'koala_advent_language';
    const appVersion = '5.1.10';
    let language = 'fi';
    const ui = {
        fi: {
            stage: 'Päivän luukku', grid: 'Kalenteri', scenes: 'Maisemat', info: 'Tietoa',
            mobile: 'Nörttikoalan joulu', welcomeName: 'Nörttikoalan joulukalenteri',
            greeting: 'Tervetuloa Nörttikoalan maailmaan!',
            description: '24 päivää teknologiaa, joulun taikaa ja pieniä seikkailuja cyberpunk-maailmassa.',
            start: 'Astu jouluun', menu: 'Valikko', mainMenu: 'Päävalikko',
            sound: 'Äänet', on: 'päällä', off: 'pois', reset: 'Nollaa testihistoria',
            resetDone: 'Testihistoria nollattu.', test: 'Testitila',
            historyTitle: 'Avaushistoria', historyDescription: 'Haluatko kokea joulukalenterin uudelleen alusta?',
            resetHistory: 'Nollaa avaushistoria', resetTitle: 'Aloitetaanko alusta?',
            resetDescription: 'Kaikki avaamasi luukut ja maisemat sulkeutuvat. Haluatko varmasti aloittaa uudelleen?',
            cancelReset: 'Peruuta', confirmReset: 'Aloita alusta',
            christmasEve: 'Jouluaatto', christmasCard: ['JOULU-', 'AATTO'], bonusSurprise: 'Nörttikoalan joulu', bonusCTA: 'Avaa jouluyllätys',
            previousPicture: 'Edellinen kuva', nextPicture: 'Seuraava kuva', pictureSeries: 'Nörttikoalan joulun kuvasarja', pictureNumber: (n, total) => `Kuva ${n} / ${total}`,
            close: 'Sulje', previousDoor: 'Edellinen luukku', nextDoor: 'Seuraava luukku',
            previousScene: 'Edellinen maisema', nextScene: 'Seuraava maisema',
            landscape: 'Adventtimaisema', bonusLandscape: 'Jouluaaton maisema',
            door: 'Luukku', locked: 'lukittu', opened: 'avattu', available: 'avattavissa', today: 'tänään',
            missing: 'Kuva ei ole saatavilla.', error: 'Kalenterin asetuksia ei voitu ladata.',
            date: n => `${n}. joulukuuta`, adventLabel: n => `${n}. adventti`,
            waiting: year => `Kalenteri avautuu 1.12.${year}.`
        },
        en: {
            stage: 'Today’s door', grid: 'Calendar', scenes: 'Landscapes', info: 'About',
            mobile: 'Nerdy Koala’s Christmas', welcomeName: 'Nerdy Koala’s Advent Calendar',
            greeting: 'Welcome to Nerdy Koala’s world!',
            description: '24 days of technology, Christmas magic and little adventures in a cyberpunk world.',
            start: 'Step into Christmas', menu: 'Menu', mainMenu: 'Main menu',
            sound: 'Sound', on: 'on', off: 'off', reset: 'Reset test history',
            resetDone: 'Test history reset.', test: 'Test mode',
            historyTitle: 'Opening history', historyDescription: 'Would you like to experience the Advent Calendar from the beginning again?',
            resetHistory: 'Reset opening history', resetTitle: 'Start again?',
            resetDescription: 'All the doors and landscapes you have opened will close again. Are you sure you want to start over?',
            cancelReset: 'Cancel', confirmReset: 'Start over',
            christmasEve: 'Christmas Eve', christmasCard: ['CHRISTMAS', 'EVE'], bonusSurprise: 'Nerdy Koala’s Christmas', bonusCTA: 'Open Christmas surprise',
            previousPicture: 'Previous picture', nextPicture: 'Next picture', pictureSeries: 'Nerdy Koala’s Christmas picture series', pictureNumber: (n, total) => `Picture ${n} of ${total}`,
            close: 'Close', previousDoor: 'Previous door', nextDoor: 'Next door',
            previousScene: 'Previous landscape', nextScene: 'Next landscape',
            landscape: 'Advent landscape', bonusLandscape: 'Christmas Eve landscape',
            door: 'Door', locked: 'locked', opened: 'opened', available: 'available', today: 'today',
            missing: 'Image unavailable.', error: 'Unable to load the calendar settings.',
            date: n => `${n} December`, adventLabel: n => `Advent ${n}`,
            waiting: year => `The calendar opens on 1 December ${year}.`
        }
    };
    const t = key => ui[language][key];
    const localized = (item, key) => (language === 'en' ? item[key + 'En'] : null) || item[key];
    const calendarTitle = () => localized(config, 'title');
    function loadLanguage() {
        language = navigator.language.toLowerCase().startsWith('fi') ? 'fi' : 'en';
        try {
            const saved = localStorage.getItem(languageKey);
            if (saved === 'fi' || saved === 'en') language = saved;
        }
        catch { /* Jatka selaimen oletuskielellä. */ }
    }
    function renderLanguage() {
        document.documentElement.lang = language;
        document.title = calendarTitle() + (config.testDate ? ` – ${t('test').toUpperCase()}` : '');
        const texts = {
            '.brand-title-desktop': calendarTitle(), '.brand-title-mobile': `${t('mobile')} ${config.year}`,
            '#welcomeName': t('welcomeName'), '.welcome-greeting': t('greeting'),
            '.welcome-description': t('description'), '#welcomeStartBtn': t('start'),
            '#resetTestBtn': t('reset'),
            '#historyTitle': t('historyTitle'), '#historyDescription': t('historyDescription'),
            '#resetHistoryBtn': t('resetHistory'), '#resetTitle': t('resetTitle'),
            '#resetDescription': t('resetDescription'), '#cancelResetBtn': t('cancelReset'),
            '#confirmResetBtn': t('confirmReset'), '#bonusCta': t('bonusCTA'), '#footerProduct': `${t('welcomeName')} · v${appVersion}`
        };
        for (const [selector, value] of Object.entries(texts))
            document.querySelector(selector).textContent = value;
        const labels = {
            brandHomeBtn: `${calendarTitle()} – ${t('stage')}`, soundToggleBtn: t('sound'), welcomeSoundToggleBtn: t('sound'),
            menuToggleBtn: t('menu'), navDrawer: t('mainMenu'), sceneModal: t('landscape'),
            doorModalCloseBtn: t('close'), sceneModalCloseBtn: t('close'), bonusArea: t('bonusSurprise'),
            doorPrevBtn: t('previousDoor'), doorNextBtn: t('nextDoor'),
            scenePrevBtn: t('previousScene'), sceneNextBtn: t('nextScene'),
            bonusPager: t('pictureSeries'), bonusPrevBtn: t('previousPicture'), bonusNextBtn: t('nextPicture')
        };
        for (const [id, label] of Object.entries(labels)) $(id).setAttribute('aria-label', label);
        for (const view of ['stage', 'grid', 'scenes', 'info']) {
            document.querySelector(`[data-view="${view}"]`).textContent = t(view);
            const section = $('view-' + view);
            section.setAttribute('aria-label', t(view));
            const heading = section.querySelector('.section-heading');
            if (heading) heading.textContent = t(view);
        }
        for (const button of document.querySelectorAll('[data-language]'))
            button.setAttribute('aria-pressed', String(button.dataset.language === language));
        const info = $('infoText');
        info.replaceChildren();
        for (const text of localized(config, 'info')) {
            const paragraph = document.createElement('p');
            paragraph.textContent = text;
            info.append(paragraph);
        }
        updateSoundButton();
    }
    function changeLanguage(next) {
        if (!['fi', 'en'].includes(next) || next === language) return;
        cancelOpening();
        language = next;
        try { localStorage.setItem(languageKey, language); }
        catch { /* Jatka ilman pysyvää tallennusta. */ }
        renderLanguage();
        renderCards();
        // Taustakuvan ei tarvitse latautua uudelleen kielen vaihtuessa.
        const background = $('advent-bg');
        background.querySelectorAll('img, svg[role="img"]').forEach(media => {
            if (media.tagName.toLowerCase() === 'img') media.alt = '';
            else media.setAttribute('aria-hidden', 'true');
        });
    }

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const dateIsValid = value => {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
        const [y, m, d] = value.split('-').map(Number);
        return iso(new Date(y, m - 1, d)) === value;
    };
    const today = () => config.testDate || iso(new Date());
    const dayDate = day => `${config.year}-12-${String(day).padStart(2, '0')}`;
    const isDoorUnlocked = day => today() >= dayDate(day);
    const availableDoors = () => config.doors.filter(d => isDoorUnlocked(d.day)).map(d => d.day);
    const sceneByNumber = n => {
        if (n <= 4) return weeks[n - 1];
        const scene = n === 5 ? config.bonus?.scenery : null;
        return scene ? { ...scene, week: n } : null;
    };
    const visibleBonusScenes = () => bonusAvailable() && state.bonusViewed
        ? [5].filter(n => sceneByNumber(n)) : [];
    const availableWeeks = () => [
        ...weeks.filter(w => today() >= w.from).map(w => w.week),
        ...visibleBonusScenes()
    ];
    const bonusItems = () => config.bonus?.items ?? [];
    const currentDay = () => Math.max(1, availableDoors().length);
    const bonusAvailable = () => Boolean(config.bonus) && isDoorUnlocked(24) && state.opened.has(24);
    // Julkaisu lukee konfiguraation JSON-tiedostosta.
    async function loadConfig() {
        const response = await fetch('./config.json', { cache: 'no-cache' });
        if (!response.ok)
            throw new Error(`config.json: HTTP ${response.status}`);
        return response.json();
    }
    function validate(c) {
        if (!c || !Number.isInteger(c.year) || c.year < 1900 || c.year > 9999 || typeof c.title !== 'string')
            throw Error('Virheellinen vuosi tai otsikko.');
        if (c.testDate != null && !dateIsValid(c.testDate))
            throw Error('testDate: käytä YYYY-MM-DD tai null.');
        if (!Array.isArray(c.doors) || c.doors.length !== 24 || !c.doors.every((d, i) => d.day === i + 1 && typeof d.title === 'string' && typeof d.text === 'string' && ['image', 'video'].includes(d.type) && typeof d.src === 'string'))
            throw Error('Konfiguraatiossa on oltava 24 järjestyksessä olevaa luukkua.');
        // Vain ruudukon järjestys muuttuu; päivämäärät ja selaus ovat kronologisia.
        if (c.calendarOrder != null && (!Array.isArray(c.calendarOrder) || c.calendarOrder.length !== 24 ||
            new Set(c.calendarOrder).size !== 24 || !c.calendarOrder.every(n => Number.isInteger(n) && n >= 1 && n <= 24)))
            throw Error('calendarOrder: käytä jokaista luukun numeroa 1–24 täsmälleen kerran.');
        if (!Array.isArray(c.adventWeeks) || c.adventWeeks.length !== 4 || !c.adventWeeks.every((w, i) => w.week === i + 1 && typeof w.desktopImage === 'string' && typeof w.mobileImage === 'string' && (w.snow === undefined || typeof w.snow === 'boolean')))
            throw Error('Konfiguraatiossa on oltava neljä adventtimaisemaa.');
        if (c.bonus != null && (!(Array.isArray(c.bonus.items)) || !c.bonus.items.length || !c.bonus.items.every(item => item && item.type === 'image' && ['title', 'text', 'src', 'titleEn', 'textEn'].every(key => typeof item[key] === 'string'))))
            throw Error('Virheellinen bonusluukun konfiguraatio.');
        for (const scene of [c.bonus?.scenery]) {
            if (scene != null && (!['desktopImage', 'mobileImage'].every(key => typeof scene[key] === 'string') || typeof scene.snow !== 'boolean'))
                throw Error('Virheellinen bonusmaiseman konfiguraatio.');
        }
        if (!Array.isArray(c.info) || !c.info.every(t => typeof t === 'string'))
            throw Error('Tietoa-tekstin tulee olla merkkijonotaulukko.');
    }
    function buildWeeks() {
        const fourth = new Date(config.year, 11, 24);
        fourth.setDate(fourth.getDate() - fourth.getDay());
        return config.adventWeeks.map(w => {
            const date = new Date(fourth);
            date.setDate(date.getDate() - 7 * (4 - w.week));
            return { ...w, from: iso(date), label: `${w.week}. adventti` };
        });
    }
    function loadHistory(key, max) {
        try {
            const values = JSON.parse(localStorage.getItem(key) || '[]');
            if (Array.isArray(values))
                return new Set(values.filter(n => Number.isInteger(n) && n >= 1 && n <= max));
        }
        catch { /* Selaintallennus ei ole välttämätön. */ }
        return new Set();
    }
    function saveHistory(key, values) {
        try {
            localStorage.setItem(key, JSON.stringify([...values]));
        }
        catch { /* Jatka muistissa. */ }
    }
    // Tervetulonäkymä muistetaan erikseen kullekin vuodelle ja käyttötilalle.
    function hasEnteredCalendar() {
        try {
            return localStorage.getItem(welcomeStorageKey) === 'yes';
        }
        catch { return false; }
    }
    function enterCalendar() {
        try { localStorage.setItem(welcomeStorageKey, 'yes'); }
        catch { /* Jatka ilman pysyvää tallennusta. */ }
        switchView('stage');
        document.body.classList.add('welcome-transition');
        setTimeout(() => document.body.classList.remove('welcome-transition'), 550);
    }
    function readFlag(key) {
        try { return localStorage.getItem(key) === 'yes'; }
        catch { return false; }
    }
    function saveFlag(key) {
        try { localStorage.setItem(key, 'yes'); }
        catch { /* Jatka muistissa. */ }
    }
    function updateViewVisibility() {
        views.forEach(v => $('view-' + v).hidden = v !== state.view);
        $('topBar').hidden = state.view === 'welcome';
        $('appFooter').hidden = state.view === 'welcome';
        document.body.classList.toggle('welcome-active', state.view === 'welcome');
    }
    function clearOpeningHistory() {
        if (state.modal) return;
        cancelOpening();
        state.opened.clear();
        state.viewedScenes.clear();
        state.bonusViewed = false;
        state.bonusOpened.clear();
        saveHistory(storageKey, state.opened);
        saveHistory(sceneStorageKey, state.viewedScenes);
        try {
            localStorage.removeItem(welcomeStorageKey);
            localStorage.removeItem(bonusOpenedKey);
            localStorage.removeItem(bonusViewedKey);
        }
        catch { /* Jatka ilman pysyvää tallennusta. */ }
        renderCards();
        renderBackground();
        setMenu(false, true);
    }
    function resetTestHistory() {
        if (!config.testDate || state.modal) return;
        clearOpeningHistory();
        $('testFeedback').textContent = t('resetDone');
    }
    function resetOpeningHistory() {
        $('resetDialog').close();
        clearOpeningHistory();
        switchView('welcome');
        window.scrollTo(0, 0);
        $('welcomeStartBtn').focus({ preventScroll: true });
    }
    // Äänet ladataan tai luodaan vasta käyttäjän toiminnasta. Asetus säilyy vuosien välillä.
    function updateSoundButton() {
        for (const button of document.querySelectorAll('.sound-toggle')) {
            button.setAttribute('aria-pressed', String(soundEnabled));
            button.title = `${t('sound')}: ${t(soundEnabled ? 'on' : 'off')}`;
        }
    }
    function loadSound() {
        try {
            soundEnabled = localStorage.getItem(soundKey) === 'on';
        }
        catch { /* Optional storage. */ }
        updateSoundButton();
    }
    function activateAudio() {
        if (!soundEnabled || (audioActivated && window.XmasAudio.running)) return;
        audioActivated = window.XmasAudio.setEnabled(true);
    }
    function toggleSound() {
        soundEnabled = !soundEnabled;
        audioActivated = window.XmasAudio.setEnabled(soundEnabled);
        if (soundEnabled && !audioActivated) soundEnabled = false;
        try { localStorage.setItem(soundKey, soundEnabled ? 'on' : 'off'); } catch { /* Optional storage. */ }
        updateSoundButton();
        if (soundEnabled) window.XmasAudio.play('toggle');
    }
    function stopSounds() {
        window.XmasAudio.setBonus(false);
        window.XmasAudio.clearEffects();
    }
    function syncModalSound(kind, n) {
        activateAudio();
        if (kind === 'bonus') {
            window.XmasAudio.setVideo(false);
            window.XmasAudio.setBonus(true);
            return;
        }
        window.XmasAudio.setBonus(false);
        const item = kind === 'door' ? config.doors[n - 1] : null;
        const video = item?.type === 'video';
        window.XmasAudio.setVideo(video);
        if (video) return;
        const seen = (kind === 'scene' ? state.viewedScenes : state.opened).has(n);
        window.XmasAudio.clearEffects();
        window.XmasAudio.play(seen ? 'view' : 'open');
    }
    // Lumisade ei vastaanota osoitintapahtumia eikä lataa kuvatiedostoja.
    function createSnow(container, count) {
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
            const flake = document.createElement('span');
            const duration = 9 + (i * 7 % 15);
            flake.className = 'snowflake';
            flake.style.setProperty('--snow-x', `${(i * 37.7) % 100}%`);
            flake.style.setProperty('--snow-size', `${2 + i % 5}px`);
            flake.style.setProperty('--snow-opacity', `${.42 + (i % 5) * .11}`);
            flake.style.setProperty('--snow-duration', `${duration}s`);
            flake.style.setProperty('--snow-delay', `${-(i * 3.17 % duration)}s`);
            flake.style.setProperty('--snow-drift', `${(i % 2 ? -1 : 1) * (18 + i % 7 * 9)}px`);
            fragment.append(flake);
        }
        container.append(fragment);
    }
    function renderSnow(week, backgroundVisible) {
        const sceneOpen = state.modal === 'scene';
        const selectedScene = sceneOpen ? sceneByNumber(state.selected) : null;
        $('snowLayer').hidden = sceneOpen || (backgroundVisible
            ? week.snow === false
            : !['grid', 'info', 'scenes'].includes(state.view));
        $('sceneSnowLayer').hidden = !sceneOpen || selectedScene?.snow === false;
    }
    function renderTheme() {
        document.body.classList.toggle('christmas-theme', today() === dayDate(24));
    }
    // Shared UI decoration. No duplicated SVG IDs or external image requests.
    const pattern = `<svg class="door-pattern-bg" viewBox="0 0 200 200" fill="none" aria-hidden="true">
    <g stroke="currentColor" stroke-opacity=".32" stroke-width="1.8" stroke-linecap="round">
      <path d="M14 36H48L62 50H84M182 158H144L130 144H108"/>
      <path d="M186 42H150L136 56H116M18 162H56L70 148H92" stroke="var(--pattern-accent)"/>
      <circle cx="84" cy="50" r="3"/><circle cx="116" cy="56" r="3"/><circle cx="92" cy="148" r="3"/><circle cx="108" cy="144" r="3"/>
      <path d="M36 86V102M28 94H44M30.5 88.5L41.5 99.5M41.5 88.5L30.5 99.5M164 88V104M156 96H172M158.5 90.5L169.5 101.5M169.5 90.5L158.5 101.5"/>
    </g><g stroke="currentColor" opacity=".16" stroke-width="2">
      <circle cx="66" cy="84" r="18"/><circle cx="134" cy="84" r="18"/><ellipse cx="100" cy="104" rx="34" ry="30"/>
      <rect x="74" y="92" width="21" height="13" rx="3"/><rect x="105" y="92" width="21" height="13" rx="3"/><path d="M95 98H105"/><ellipse cx="100" cy="113" rx="7" ry="9"/>
    </g></svg>`;
    const lock = `<span class="card-lock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.2"/></svg></span>`;
    function updateCard(button, kind, n, daily = false) {
        const scene = kind === 'scene', bonus = kind === 'bonus';
        const unlocked = bonus ? bonusAvailable() : scene ? availableWeeks().includes(n) : isDoorUnlocked(n);
        const opened = (bonus ? state.bonusOpened : scene ? state.viewedScenes : state.opened).has(n) && unlocked;
        const isToday = !scene && !bonus && today() === dayDate(n);
        const advent = daily && weeks.find(w => w.from === today());
        button.className = ['select-card', bonus && 'bonus-card', scene && 'scene-card', daily && 'daily-door-card', !unlocked && 'is-locked', unlocked && !opened && 'is-available', opened && 'is-opened', isToday && 'is-today'].filter(Boolean).join(' ');
        button.disabled = !unlocked;
        button.setAttribute('aria-label', `${bonus ? t('bonusSurprise') + ' – ' + t('christmasEve') : scene ? (n >= 5 ? t('bonusLandscape') : t('adventLabel')(n)) : t('door') + ' ' + n}, ${t(!unlocked ? 'locked' : opened ? 'opened' : 'available')}${isToday ? ', ' + t('today') : ''}`);
        if (isToday)
            button.setAttribute('aria-current', 'date');
        else
            button.removeAttribute('aria-current');
        const bonusScene = scene && n >= 5;
        const number = bonus ? t('christmasCard').map(line => `<span>${line}</span>`).join('') :
            scene ? (bonusScene ? t('christmasEve').toUpperCase() : t('adventLabel')(n).toUpperCase()) : n;
        const label = advent ? t('adventLabel')(advent.week).toUpperCase() : '';
        // Säilytä jo ladattu kuva, kun esimerkiksi toinen luukku avataan.
        const faceKey = JSON.stringify([number, label, scene, bonusScene, unlocked]);
        if (button.dataset.faceKey !== faceKey) {
            button.innerHTML = `${pattern}<span aria-hidden="true" class="card-number">${number}</span>${label ? `<span class="card-label">${label}</span>` : ''}${!unlocked ? lock : ''}`;
            button.dataset.faceKey = faceKey;
        }
        // Päivän luukku säilyy numerokorttina myös katsomisen jälkeen.
        renderCardPreview(button, kind, n, opened && !daily);
    }
    // Avatun kortin kuva ei muuta kortin kokoa. Videoista käytetään vain posteria.
    // Jos kuva ei lataudu, alkuperäinen kultainen numerokortti jää näkyviin.
    function renderCardPreview(button, kind, n, opened) {
        const previous = button.querySelector('.card-preview');
        if (!opened) {
            previous?.remove();
            return;
        }
        const options = previewOptions(kind, n);
        const key = JSON.stringify([kind, n, options.src || '', kind === 'scene' && state.portrait]);
        if (previous?.dataset.previewKey === key) return;
        previous?.remove();
        const preview = document.createElement('span');
        preview.className = 'card-preview';
        preview.id = `card-preview-${button.id || `${kind}-${n}`}`;
        preview.dataset.previewKey = key;
        preview.setAttribute('aria-hidden', 'true');
        button.append(preview);
        renderMedia(preview, { ...options, lazy: true }, () => {
            preview.classList.toggle('is-ready', Boolean(preview.querySelector('img, svg')));
        });
    }
    function makeCard(kind, n, daily = false) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.kind = kind;
        b.dataset.number = n;
        if (daily)
            b.id = 'dailyDoorBtn';
        updateCard(b, kind, n, daily);
        return b;
    }
    function renderCards() {
        const bonus = bonusAvailable();
        $('bonusArea').hidden = !bonus;
        const day = currentDay();
        const dailyNumber = day;
        let daily = $('dailyDoorBtn');
        if (!daily) {
            daily = makeCard('door', dailyNumber, true);
            $('view-stage').append(daily);
        }
        daily.dataset.kind = 'door';
        daily.dataset.number = dailyNumber;
        updateCard(daily, 'door', dailyNumber, true);
        let status = $('stageStatus');
        if (!status) {
            status = document.createElement('p');
            status.id = 'stageStatus';
            status.className = 'stage-status';
            $('view-stage').append(status);
        }
        const waiting = today() < dayDate(1);
        status.hidden = !waiting && !config.testDate;
        status.textContent = [waiting ? t('waiting')(config.year) : '', config.testDate ? `${t('test')}: ${config.testDate}` : ''].filter(Boolean).join(' · ');
        for (const [id, kind, list] of [['calendarGrid', 'door', config.calendarOrder ?? config.doors.map(d => d.day)], ['scenesGrid', 'scene', [...weeks.map(w => w.week), ...visibleBonusScenes()]], ['bonusArea', 'bonus', bonus ? [1] : []]]) {
            const grid = $(id);
            for (const button of [...grid.children]) {
                if (!list.includes(Number(button.dataset.number)))
                    button.remove();
                else
                    updateCard(button, kind, Number(button.dataset.number));
            }
            for (const n of list) {
                if (!grid.querySelector(`[data-number="${n}"]`))
                    grid.append(makeCard(kind, n));
            }
        }
    }
    // Install error listeners before assigning src. Stale callbacks cannot replace newer media.
    function clearMedia(container) {
        for (const video of container.querySelectorAll('video')) {
            video.pause();
            video.removeAttribute('src');
            video.load();
        }
        container.replaceChildren();
    }
    function renderMedia(container, { src, type = 'image', alt = '', lazy = false }, onReady = () => { }) {
        clearMedia(container);
        const showMissing = () => {
            const p = document.createElement('p');
            p.className = 'media-missing';
            p.textContent = t('missing');
            container.append(p);
            onReady(false);
        };
        if (!src) {
            showMissing();
            return;
        }
        const media = document.createElement(type === 'video' ? 'video' : 'img');
        if (type === 'video') {
            media.controls = true;
            media.autoplay = true;
            media.loop = true;
            media.playsInline = true;
            media.setAttribute('aria-label', alt);
        }
        else {
            media.alt = alt;
            if (lazy) {
                media.loading = 'lazy';
                media.decoding = 'async';
            }
        }
        media.addEventListener('error', () => {
            if (media.parentElement === container) {
                clearMedia(container);
                showMissing();
            }
        }, { once: true });
        media.addEventListener(type === 'video' ? 'loadeddata' : 'load', () => {
            if (media.parentElement === container)
                onReady(true);
        }, { once: true });
        container.append(media);
        media.src = src;
    }
    function landscapeOptions(w, background = false) {
        return {
            src: state.portrait ? w.mobileImage : w.desktopImage,
            alt: background ? '' : localized(w, 'alt') || t(w.week >= 5 ? 'bonusLandscape' : 'landscape')
        };
    }
    // Tausta vastaa avatun luukun adventtiviikkoa, ei kuluvan päivän viikkoa.
    function renderBackground() {
        const container = $('advent-bg');
        const doorLike = state.modal === 'door' || state.modal === 'bonus';
        const backgroundDate = state.modal === 'door' ? dayDate(state.selected) :
            state.modal === 'bonus' ? dayDate(24) : today();
        const week = state.view === 'welcome' ? weeks[0] :
            (state.modal === 'bonus' && sceneByNumber(5)) || weeks.filter(w => backgroundDate >= w.from).at(-1);
        container.hidden = (!['stage', 'welcome'].includes(state.view) && !doorLike) || !week;
        renderSnow(week, !container.hidden);
        if (container.hidden) {
            // Älä jätä piilotettuun näkymään odottavaa latausta tai animaatiota.
            if (container.childElementCount) {
                backgroundSequence++;
                clearTimeout(backgroundTimer);
                container.replaceChildren();
                state.bgKey = '';
            }
            return;
        }
        const key = `${week.week}/${state.portrait}`;
        if (state.bgKey === key)
            return;
        state.bgKey = key;
        const sequence = ++backgroundSequence;
        clearTimeout(backgroundTimer);
        const layers = [...container.children];
        const previous = layers.filter(layer => layer.classList.contains('is-visible')).at(-1);
        for (const layer of layers)
            if (layer !== previous)
                layer.remove();
        if (previous)
            previous.style.transition = 'none';
        const layer = document.createElement('div');
        layer.id = `advent-bg-layer-${sequence}`;
        layer.className = 'advent-bg-layer';
        container.append(layer);
        renderMedia(layer, landscapeOptions(week, true), () => {
            if (sequence !== backgroundSequence || !layer.isConnected)
                return;
            // Varmista alkuarvo ennen transitionin käynnistämistä.
            void layer.offsetWidth;
            layer.classList.add('is-visible');
            if (!previous || reducedMotion.matches)
                previous?.remove();
            else
                backgroundTimer = setTimeout(() => previous.remove(), 1450);
        });
    }
    // Yhteinen luukku-, maisema- ja bonusavaus. Väliaikainen kerros ei muuta ruudukon geometriaa.
    const transitionTiming = { hinge: 1000, morph: 420, close: 320, mediaWait: 900 };
    function motionLayer(rect) {
        const layer = document.createElement('div');
        layer.className = 'reveal-layer';
        layer.setAttribute('aria-hidden', 'true');
        Object.assign(layer.style, { left: `${rect.left}px`, top: `${rect.top}px`,
            width: `${rect.width}px`, height: `${rect.height}px` });
        document.body.append(layer);
        return layer;
    }
    function animateMotion(element, frames, duration) {
        return element.animate(frames, { duration, easing: 'cubic-bezier(.22,.75,.25,1)', fill: 'both' });
    }
    function cleanupMotion(job) {
        clearTimeout(job.timer);
        for (const animation of job.animations) animation.cancel();
        job.layer?.remove();
        if (job.button) job.button.style.visibility = job.originalVisibility;
        job.overlay?.classList.remove('is-morphing', 'is-morph-closing');
    }
    function cancelOpening() {
        if (!pendingOpening) return;
        const job = pendingOpening;
        pendingOpening = null;
        cleanupMotion(job);
        stopSounds();
        window.XmasAudio.setVideo(false);
    }
    function finishModalMotion() {
        if (!modalTransition) return;
        const job = modalTransition;
        modalTransition = null;
        cleanupMotion(job);
    }
    function previewOptions(kind, n) {
        if (kind === 'scene') return landscapeOptions(sceneByNumber(n), true);
        const d = kind === 'bonus' ? bonusItems()[0] : config.doors[n - 1];
        // Videon sijasta esikatselussa käytetään posteria, jos sellainen on. Vain modaali toistaa videota.
        return { src: d.type === 'video' ? d.poster : d.src, alt: '' };
    }
    const modalPrefix = kind => kind === 'scene' ? 'scene' : 'door';
    function mediaFrame(kind) {
        return kind === 'scene' ? $('sceneModalFrame') : $('doorMediaContent').parentElement;
    }
    function morphFrames(from, to) {
        return [{ left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` },
            { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` }];
    }
    function openFromCard(button) {
        if (pendingOpening || modalTransition || state.modal || button.disabled) return;
        const kind = button.dataset.kind;
        const n = Number(button.dataset.number);
        if (reducedMotion.matches || !Element.prototype.animate) {
            showModal(kind, n, button);
            return;
        }
        // Päivän luukku avataan aina saranoidulla kannella; ruudukossa vain ensimmäisellä kerralla.
        const useHinge = button.id === 'dailyDoorBtn' || (kind === 'bonus'
            ? !state.bonusOpened.has(n) : !(kind === 'scene' ? state.viewedScenes : state.opened).has(n));
        const rect = button.getBoundingClientRect();
        const layer = motionLayer(rect);
        const job = { button, layer, originalVisibility: button.style.visibility, animations: [], timer: null };
        pendingOpening = job;
        const preview = document.createElement('div');
        preview.id = 'opening-preview';
        preview.className = 'reveal-media';
        layer.append(preview);
        if (useHinge) {
            const face = button.cloneNode(true);
            face.removeAttribute('id');
            face.removeAttribute('data-kind');
            face.removeAttribute('data-number');
            face.tabIndex = -1;
            face.classList.add('reveal-face');
            const style = getComputedStyle(button);
            for (const property of ['color', 'background', 'border', 'border-radius', '--pattern-accent'])
                face.style.setProperty(property, style.getPropertyValue(property));
            layer.append(face);
        }
        button.style.visibility = 'hidden';
        // Ääni aloitetaan käyttäjän klikkauksesta, jotta mobiiliselaimet sallivat toiston.
        syncModalSound(kind, n);
        let started = false;
        const start = () => {
            if (started || pendingOpening !== job) return;
            started = true;
            clearTimeout(job.timer);
            const expand = () => {
                if (pendingOpening !== job) return;
                pendingOpening = null;
                // Oikea modaali mitoitetaan ennen siirtymää, mutta sen sisältö häivytetään esiin vasta lopussa.
                const overlay = $(modalPrefix(kind) + 'Modal');
                job.overlay = overlay;
                overlay.classList.add('is-morphing', 'has-morphed');
                modalTransition = job;
                showModal(kind, n, button, true);
                if (state.modal !== kind) { finishModalMotion(); return; }
                const target = mediaFrame(kind).getBoundingClientRect();
                const animation = animateMotion(layer, morphFrames(rect, target), transitionTiming.morph);
                const box = overlay.querySelector('.modal-box');
                const reveal = box.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: .72 }, { opacity: 1, offset: 1 }],
                    { duration: transitionTiming.morph, fill: 'both' });
                job.animations.push(animation, reveal);
                animation.onfinish = () => { if (modalTransition === job) finishModalMotion(); };
                job.timer = setTimeout(() => { if (modalTransition === job) finishModalMotion(); }, transitionTiming.morph + 100);
            };
            const face = layer.querySelector('.reveal-face');
            if (!face) { expand(); return; }
            const animation = animateMotion(face, [
                { transform: 'perspective(700px) rotateY(0deg)', boxShadow: '0 0 20px rgba(46,230,255,.55)', offset: 0 },
                { transform: 'perspective(700px) rotateY(0deg)', boxShadow: '0 0 35px rgba(46,230,255,.8)', offset: .35 },
                { transform: 'perspective(700px) rotateY(-100deg)', opacity: 0, offset: 1 }
            ], transitionTiming.hinge);
            job.animations.push(animation);
            animation.onfinish = expand;
            job.timer = setTimeout(expand, transitionTiming.hinge + 100);
        };
        job.timer = setTimeout(() => {
            if (pendingOpening !== job) return;
            renderMedia(preview, { ...previewOptions(kind, n), src: '' }, start);
        }, transitionTiming.mediaWait);
        renderMedia(preview, previewOptions(kind, n), start);
    }
    function setMenu(open, restore = false) {
        $('navDrawer').hidden = !open;
        $('navBackdrop').hidden = !open;
        $('menuToggleBtn').setAttribute('aria-expanded', String(open));
        if (open)
            $('navDrawer').querySelector('.is-active')?.focus();
        else if (restore)
            $('menuToggleBtn').focus();
    }
    function switchView(name) {
        if (!views.includes(name))
            return;
        cancelOpening();
        state.view = name;
        updateViewVisibility();
        document.querySelectorAll('.nav-btn').forEach(b => {
            const active = b.dataset.view === name;
            b.classList.toggle('is-active', active);
            if (active) b.setAttribute('aria-current', 'page');
            else b.removeAttribute('aria-current');
        });
        setMenu(false);
        refreshDate();
        renderBackground();
        if (name === 'stage' && !$('dailyDoorBtn').disabled)
            $('dailyDoorBtn').focus();
        else {
            const section = $('view-' + name);
            section.tabIndex = -1;
            section.focus();
        }
    }
    // Päivien välinen selaus on riippumaton jouluaaton kuvasarjasta.
    function modalNeighbor(delta) {
        const kind = state.modal, n = state.selected;
        if (kind === 'scene') {
            const list = availableWeeks(), next = list[list.indexOf(n) + delta];
            return next ? {kind, n: next} : null;
        }
        if (kind === 'door' && n === 24 && delta === 1 && bonusAvailable() && state.bonusViewed)
            return {kind: 'bonus', n: 1};
        if (kind === 'bonus') return delta === -1 ? {kind: 'door', n: 24} : null;
        const list = availableDoors();
        const next = list[list.indexOf(n) + delta];
        return next ? {kind, n: next} : null;
    }
    function modalButtons() {
        const prefix = modalPrefix(state.modal);
        $(prefix + 'PrevBtn').disabled = !modalNeighbor(-1);
        $(prefix + 'NextBtn').disabled = !modalNeighbor(1);
    }
    // Kaikki luukut käyttävät samaa modaalia: vain nykyinen, saapuva ja poistuva sisältö ovat DOMissa.
    let doorCurrent = null, doorPending = null, doorOutgoing = null, doorFadeTimer = null;
    function removeDoorSlide(slide) {
        if (!slide) return;
        clearMedia(slide.picture);
        for (const el of slide.elements) el.remove();
    }
    function finishDoorFade() {
        clearTimeout(doorFadeTimer);
        doorFadeTimer = null;
        removeDoorSlide(doorOutgoing);
        doorOutgoing = null;
    }
    function clearDoorSlides() {
        finishDoorFade();
        removeDoorSlide(doorPending);
        removeDoorSlide(doorCurrent);
        doorPending = doorCurrent = null;
    }
    // Kaikki luukkumodaalit varaavat saman tilan pisimmille teksteille.
    // Ruudukon piilotetut tekstit mitoittuvat fontin, kielen ja näytön leveyden mukaan.
    function clearDoorSizing() {
        for (const id of ['modalDayBadge', 'modalDayTitle', 'modalStoryText'])
            $(id).querySelectorAll('.door-size').forEach(el => el.remove());
    }
    function renderDoorSizing() {
        clearDoorSizing();
        const add = (host, tag, cls, text) => {
            const el = document.createElement(tag);
            el.className = 'door-size' + (cls ? ' ' + cls : '');
            el.textContent = text;
            el.setAttribute('aria-hidden', 'true');
            $(host).append(el);
        };
        [t('date')(24), t('christmasEve')].forEach(text => add('modalDayBadge', 'span', 'modal-day-badge', text));
        for (const item of [...config.doors, ...bonusItems()]) {
            add('modalDayTitle', 'h2', 'modal-day-title', localized(item, 'title'));
            add('modalStoryText', 'p', '', localized(item, 'text'));
        }
    }
    function setBonusLayout(active) {
        const pager = $('bonusPager');
        if (!active && pager.contains(document.activeElement)) $('doorModalCloseBtn').focus({ preventScroll: true });
        pager.hidden = !active;
        $('bonusDots').replaceChildren();
        if (!active) return;
        bonusItems().forEach((_, i) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'bonus-dot';
            dot.dataset.picture = i;
            dot.setAttribute('aria-label', t('pictureNumber')(i + 1, bonusItems().length));
            $('bonusDots').append(dot);
        });
        updateBonusPager();
    }
    function updateBonusPager() {
        const index = state.bonusIndex;
        $('bonusPrevBtn').disabled = index === 0;
        $('bonusNextBtn').disabled = index === bonusItems().length - 1;
        const visibleIndex = doorCurrent?.kind === 'bonus' ? doorCurrent.index : index;
        for (const dot of $('bonusDots').children) {
            if (Number(dot.dataset.picture) === visibleIndex) dot.setAttribute('aria-current', 'true');
            else dot.removeAttribute('aria-current');
        }
        if (document.activeElement?.disabled && $('bonusPager').contains(document.activeElement))
            $('bonusDots').children[visibleIndex]?.focus({ preventScroll: true });
    }
    function selectBonusPicture(index) {
        if (state.modal !== 'bonus' || modalTransition || !Number.isInteger(index) ||
            index < 0 || index >= bonusItems().length || index === state.bonusIndex) return;
        state.bonusIndex = index;
        showDoorSlide(bonusItems()[index], 1, 'bonus', index);
        updateBonusPager();
    }
    function showDoorSlide(d, n, kind, index = 0) {
        finishDoorFade();
        removeDoorSlide(doorPending);
        doorPending = null;
        if (doorCurrent?.number === n && doorCurrent.kind === kind && doorCurrent.index === index) return;
        // Vanhasta videosta ei saa jäädä ääntä uuden sisällön alle.
        for (const video of doorCurrent?.picture.querySelectorAll('video') || []) video.pause();
        const make = (tag, cls, text) => {
            const el = document.createElement(tag);
            el.className = 'modal-slide' + (cls ? ' ' + cls : '');
            el.textContent = text;
            el.setAttribute('aria-hidden', 'true');
            el.inert = true;
            return el;
        };
        const badge = make('span', 'modal-day-badge', kind === 'bonus' ? t('christmasEve') : t('date')(n));
        const title = make('h2', 'modal-day-title', localized(d, 'title'));
        title.id = kind + 'Title-' + n + '-' + index;
        const story = make('p', '', localized(d, 'text'));
        const picture = make('div', '', '');
        picture.id = kind + '-picture-' + n + '-' + index;
        const slide = {kind, number: n, index, picture, elements: [badge, title, story, picture]};
        const hosts = [$('modalDayBadge'), $('modalDayTitle'), $('modalStoryText')];
        doorPending = slide;
        $('doorMediaContent').append(picture);
        const commit = () => {
            if (doorPending !== slide || state.modal !== kind || state.selected !== n || (kind === 'bonus' && state.bonusIndex !== index)) return;
            doorPending = null;
            const previous = doorCurrent;
            for (const [i, host] of hosts.entries()) host.append(slide.elements[i]);
            const activate = (item, active) => {
                for (const el of item.elements) {
                    el.classList.toggle('is-current', active);
                    el.setAttribute('aria-hidden', String(!active));
                    el.inert = !active;
                }
            };
            // Sama päivämäärä pysyy paikallaan kuvasarjan sisällä ilman häivytystä.
            if (previous?.kind === 'bonus' && kind === 'bonus') {
                previous.elements[0].remove();
                badge.classList.add('bonus-static-date');
            }
            // Varmista, että selaimella on vanhan ja uuden kerroksen alkutyyli.
            if (previous && !reducedMotion.matches) void picture.offsetWidth;
            doorCurrent = slide;
            $('doorModal').setAttribute('aria-labelledby', title.id);
            activate(slide, true);
            if (kind === 'bonus') updateBonusPager();
            if (previous) {
                activate(previous, false);
                if (reducedMotion.matches) removeDoorSlide(previous);
                else {
                    doorOutgoing = previous;
                    doorFadeTimer = setTimeout(finishDoorFade, 280);
                }
            }
        };
        renderMedia(picture, {
            src: d.src, type: d.type, alt: d.type === 'video' ? localized(d, 'title') : localized(d, 'alt') || '',
        }, (loaded = true) => {
            commit();
            if (kind === 'bonus' && loaded && state.modal === kind && state.selected === n && doorCurrent === slide && !state.bonusViewed) {
                state.bonusViewed = true;
                saveFlag(bonusViewedKey);
                renderCards();
            }
        });
        // Ensimmäinen avaus ja videot säilyttävät nykyisen lataus- ja toistokäytöksen.
        if (!doorCurrent || d.type === 'video' || reducedMotion.matches) commit();
    }
    function updateBonusCTA() {
        const cta = $('bonusCta');
        const visible = state.modal === 'door' && state.selected === 24 && bonusAvailable() && !state.bonusViewed;
        if (!visible && document.activeElement === cta) $('doorModalCloseBtn').focus({ preventScroll: true });
        cta.setAttribute('aria-hidden', String(!visible));
        cta.inert = !visible;
    }
    function openBonusFromCTA() {
        if (state.modal === 'door' && state.selected === 24 && bonusAvailable() && !state.bonusViewed && !modalTransition)
            showModal('bonus', 1);
    }
    function clearModalContent(kind) {
        if (kind === 'scene') clearMedia($('sceneMediaContent'));
        else {
            clearDoorSlides();
            clearDoorSizing();
            setBonusLayout(false);
            $('bonusCta').setAttribute('aria-hidden', 'true');
            $('bonusCta').inert = true;
        }
    }
    function showModal(kind, n, opener, openingSoundPlayed = false) {
        if (kind === 'bonus') n = n ?? 1;
        if (kind === 'bonus' ? !bonusAvailable() || n !== 1 :
            !(kind === 'door' ? availableDoors() : availableWeeks()).includes(n))
            return;
        const previousKind = state.modal;
        const isNew = !previousKind;
        if (isNew)
            state.opener = opener || document.activeElement;
        if (previousKind && modalPrefix(previousKind) !== modalPrefix(kind)) {
            $(modalPrefix(previousKind) + 'Modal').hidden = true;
            $(modalPrefix(previousKind) + 'Modal').classList.remove('has-morphed');
            clearModalContent(previousKind);
        }
        state.modal = kind;
        state.selected = n;
        if (!openingSoundPlayed && !(kind === 'bonus' && previousKind === 'bonus')) syncModalSound(kind, n);
        renderBackground();
        if (kind === 'scene') {
            if (!state.viewedScenes.has(n)) {
                state.viewedScenes.add(n);
                saveHistory(sceneStorageKey, state.viewedScenes);
                renderCards();
            }
            renderMedia($('sceneMediaContent'), landscapeOptions(sceneByNumber(n)));
        } else {
            const bonus = kind === 'bonus';
            if (isNew || previousKind === 'scene') renderDoorSizing();
            if (previousKind !== kind) {
                state.bonusIndex = 0;
                setBonusLayout(bonus);
            }
            const opened = bonus ? state.bonusOpened : state.opened;
            const d = bonus ? bonusItems()[state.bonusIndex] : config.doors[n - 1];
            if (!opened.has(n)) {
                opened.add(n);
                saveHistory(bonus ? bonusOpenedKey : storageKey, opened);
                renderCards();
            }
            updateBonusCTA();
            $('doorModal').querySelector('.modal-box').classList.toggle('bonus-modal-box', bonus);
            showDoorSlide(d, n, kind, bonus ? state.bonusIndex : 0);
        }
        modalButtons();
        $(modalPrefix(kind) + 'Modal').hidden = false;
        if (isNew) {
            setMenu(false);
            $('topBar').inert = true;
            $('appMain').inert = true;
            document.body.classList.add('modal-open');
        }
        if (isNew || modalPrefix(previousKind) !== modalPrefix(kind) || document.activeElement?.disabled)
            $(modalPrefix(kind) + 'ModalCloseBtn').focus();
    }
    function closeModal(immediate = false) {
        if (!state.modal) return;
        stopSounds();
        if (state.modal !== 'scene') {
            if (doorPending && doorCurrent) { state.selected = doorCurrent.number; state.modal = doorCurrent.kind; state.bonusIndex = doorCurrent.index; }
            finishDoorFade();
            removeDoorSlide(doorPending);
            doorPending = null;
        }
        if (modalTransition?.closing) {
            if (!immediate) return;
            finishModalMotion();
        } else finishModalMotion();
        const kind = state.modal;
        const original = state.opener;
        const sameCard = original?.dataset.kind === kind && Number(original.dataset.number) === state.selected;
        const target = sameCard ? original : document.querySelector(`#view-${state.view} button[data-kind="${kind}"][data-number="${state.selected}"]`);
        const rect = target?.getBoundingClientRect();
        if (!immediate && !reducedMotion.matches && Element.prototype.animate && rect?.width && rect.height &&
            rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth) {
            const frame = mediaFrame(kind);
            const from = frame.getBoundingClientRect();
            const layer = motionLayer(from);
            const preview = document.createElement('div');
            preview.className = 'reveal-media';
            preview.id = 'closing-preview';
            layer.append(preview);
            const media = (kind === 'scene' ? frame : frame.querySelector('.is-current'))?.querySelector('img, svg, video');
            if (media?.tagName.toLowerCase() === 'video') {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = media.videoWidth; canvas.height = media.videoHeight;
                    canvas.getContext('2d').drawImage(media, 0, 0);
                    preview.append(canvas);
                } catch { renderMedia(preview, { ...previewOptions(kind, state.selected), src: '' }); }
            } else if (media) preview.append(media.cloneNode(true));
            const overlay = $(modalPrefix(kind) + 'Modal');
            const job = { layer, overlay, button: target, originalVisibility: target.style.visibility,
                closing: true, animations: [], timer: null };
            modalTransition = job;
            target.style.visibility = 'hidden';
            overlay.classList.add('is-morph-closing');
            const animation = animateMotion(layer, morphFrames(from, rect), transitionTiming.close);
            job.animations.push(animation);
            const done = () => { if (modalTransition === job) { finishModalMotion(); finalizeClose(); } };
            animation.onfinish = done;
            job.timer = setTimeout(done, transitionTiming.close + 100);
            return;
        }
        finalizeClose();
    }
    function finalizeClose() {
        if (!state.modal) return;
        const kind = state.modal;
        $(modalPrefix(kind) + 'Modal').hidden = true;
        $(modalPrefix(kind) + 'Modal').classList.remove('has-morphed');
        clearModalContent(kind);
        $('topBar').inert = false;
        $('appMain').inert = false;
        document.body.classList.remove('modal-open');
        state.modal = null;
        window.XmasAudio.setVideo(false);
        state.selected = null;
        state.bonusIndex = 0;
        renderBackground();
        if (state.opener?.isConnected && !state.opener.disabled)
            state.opener.focus();
        else
            $('menuToggleBtn').focus();
        state.opener = null;
    }
    function step(delta) {
        if (!state.modal || modalTransition)
            return;
        const next = modalNeighbor(delta);
        if (next) showModal(next.kind, next.n);
    }
    function refreshDate() {
        const date = today();
        if (state.date === date)
            return;
        cancelOpening();
        state.date = date;
        if (state.modal && (state.modal === 'bonus' ? !bonusAvailable() :
            !(state.modal === 'door' ? availableDoors() : availableWeeks()).includes(state.selected)))
            closeModal(true);
        renderTheme();
        renderCards();
        renderBackground();
        if (state.modal) {
            if (state.modal !== 'scene') updateBonusCTA();
            modalButtons();
        }
    }
    function scheduleMidnight() {
        clearTimeout(timer);
        if (config.testDate)
            return;
        const now = new Date(), next = new Date(now);
        next.setHours(24, 0, 0, 50);
        timer = setTimeout(() => {
            refreshDate();
            scheduleMidnight();
        }, Math.max(100, next - now));
    }
    function changeOrientation() {
        if (state.portrait === orientation.matches)
            return;
        cancelOpening();
        if (modalTransition?.closing) closeModal(true);
        else finishModalMotion();
        state.portrait = orientation.matches;
        renderCards();
        renderBackground();
        if (state.modal === 'scene')
            renderMedia($('sceneMediaContent'), landscapeOptions(sceneByNumber(state.selected)));
    }
    function bindEvents() {
        if ('ResizeObserver' in window) {
            const footer = $('appFooter');
            new ResizeObserver(() => {
                const height = footer.getBoundingClientRect().height;
                if (height > 0) document.documentElement.style.setProperty('--footer-space', `${height}px`);
            }).observe(footer);
        }
        const restoreAudio = e => {
            if (!e.target.closest?.('.sound-toggle')) activateAudio();
        };
        window.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') restoreAudio(e); }, true);
        window.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') restoreAudio(e); }, true);
        window.addEventListener('click', restoreAudio, true);
        window.addEventListener('keydown', restoreAudio, true);
        $('welcomeStartBtn').addEventListener('click', enterCalendar);
        $('appMain').addEventListener('pointerover', e => {
            const b = e.target.closest('button[data-kind]');
            if (e.pointerType === 'mouse' && b && !b.disabled && !b.contains(e.relatedTarget)) window.XmasAudio.play('tick');
        });
        for (const button of document.querySelectorAll('[data-language]'))
            button.addEventListener('click', () => { changeLanguage(button.dataset.language); window.XmasAudio.play('toggle'); });
        for (const button of document.querySelectorAll('.sound-toggle'))
            button.addEventListener('click', toggleSound);
        $('resetTestBtn').addEventListener('click', resetTestHistory);
        $('resetHistoryBtn').addEventListener('click', () => {
            $('resetHistoryBtn').focus({ preventScroll: true });
            $('resetDialog').showModal();
        });
        $('cancelResetBtn').addEventListener('click', () => $('resetDialog').close());
        $('resetDialog').addEventListener('close', () => {
            if (state.view === 'info') $('resetHistoryBtn').focus({ preventScroll: true });
        });
        $('confirmResetBtn').addEventListener('click', resetOpeningHistory);
        $('brandHomeBtn').addEventListener('click', () => switchView('stage'));
        $('menuToggleBtn').addEventListener('click', () => setMenu($('navDrawer').hidden));
        $('navBackdrop').addEventListener('click', () => setMenu(false, true));
        $('navDrawer').addEventListener('click', e => {
            const b = e.target.closest('[data-view]');
            if (b) switchView(b.dataset.view);
        });
        $('appMain').addEventListener('click', e => {
            const b = e.target.closest('button[data-kind]');
            if (b && !b.disabled) {
                openFromCard(b);
            }
        });
        for (const kind of ['door', 'scene']) {
            $(kind + 'ModalCloseBtn').addEventListener('click', () => closeModal());
            $(kind + 'Modal').addEventListener('click', e => {
                if (e.target === $(kind + 'Modal')) closeModal();
            });
            $(kind + 'PrevBtn').addEventListener('click', () => step(-1));
            $(kind + 'NextBtn').addEventListener('click', () => step(1));
        }
        $('bonusCta').addEventListener('click', openBonusFromCTA);
        $('bonusPrevBtn').addEventListener('click', () => selectBonusPicture(state.bonusIndex - 1));
        $('bonusNextBtn').addEventListener('click', () => selectBonusPicture(state.bonusIndex + 1));
        $('bonusDots').addEventListener('click', e => {
            const dot = e.target.closest('button[data-picture]');
            if (dot) selectBonusPicture(Number(dot.dataset.picture));
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                if (pendingOpening)
                    cancelOpening();
                else if (state.modal)
                    closeModal();
                else if (!$('navDrawer').hidden)
                    setMenu(false, true);
                return;
            }
            if (!state.modal)
                return;
            if (e.key === 'Tab') {
                const modal = $(modalPrefix(state.modal) + 'Modal');
                const controls = [...modal.querySelectorAll('button:not(:disabled):not([hidden]), .is-current video[controls]')].filter(el => !el.closest('[hidden], [inert]'));
                if (!controls.length)
                    return;
                if (e.shiftKey && (document.activeElement === controls[0] || !modal.contains(document.activeElement))) {
                    e.preventDefault();
                    controls.at(-1).focus();
                }
                else if (!e.shiftKey && (document.activeElement === controls.at(-1) || !modal.contains(document.activeElement))) {
                    e.preventDefault();
                    controls[0].focus();
                }
            }
            if (e.target.closest?.('video'))
                return;
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                const delta = e.key === 'ArrowLeft' ? -1 : 1;
                if (state.modal === 'bonus' && e.target.closest?.('#bonusPager')) selectBonusPicture(state.bonusIndex + delta);
                else step(delta);
            }
        });
        reducedMotion.addEventListener?.('change', () => {
            if (!reducedMotion.matches) return;
            finishDoorFade();
            cancelOpening();
            if (modalTransition?.closing) closeModal(true);
            else finishModalMotion();
        });
        if (orientation.addEventListener)
            orientation.addEventListener('change', changeOrientation);
        else
            orientation.addListener(changeOrientation);
        const wake = () => {
            refreshDate();
            scheduleMidnight();
            changeOrientation();
        };
        window.addEventListener('focus', wake);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) window.XmasAudio.suspend();
            else { window.XmasAudio.resume(); wake(); }
        });
    }
    async function init() {
        try {
            config = await loadConfig();
            validate(config);
            weeks = buildWeeks();
            storageKey = `koala_advent_${config.year}_opened_v3${config.testDate ? '_test' : ''}`;
            sceneStorageKey = `koala_advent_${config.year}_scenes_v1${config.testDate ? '_test' : ''}`;
            state.opened = loadHistory(storageKey, 24);
            state.viewedScenes = loadHistory(sceneStorageKey, 5);
            $('resetTestBtn').hidden = !config.testDate;
            loadLanguage();
            renderLanguage();
            $('welcomeYear').textContent = config.year;
            welcomeStorageKey = `koala_advent_${config.year}_welcome_v1${config.testDate ? '_test' : ''}`;
            bonusOpenedKey = `koala_advent_${config.year}_bonus_opened_v1${config.testDate ? '_test' : ''}`;
            bonusViewedKey = `koala_advent_${config.year}_bonus_viewed_v1${config.testDate ? '_test' : ''}`;
            state.bonusViewed = readFlag(bonusViewedKey);
            // V5.1.7:n mahdollinen testihistoria yhdistetään yhdeksi avatuksi luukuksi.
            state.bonusOpened = new Set(loadHistory(bonusOpenedKey, bonusItems().length).size ? [1] : []);
            state.view = hasEnteredCalendar() ? 'stage' : 'welcome';
            updateViewVisibility();
            $('navDrawer').querySelector('[data-view="stage"]').setAttribute('aria-current', 'page');
            createSnow($('snowLayer'), 96);
            createSnow($('sceneSnowLayer'), 58);
            loadSound();
            bindEvents();
            refreshDate();
            scheduleMidnight();
        }
        catch (error) {
            console.error(error);
            $('appError').textContent = t('error') + ' ' + error.message;
            $('appError').hidden = false;
            $('topBar').hidden = true;
        }
    }
    init();
})();
