const sideMenu = document.getElementById('sideMenu');
const profileMenu = document.getElementById('profileMenu');
const openMenu = document.getElementById('openMenu');
const openProfile = document.getElementById('openProfile');
const closeMenu = document.getElementById('closeMenu');
const closeProfile = document.getElementById('closeProfile');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const loginArea = document.getElementById('loginArea');
const homeScreen = document.getElementById('homeScreen');
const usernameInput = document.getElementById('usernameInput');
const passwordInput = document.getElementById('passwordInput');
const togglePasswordBtn = document.getElementById('togglePasswordBtn');
const cloudStatusBadge = document.getElementById('cloudStatusBadge');
const firstLoginOnboarding = document.getElementById('firstLoginOnboarding');
const onboardingStep1 = document.getElementById('onboardingStep1');
const onboardingStep2 = document.getElementById('onboardingStep2');
const onboardingStep3 = document.getElementById('onboardingStep3');
const onboardingNextBtn = document.getElementById('onboardingNextBtn');
const onboardingBackBtn = document.getElementById('onboardingBackBtn');
const onboardingToLoginBtn = document.getElementById('onboardingToLoginBtn');
const adminSetupForm = document.getElementById('adminSetupForm');
const adminSetupError = document.getElementById('adminSetupError');
const createAdminSubmitBtn = document.getElementById('createAdminSubmitBtn');
const createdAdminNameDisplay = document.getElementById('createdAdminNameDisplay');

let pendingInitialOwner = null;
let lastCreatedAdminUsername = '';
const openAppearancePopupBtn = document.getElementById('openAppearancePopup');
const openCompanyAddressPopupBtn = document.getElementById('openCompanyAddressPopup');
const companyAddressPopup = document.getElementById('companyAddressPopup');
const closeCompanyAddressPopupBtn = document.getElementById('closeCompanyAddressPopup');
const btnSaveCompanyAddress = document.getElementById('btnSaveCompanyAddress');
const openSystemUpdatePopupBtn = document.getElementById('openSystemUpdatePopup');
const systemUpdatePopup = document.getElementById('systemUpdatePopup');
const closeSystemUpdatePopupBtn = document.getElementById('closeSystemUpdatePopup');
const appearanceScrim = document.getElementById('appearanceScrim');
const appearancePopup = document.getElementById('appearancePopup');
const closeAppearancePopupBtn = document.getElementById('closeAppearancePopup');
const btnSaveTheme = document.getElementById('btnSaveTheme');
const switchToWebAppBtn = document.getElementById('switchToWebApp');
const switchAppPopup = document.getElementById('switchAppPopup');
const closeSwitchAppPopupBtn = document.getElementById('closeSwitchAppPopup');
const stayLoggedInToggle = document.getElementById('stayLoggedInToggle');

// Studios & Auswahl (ausschließlich live aus Firestore "studios" — keine vorgegebenen Demo-Studios)
let STUDIOS = [];
let CLOUD_STUDIOS = [];
let studiosSyncMeta = { source: 'Cloud (studios)', syncedAt: null, loading: false, error: '' };
let editingStudioDocId = null;
let studioSearchTerm = "";
let selectedStudios = [];
let checkInMode = 'aktuell'; // 'aktuell' oder 'historie'
let memberSearchTerm = "";
let memberFilterCategory = "username";
let contractTopCategory = 'Mitglieder';
let contractStatusCategory = 'Aktiv';

// Cloud Konfiguration & Berechtigte Nutzer
const CLOUD_KEY = (window.FITNESSKIND_CLOUD_CONFIG && window.FITNESSKIND_CLOUD_CONFIG.apiKey) || "";
const AUTHORIZED_USERS = ["FitnessKind Admin", "ErikGörsch12"];

let currentUser = null;

// Zentrale Nutzerliste (Wird aus der Cloud synchronisiert)
let ALL_MEMBERS = [];

const CONTRACT_TYPES = ["Basis", "Silber", "Gold-Abo", "Platin", "Premium"];
const STATUS_TYPES = ["Aktiv", "Gekündigt", "Stillgelegt"];

// Cloud-Chats
let ALL_CHATS = [];
let CHAT_MESSAGES = {};

// Mock-Buchungen
let MOCK_BOOKINGS = JSON.parse(localStorage.getItem('MOCK_BOOKINGS')) || {
    "Max Mustermann": [
        { date: "27.10.2023", time: "14:20", course: "Check-In", studio: "Bergheim", status: "Abgeschlossen" },
        { date: "25.10.2023", time: "17:00", course: "Zumba", studio: "Bergheim", status: "Abgeschlossen" }
    ],
    "Erik Görsch": [
        { date: "28.10.2023", time: "10:30", course: "HIIT", studio: "Koblenz", status: "Gebucht" },
        { date: "27.10.2023", time: "14:40", course: "Check-In", studio: "Koblenz", status: "Abgeschlossen" }
    ]
};

// Mock Daten für Zahlungen
let MOCK_PAYMENTS = JSON.parse(localStorage.getItem('MOCK_PAYMENTS')) || {};

// Bankverbindung des Admins
let ADMIN_BANK_DETAILS = JSON.parse(localStorage.getItem('ADMIN_BANK_DETAILS')) || {
    accountHolder: "",
    iban: "",
    bic: "",
    bankName: ""
};

let ALL_CONTRACTS = JSON.parse(localStorage.getItem('ALL_CONTRACTS')) || [
    {
        name: "Platin-Abo",
        monthly: "49,90",
        starter: "29,00",
        term: "12",
        leistungen: "• Alle Studios inklusive\n• Mineralgetränkeflat\n• Solarium inklusive",
        validFrom: "01.01.2023",
        validTo: "",
        category: "Mitglieder",
        status: "Aktiv"
    },
    {
        name: "Basis-Mitgliedschaft",
        monthly: "19,90",
        starter: "59,00",
        term: "24",
        leistungen: "• Training im Heimatstudio\n• Duschen inklusive",
        validFrom: "01.01.2023",
        validTo: "",
        category: "Mitglieder",
        status: "Aktiv"
    }
];

function saveData() {
    localStorage.setItem('ALL_MEMBERS', JSON.stringify(ALL_MEMBERS));
    localStorage.setItem('ALL_CONTRACTS', JSON.stringify(ALL_CONTRACTS));
    localStorage.setItem('ALL_CHATS', JSON.stringify(ALL_CHATS));
    localStorage.setItem('CHAT_MESSAGES', JSON.stringify(CHAT_MESSAGES));
    localStorage.setItem('MOCK_BOOKINGS', JSON.stringify(MOCK_BOOKINGS));
    localStorage.setItem('MOCK_PAYMENTS', JSON.stringify(MOCK_PAYMENTS));
    localStorage.setItem('ALL_SERVICE_REQUESTS', JSON.stringify(ALL_SERVICE_REQUESTS));
    localStorage.setItem('ADMIN_BANK_DETAILS', JSON.stringify(ADMIN_BANK_DETAILS));
}



let ALL_COURSES = JSON.parse(localStorage.getItem('ALL_COURSES')) || [
    { name: "Zumba", time: "18:00", duration: "60 min", instructor: "Maria S.", studio: "Bergheim", participants: 12, maxParticipants: 20 },
    { name: "HIIT", time: "10:30", duration: "45 min", instructor: "Marc W.", studio: "Koblenz", participants: 8, maxParticipants: 15 },
    { name: "Yoga", time: "17:00", duration: "90 min", instructor: "Anna L.", studio: "Euskirchen", participants: 15, maxParticipants: 15 },
    { name: "Rückenfit", time: "09:00", duration: "60 min", instructor: "Kevin M.", studio: "Bergheim", participants: 5, maxParticipants: 20 },
    { name: "Pilates", time: "11:00", duration: "60 min", instructor: "Julia S.", studio: "Euskirchen", participants: 10, maxParticipants: 18 }
];

let ALL_SERVICE_REQUESTS = JSON.parse(localStorage.getItem('ALL_SERVICE_REQUESTS')) || [
    { id: "SR-1024", studio: "Bergheim", topic: "Defektes Laufband", status: "In Bearbeitung", priority: "Hoch", date: "26.10.2023", description: "Laufband Nr. 4 macht schleifende Geräusche und stoppt ruckartig." },
    { id: "SR-1025", studio: "Euskirchen", topic: "Klimaanlage Wartung", status: "Offen", priority: "Mittel", date: "27.10.2023", description: "Die Klimaanlage im Kursraum 1 kühlt nicht mehr richtig." },
    { id: "SR-1021", studio: "Lohmar", topic: "Reinigung Sanitär", status: "Abgeschlossen", priority: "Niedrig", date: "25.10.2023", description: "Herren-WC benötigt Grundreinigung." }
];


let ALL_EMPLOYEES = [
    { name: "Marc Weber", img: "https://i.pravatar.cc/150?u=marc", present: true, studio: "Bergheim" },
    { name: "Sarah Kraft", img: "https://i.pravatar.cc/150?u=sarah", present: true, studio: "Bergheim" },
    { name: "Kevin Müller", img: "https://i.pravatar.cc/150?u=kevin", present: false, studio: "Bergheim" },
    { name: "Julia Sommer", img: "https://i.pravatar.cc/150?u=julia", present: false, studio: "Euskirchen" },
    { name: "Dennis Berg", img: "https://i.pravatar.cc/150?u=dennis", present: true, studio: "Koblenz" }
];

const CHECKIN_HISTORY = [
    { username: "Max Mustermann", studio: "Bergheim", date: "27.10.2023", checkin: "14:20", checkout: "15:45", total: "1h 25m" },
    { username: "Anna Schmidt", studio: "Euskirchen", date: "26.10.2023", checkin: "09:15", checkout: "11:00", total: "1h 45m" },
    { username: "Erik Görsch", studio: "Koblenz", date: "27.10.2023", checkin: "18:45", checkout: "20:15", total: "1h 30m" }
];

// 1: Menü-Steuerung (Toggle für Burger-Icon)
openMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    sideMenu.classList.toggle('active');
    profileMenu.classList.remove('active');
});

// 2: Profil-Menü Steuerung
openProfile.addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentUser && typeof window.updateCurrentUserProfileVisuals === 'function') {
        window.updateCurrentUserProfileVisuals(currentUser);
    }
    profileMenu.classList.toggle('active');
    sideMenu.classList.remove('active');
});

// 3: Login Logik
function isAuthorizedAdminUser(cloudUser) {
    if (!cloudUser) return false;
    if (cloudUser.isAdmin) return true;
    const norm = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
    const userCandidates = [
        norm(cloudUser.view_username),
        norm(cloudUser.save_username)
    ].filter(Boolean);
    return AUTHORIZED_USERS.some(u => userCandidates.includes(norm(u)));
}

function setPasswordVisible(visible) {
    if (!passwordInput || !togglePasswordBtn) return;
    passwordInput.type = visible ? 'text' : 'password';
    const openIcon = togglePasswordBtn.querySelector('.eye-open');
    const closedIcon = togglePasswordBtn.querySelector('.eye-closed');
    if (openIcon) openIcon.style.display = visible ? 'none' : '';
    if (closedIcon) closedIcon.style.display = visible ? '' : 'none';
    togglePasswordBtn.setAttribute('aria-pressed', visible ? 'true' : 'false');
    togglePasswordBtn.setAttribute('aria-label', visible ? 'Passwort verbergen' : 'Passwort anzeigen');
    togglePasswordBtn.title = visible ? 'Passwort verbergen' : 'Passwort anzeigen';
}

if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
        setPasswordVisible(passwordInput.type === 'password');
        passwordInput.focus();
    });
}

function updateCloudStatusBadge() {
    if (!cloudStatusBadge) return;
    const textEl = cloudStatusBadge.querySelector('.cloud-status-text');
    cloudStatusBadge.classList.remove('is-online', 'is-offline');
    if (window.FKCloud && window.FKCloud.init()) {
        cloudStatusBadge.classList.add('is-online');
        if (textEl) textEl.textContent = `Cloud verbunden (${window.FKCloud.getProjectId()})`;
    } else {
        cloudStatusBadge.classList.add('is-offline');
        const reason = window.FKCloud && window.FKCloud.getLastError ? window.FKCloud.getLastError() : 'Cloud nicht erreichbar';
        if (textEl) textEl.textContent = `Cloud getrennt: ${reason} (Klicken für Key-Setup)`;
    }
}
if (cloudStatusBadge) {
    cloudStatusBadge.addEventListener('click', () => {
        if (!window.FKCloud || !window.FKCloud.isReady()) {
            if (typeof openSystemUpdateModal === 'function') openSystemUpdateModal(true);
        }
    });
}

function showOnboardingStep(step) {
    if (!firstLoginOnboarding) return;
    firstLoginOnboarding.style.display = 'flex';
    if (onboardingStep1) onboardingStep1.style.display = step === 1 ? 'block' : 'none';
    if (onboardingStep2) onboardingStep2.style.display = step === 2 ? 'block' : 'none';
    if (onboardingStep3) onboardingStep3.style.display = step === 3 ? 'block' : 'none';
    firstLoginOnboarding.scrollTop = 0;
}

function showAdminSetupError(msg) {
    if (!adminSetupError) return;
    if (!msg) {
        adminSetupError.style.display = 'none';
        adminSetupError.textContent = '';
    } else {
        adminSetupError.textContent = msg;
        adminSetupError.style.display = 'block';
    }
}

let _avatarRenderNonce = 0;

function computeAvatarInitials(userObj) {
    const u = userObj || {};
    const fn = String(u.firstName || '').trim();
    const ln = String(u.lastName || '').trim();
    if (fn || ln) return ((fn[0] || '') + (ln[0] || '')).toUpperCase() || 'U';
    const vn = String(u.profileName || u.view_username || u.save_username || 'U').trim();
    return vn.slice(0, 2).toUpperCase() || 'U';
}

function applyAvatarUrlToPair(imgId, initId, url, initials) {
    const imgEl = document.getElementById(imgId);
    const initEl = document.getElementById(initId);
    if (initEl) initEl.textContent = initials;
    if (!imgEl) {
        if (initEl) initEl.style.display = 'inline-block';
        return;
    }
    if (!url) {
        imgEl.style.display = 'none';
        imgEl.removeAttribute('src');
        if (initEl) initEl.style.display = 'inline-block';
        return;
    }
    imgEl.onload = () => {
        imgEl.style.display = 'block';
        if (initEl) initEl.style.display = 'none';
    };
    imgEl.onerror = () => {
        imgEl.style.display = 'none';
        if (initEl) initEl.style.display = 'inline-block';
    };
    imgEl.src = url;
    if (imgEl.complete && imgEl.naturalWidth > 0) {
        imgEl.style.display = 'block';
        if (initEl) initEl.style.display = 'none';
    }
}

window.updateCurrentUserProfileVisuals = async function(userObj) {
    const u = userObj || currentUser;
    if (!u) return;
    const nonce = ++_avatarRenderNonce;
    const initials = computeAvatarInitials(u);
    const displayName = u.view_username || u.profileName || u.save_username || 'Nutzer';
    const profileDisplay = document.getElementById('profileUsernameDisplay');
    if (profileDisplay) profileDisplay.textContent = displayName;

    let rawPic = String(u.profilePicUrl || '').trim();
    if (!rawPic || rawPic === 'default' || rawPic === 'default_group') rawPic = '';

    // Synchroner Vorab-Zustand (Initialen oder direktes Bild)
    let previewUrl = '';
    if (rawPic && !rawPic.startsWith('fkblob://')) {
        const ver = Number(u.photoUpdatedAt || u.updatedAt || 0);
        previewUrl = /^https?:/i.test(rawPic) && ver > 0 && !/[?&]v=/.test(rawPic)
            ? rawPic + (rawPic.includes('?') ? '&v=' : '?v=') + ver
            : rawPic;
    }
    applyAvatarUrlToPair('profileImage', 'profileTriggerInitials', previewUrl, initials);
    applyAvatarUrlToPair('profileMenuImage', 'profileMenuInitials', previewUrl, initials);

    // Fallback: Kategorie-Profilbild / Admin-Konto / verknüpftes Mitgliederprofil nachladen
    if (!rawPic && window.FKCloud) {
        const cats = Array.isArray(u.categories)
            ? u.categories.map(c => String(c || '').trim().toLowerCase()).filter(c => c && c !== 'keine')
            : [];
        const backupSet = new Set(Array.isArray(u.backupCategories) ? u.backupCategories.map(c => String(c || '').trim().toLowerCase()) : []);
        const primaryCats = cats.filter(c => !backupSet.has(c));
        const lookupKeys = primaryCats.length ? primaryCats : (u.isAdmin ? ['admin'] : cats);
        for (const catKey of lookupKeys) {
            if (typeof window.FKCloud.getCentralProfile === 'function') {
                const central = await window.FKCloud.getCentralProfile(catKey).catch(() => null);
                const cPic = central && central.profilePicUrl ? String(central.profilePicUrl).trim() : '';
                if (cPic && cPic !== 'default') {
                    rawPic = cPic;
                    break;
                }
            }
        }
        if (!rawPic && Array.isArray(ALL_MEMBERS) && ALL_MEMBERS.length) {
            const matchMember = ALL_MEMBERS.find(m =>
                (u.createdByInitialUid && m.uid === u.createdByInitialUid) ||
                (u.save_username && m.save_username === String(u.save_username).toLowerCase())
            );
            const mPic = matchMember && matchMember.profilePicUrl ? String(matchMember.profilePicUrl).trim() : '';
            if (mPic && mPic !== 'default') rawPic = mPic;
        }
    }

    if (nonce !== _avatarRenderNonce || !rawPic) return;

    let finalUrl = rawPic;
    if (rawPic.startsWith('fkblob://') && window.FKCloud && typeof window.FKCloud.resolveMediaRef === 'function') {
        finalUrl = (await window.FKCloud.resolveMediaRef(rawPic).catch(() => '')) || '';
    } else {
        const ver = Number(u.photoUpdatedAt || u.updatedAt || 0);
        if (/^https?:/i.test(rawPic) && ver > 0 && !/[?&]v=/.test(rawPic)) {
            finalUrl = rawPic + (rawPic.includes('?') ? '&v=' : '?v=') + ver;
        }
    }

    if (nonce !== _avatarRenderNonce || !finalUrl) return;
    applyAvatarUrlToPair('profileImage', 'profileTriggerInitials', finalUrl, initials);
    applyAvatarUrlToPair('profileMenuImage', 'profileMenuInitials', finalUrl, initials);
};

function enterWebToolDashboard(userObj, loginInputUser) {
    currentUser = userObj;
    if (stayLoggedInToggle && stayLoggedInToggle.checked) {
        localStorage.setItem('stayLoggedInUser', loginInputUser || userObj.view_username || '');
    }

    setPasswordVisible(false);
    if (firstLoginOnboarding) firstLoginOnboarding.style.display = 'none';
    loginArea.style.display = 'none';
    homeScreen.style.display = 'block';
    openProfile.style.display = 'flex';
    window.updateCurrentUserProfileVisuals(userObj);

    showView('home');
    initStudios();
    startCloudSubscriptions();
    if (window.FKCloud && typeof window.FKCloud.setKundenserviceOnline === 'function') {
        window.FKCloud.setKundenserviceOnline(true);
    }
    if (window.FKCloud && typeof window.FKCloud.setActiveAdminId === 'function' && userObj && (userObj.uid || userObj.id || userObj.docId)) {
        window.FKCloud.setActiveAdminId(userObj.uid || userObj.id || userObj.docId);
    }
    if (window.FKCloud && typeof window.FKCloud.startEmailOutboxAutoDispatcher === 'function') {
        window.FKCloud.startEmailOutboxAutoDispatcher();
    }
    if (window.FKStudioExtensions && typeof window.FKStudioExtensions.startGlobalListeners === 'function') {
        window.FKStudioExtensions.startGlobalListeners({ currentUser: userObj });
    }
    if (window.FKAccessControl && typeof window.FKAccessControl.startRealtimeSubscriptions === 'function') {
        window.FKAccessControl.startRealtimeSubscriptions();
        if (!window._fkAcDashBound && typeof window.FKAccessControl.onStateChange === 'function') {
            window._fkAcDashBound = true;
            window.FKAccessControl.onStateChange(() => {
                if (activePlatform === null && homeScreen && homeScreen.style.display !== 'none') {
                    renderHomeStartScreen();
                }
            });
        }
    }
    if (window.FKTicketBotHub && typeof window.FKTicketBotHub.startListeners === 'function') {
        window.FKTicketBotHub.startListeners();
    }
    if (window.FKPayments && typeof window.FKPayments.startListeners === 'function') {
        window.FKPayments.startListeners();
    }
    if (window.FKVoicemail && typeof window.FKVoicemail.startListeners === 'function') {
        window.FKVoicemail.startListeners();
    }
    if (window.FKBrandHub && typeof window.FKBrandHub.startListeners === 'function') {
        window.FKBrandHub.startListeners();
    }
    if (window.FKMapApiSettings && typeof window.FKMapApiSettings.startListener === 'function') {
        window.FKMapApiSettings.startListener();
    }
}

// View-Eye Buttons im Admin-Einrichtungsformular
document.querySelectorAll('[data-toggle-pw]').forEach(btn => {
    btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-pw');
        const input = document.getElementById(targetId);
        if (!input) return;
        const makeVisible = input.type === 'password';
        input.type = makeVisible ? 'text' : 'password';
        const openIcon = btn.querySelector('.eye-open');
        const closedIcon = btn.querySelector('.eye-closed');
        if (openIcon) openIcon.style.display = makeVisible ? 'none' : '';
        if (closedIcon) closedIcon.style.display = makeVisible ? '' : 'none';
        btn.setAttribute('aria-pressed', makeVisible ? 'true' : 'false');
        btn.setAttribute('aria-label', makeVisible ? 'Passwort verbergen' : 'Passwort anzeigen');
        btn.title = makeVisible ? 'Passwort verbergen' : 'Passwort anzeigen';
        input.focus();
    });
});

if (onboardingNextBtn) {
    onboardingNextBtn.addEventListener('click', () => {
        showAdminSetupError('');
        showOnboardingStep(2);
    });
}

if (onboardingBackBtn) {
    onboardingBackBtn.addEventListener('click', () => {
        showAdminSetupError('');
        showOnboardingStep(1);
    });
}

if (onboardingToLoginBtn) {
    onboardingToLoginBtn.addEventListener('click', () => {
        if (firstLoginOnboarding) firstLoginOnboarding.style.display = 'none';
        loginArea.style.display = 'flex';
        if (usernameInput && lastCreatedAdminUsername) {
            usernameInput.value = lastCreatedAdminUsername;
        }
        if (passwordInput) {
            passwordInput.value = '';
            setPasswordVisible(false);
            passwordInput.focus();
        }
    });
}

if (adminSetupForm) {
    ['adminFirstName', 'adminLastName'].forEach(fid => {
        const el = document.getElementById(fid);
        if (!el) return;
        el.addEventListener('input', () => {
            const cleaned = el.value.replace(/[^A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]/g, '');
            if (cleaned !== el.value) {
                el.value = cleaned;
                showAdminSetupError('Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten.');
            }
        });
    });

    adminSetupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showAdminSetupError('');

        const latinNameRe = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]+$/;
        const firstName = (document.getElementById('adminFirstName')?.value || '').trim();
        const lastName = (document.getElementById('adminLastName')?.value || '').trim();
        const email = (document.getElementById('adminEmail')?.value || '').trim();
        const phone = (document.getElementById('adminPhone')?.value || '').trim();
        const username = (document.getElementById('adminUsername')?.value || '').trim();
        const password = document.getElementById('adminPassword')?.value || '';
        const passwordConfirm = document.getElementById('adminPasswordConfirm')?.value || '';

        if (!firstName || !lastName || !email || !phone || !username || !password || !passwordConfirm) {
            showAdminSetupError('Bitte füllen Sie alle Pflichtfelder aus.');
            return;
        }
        if (!latinNameRe.test(firstName) || !latinNameRe.test(lastName)) {
            showAdminSetupError('Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten (keine Zahlen, Leer- oder Sonderzeichen).');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showAdminSetupError('Bitte geben Sie eine gültige E-Mail-Adresse ein.');
            return;
        }
        if (password.length < 6) {
            showAdminSetupError('Das Admin-Passwort muss mindestens 6 Zeichen lang sein.');
            return;
        }
        if (password !== passwordConfirm) {
            showAdminSetupError('Die eingegebenen Passwörter stimmen nicht überein.');
            return;
        }

        if (createAdminSubmitBtn) {
            createAdminSubmitBtn.disabled = true;
            createAdminSubmitBtn.textContent = 'Wird angelegt…';
        }

        try {
            const res = await window.FKCloud.createWebToolAdmin({
                firstName,
                lastName,
                email,
                phone,
                username,
                password,
                createdByInitialUid: pendingInitialOwner ? pendingInitialOwner.uid : '',
                createdByInitialUser: pendingInitialOwner ? pendingInitialOwner.view_username : ''
            });

            if (res.ok) {
                lastCreatedAdminUsername = username;
                pendingInitialOwner = null;
                localStorage.removeItem('stayLoggedInUser');
                adminSetupForm.reset();
                if (createdAdminNameDisplay) createdAdminNameDisplay.textContent = username;
                showOnboardingStep(3);
            } else if (res.reason === 'username_taken') {
                showAdminSetupError('Dieser Admin-Nutzername ist bereits vergeben. Bitte wählen Sie einen anderen.');
            } else if (res.reason === 'invalid_name_chars') {
                showAdminSetupError('Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten.');
            } else if (res.reason === 'personnel_number_taken') {
                showAdminSetupError('Diese Personalnummer ist bereits vergeben.');
            } else {
                showAdminSetupError('Bitte prüfen Sie Ihre Eingaben.');
            }
        } catch (err) {
            showAdminSetupError('Cloud-Fehler beim Anlegen des Admin-Kontos: ' + err.message);
        } finally {
            if (createAdminSubmitBtn) {
                createAdminSubmitBtn.disabled = false;
                createAdminSubmitBtn.textContent = 'Admin-Konto anlegen';
            }
        }
    });
}

async function performLogin() {
    const user = usernameInput.value.trim();
    const pw = passwordInput ? passwordInput.value : '';

    if (!user || !pw) {
        alert("Bitte Nutzername und Passwort eingeben.");
        return;
    }

    try {
        // Prüfen, ob bereits ein WebTool-Admin-Konto existiert (nur für das WebTool!)
        const hasAdmin = await window.FKCloud.hasWebToolAdmin();

        if (hasAdmin) {
            // Sobald ein Admin angelegt ist, ist der Login im WebTool AUSSCHLIESSLICH mit dem Admin-Konto möglich
            const adminResult = await window.FKCloud.loginWebToolAdmin(user, pw);
            if (adminResult.ok) {
                enterWebToolDashboard(adminResult.user, user);
            } else if (adminResult.reason === 'blocked') {
                alert("Login nicht möglich: Dieses WebTool-Konto wurde gesperrt. Bitte wenden Sie sich an einen Administrator.");
            } else if (adminResult.reason === 'wrong_password') {
                alert("Login fehlgeschlagen: Falsches Passwort.");
            } else {
                alert("Login nicht möglich: Für dieses WebTool wurde bereits ein Admin-Konto eingerichtet. Bitte melden Sie sich ausschließlich mit Ihren WebTool-Zugangsdaten an.");
            }
            return;
        }

        // Erster Login (noch kein WebTool-Admin vorhanden): mit bisherigen Zugangsdaten prüfen
        const result = await window.FKCloud.loginUser(user, pw);
        if (result.ok) {
            const cloudUser = result.user;
            const isAuthorized = isAuthorizedAdminUser(cloudUser);

            if (isAuthorized) {
                // Erster Login erkannt -> noch KEIN Dashboard anzeigen, sondern Onboarding zur Admin-Erstellung
                pendingInitialOwner = cloudUser;
                setPasswordVisible(false);
                if (passwordInput) passwordInput.value = '';
                loginArea.style.display = 'none';
                homeScreen.style.display = 'none';
                openProfile.style.display = 'none';

                // Kontaktdaten vorbefüllen, falls im Profil vorhanden
                const fnEl = document.getElementById('adminFirstName');
                const lnEl = document.getElementById('adminLastName');
                const emEl = document.getElementById('adminEmail');
                const phEl = document.getElementById('adminPhone');
                if (fnEl && !fnEl.value && cloudUser.firstName) fnEl.value = cloudUser.firstName;
                if (lnEl && !lnEl.value && cloudUser.lastName) lnEl.value = cloudUser.lastName;
                if (emEl && !emEl.value && cloudUser.email) emEl.value = cloudUser.email;
                if (phEl && !phEl.value && cloudUser.phone) phEl.value = cloudUser.phone;

                showAdminSetupError('');
                showOnboardingStep(1);
            } else {
                alert("Zugriff verweigert: Dieser Nutzer ist kein Administrator.");
            }
        } else {
            alert("Login fehlgeschlagen: " + (result.reason === 'blocked' ? "Dieses Konto wurde gesperrt." : (result.reason === 'not_found' ? "Nutzer nicht gefunden" : "Falsches Passwort")));
        }
    } catch (e) {
        alert("Cloud-Fehler: " + e.message);
    }
}

function parseEuroToNumber(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const s = String(val || '0').replace(/€/g, '').replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
}

function formatNumberToEuroStr(num) {
    const n = Number(num || 0);
    return n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

function mapCloudMembershipToContract(m) {
    return {
        docId: m.docId || m.id || m.name,
        name: m.name,
        baseContractName: m.baseContractName || null,
        monthly: formatNumberToEuroStr(m.price),
        starter: formatNumberToEuroStr(m.starterPackagePrice),
        term: String(m.minDuration != null ? m.minDuration : 12),
        leistungen: m.services || "• Inklusive Training",
        validFrom: m.validFrom || "01.01.2024",
        validTo: m.validUntil || "unbegrenzt",
        discountMonths: m.discountedMonthsCount ? String(m.discountedMonthsCount) : "",
        discountPrice: m.discountedPrice ? formatNumberToEuroStr(m.discountedPrice) : "",
        discountType: m.isDiscountAtStart === false ? "after" : "start",
        promotionName: m.promotionName || "",
        category: m.category || "Mitglieder",
        status: m.isActive === false ? "Inaktiv" : "Aktiv"
    };
}

async function syncContractToCloud(contractObj, oldDocId) {
    if (!window.FKCloud || typeof window.FKCloud.saveMembershipAdmin !== 'function') return null;
    const payload = {
        docId: contractObj.docId || contractObj.name,
        name: contractObj.name,
        price: parseEuroToNumber(contractObj.monthly),
        starterPackagePrice: parseEuroToNumber(contractObj.starter),
        minDuration: parseInt(contractObj.term, 10) || 0,
        services: contractObj.leistungen || "",
        validFrom: contractObj.validFrom || "",
        validUntil: (contractObj.validTo && contractObj.validTo !== 'unbegrenzt') ? contractObj.validTo : "",
        discountedMonthsCount: parseInt(contractObj.discountMonths, 10) || 0,
        discountedPrice: parseEuroToNumber(contractObj.discountPrice),
        isDiscountAtStart: contractObj.discountType !== 'after',
        promotionName: contractObj.promotionName || (contractObj.baseContractName ? contractObj.name : ""),
        baseContractName: contractObj.baseContractName || null,
        category: contractObj.category || "Mitglieder",
        isActive: contractObj.status !== "Inaktiv"
    };
    const saved = await window.FKCloud.saveMembershipAdmin(payload);
    if (saved && saved.docId) contractObj.docId = saved.docId;
    if (oldDocId && oldDocId !== contractObj.docId && typeof window.FKCloud.deleteMembershipAdmin === 'function') {
        try { await window.FKCloud.deleteMembershipAdmin(oldDocId); } catch (_) {}
    }
    return saved;
}

const cloudSyncMeta = {
    usersSyncedAt: 0,
    chatsSyncedAt: 0,
    requestsSyncedAt: 0,
    usersSource: 'Lokaler Cache',
    chatsSource: 'Lokaler Cache',
    requestsSource: 'Lokaler Cache'
};

function startCloudSubscriptions() {
    if (!window.FKCloud || !window.FKCloud.init()) return;

    // 1. Alle Mitglieder / Nutzer abonnieren
    window.FKCloud.subscribeAllUsers((users) => {
        cloudSyncMeta.usersSyncedAt = Date.now();
        cloudSyncMeta.usersSource = 'Cloud: users';
        ALL_MEMBERS = users.map(u => {
            const uname = u.view_username;
            if (Array.isArray(u.webtoolBookings)) MOCK_BOOKINGS[uname] = u.webtoolBookings;
            if (Array.isArray(u.webtoolPayments)) MOCK_PAYMENTS[uname] = u.webtoolPayments;
            return {
                ...u,
                username: uname,
                added: u.memberSince || "—",
                contract: u.contract || "Kein Vertrag",
                openPayments: formatNumberToEuroStr(u.openPayments || 0),
                studio: u.favStudio || "Bergheim",
                zip: u.zipCode || "",
                mobile: u.phoneMobile || "",
                phone: u.phoneLandline || "",
                birthday: u.birthDate || "",
                img: (u.profilePicUrl && u.profilePicUrl !== 'default') ? u.profilePicUrl : `https://i.pravatar.cc/150?u=${u.uid}`,
                termStatus: u.isMember ? 'Aktiv' : (u.isGuest ? 'Gast' : 'Interessent'),
                lastCheckIn: u.lastCheckIn ? window.FKCloud.formatDateTime(u.lastCheckIn) : "—"
            };
        });

        // Mitarbeiter automatisch aus Cloud-Nutzern mit Staff-Rolle ableiten (falls vorhanden)
        const staffLabels = ["Trainer", "Studioleitung", "Admin", "Arbeit"];
        const cloudStaff = ALL_MEMBERS.filter(u =>
            u.isAdmin ||
            staffLabels.includes(u.userLabel) ||
            (Array.isArray(u.statusList) && u.statusList.some(s => staffLabels.includes(s)))
        );
        if (cloudStaff.length > 0) {
            ALL_EMPLOYEES = cloudStaff.map(u => ({
                uid: u.uid,
                name: u.username,
                img: u.img,
                present: !!u.isOnline || !!u.currentStudio,
                studio: u.currentStudio || u.studio || "Bergheim"
            }));
        }

        if (currentUser && typeof window.updateCurrentUserProfileVisuals === 'function') {
            window.updateCurrentUserProfileVisuals(currentUser);
        }

        refreshActiveViews();
    });

    // 1b. Aktuelles WebTool-Konto live beobachten (Profilbild, Sperre oder Löschung sofort widerspiegeln)
    if (currentUser && currentUser.isWebToolAdmin && currentUser.docId && typeof window.FKCloud.subscribeWebToolAdminById === 'function') {
        window.FKCloud.subscribeWebToolAdminById(
            currentUser.docId,
            freshAdmin => {
                if (!currentUser || !freshAdmin) return;
                if (freshAdmin.isBlocked) {
                    alert("Dein WebTool-Konto wurde gesperrt. Du wirst abgemeldet.");
                    if (logoutBtn) logoutBtn.click();
                    return;
                }
                currentUser = Object.assign({}, currentUser, freshAdmin);
                window.updateCurrentUserProfileVisuals(currentUser);
            },
            () => {
                alert("Dein WebTool-Konto wurde gelöscht. Du wirst zum Login zurückgeführt.");
                if (logoutBtn) logoutBtn.click();
            }
        );
    }

    // 2. Service Chats abonnieren
    if (currentUser) {
        window.FKCloud.subscribeDirectChats(currentUser.uid, (chats) => {
            cloudSyncMeta.chatsSyncedAt = Date.now();
            cloudSyncMeta.chatsSource = 'Cloud: chats';
            ALL_CHATS = chats.map(c => ({
                id: c.id,
                username: c.title,
                targetUid: c.targetUid,
                targetUser: c.targetUser,
                lastMessage: c.lastMessage,
                time: c.lastTime,
                studio: c.targetUser?.favStudio || "Unbekannt",
                unread: Number(c.unread || 0),
                status: c.unread > 0 ? "open" : "closed",
                created: window.FKCloud.formatTimeShort(c.timestamp),
                messageCount: "?"
            }));
            refreshActiveViews();
        });
    }

    // 3. Verträge / Mitgliedschaften live aus Firestore ("memberships") abonnieren
    if (typeof window.FKCloud.subscribeMembershipsAdmin === 'function') {
        window.FKCloud.subscribeMembershipsAdmin((cloudMemberships) => {
            if (Array.isArray(cloudMemberships) && cloudMemberships.length > 0) {
                ALL_CONTRACTS = cloudMemberships.map(mapCloudMembershipToContract);
                saveData();
                refreshActiveViews();
            }
        });
    }

    // 4. Studios live aus Firestore ("studios") abonnieren
    if (typeof window.FKCloud.subscribeStudios === 'function') {
        studiosSyncMeta.loading = true;
        window.FKCloud.subscribeStudios((studioMap, meta) => {
            const list = Object.values(studioMap || {})
                .filter(s => s && s.name)
                .map(s => {
                    const parsed = (!s.street && !s.houseNumber && !s.zipCode && !s.city && s.address)
                        ? parseStudioAddressParts(s.address)
                        : null;
                    const street = String(s.street || (parsed && parsed.street) || '').trim();
                    const houseNumber = String(s.houseNumber || (parsed && parsed.houseNo) || '').trim();
                    const zipCode = String(s.zipCode || (parsed && parsed.zip) || '').trim();
                    const city = String(s.city || (parsed && parsed.city) || '').trim();
                    const composed = [[street, houseNumber].filter(Boolean).join(' ').trim(), [zipCode, city].filter(Boolean).join(' ').trim()].filter(Boolean).join(', ');
                    return {
                        docId: String(s.docId || s.name),
                        name: String(s.name),
                        street,
                        houseNumber,
                        zipCode,
                        city,
                        address: composed || String(s.address || ''),
                        phone: String(s.phone || ''),
                        website: String(s.website || ''),
                        occupancy: String(s.occupancy || 'gut besucht'),
                        openingHours: String(s.openingHours || ''),
                        latitude: Number(s.latitude != null ? s.latitude : (s.lat || 0)) || 0,
                        longitude: Number(s.longitude != null ? s.longitude : (s.lng || 0)) || 0,
                        reviewUrl: String(s.reviewUrl || ''),
                        googleMapsUrl: String(s.googleMapsUrl || ''),
                        bannerImageUrl: String(s.bannerImageUrl || ''),
                        lastUpdate: Number(s.lastUpdate || 0)
                    };
                })
                .sort((a, b) => a.name.localeCompare(b.name, 'de'));
            CLOUD_STUDIOS = list;
            window.CLOUD_STUDIOS = list;
            STUDIOS = list.map(s => s.name);
            studiosSyncMeta = {
                source: (meta && meta.source) || 'Cloud (studios)',
                syncedAt: (meta && meta.syncedAt) || Date.now(),
                loading: false,
                error: ''
            };
            refreshActiveViews();
        }, (err) => {
            studiosSyncMeta = {
                source: 'Cloud (studios)',
                syncedAt: studiosSyncMeta.syncedAt,
                loading: false,
                error: (err && err.message) ? err.message : String(err || 'Studios-Listener fehlgeschlagen')
            };
            refreshActiveViews();
        });
    }

    // 5. Kurse live aus Firestore ("courses") abonnieren
    if (typeof window.FKCloud.subscribeCourses === 'function') {
        window.FKCloud.subscribeCourses(currentUser ? currentUser.uid : "", (cloudCourses) => {
            if (Array.isArray(cloudCourses) && cloudCourses.length > 0) {
                ALL_COURSES = cloudCourses.map(c => ({
                    id: c.id,
                    name: c.title || "Kurs",
                    time: c.time || "—",
                    duration: c.duration || "60 min",
                    instructor: c.trainer || "Trainer",
                    studio: c.studio || "Alle Studios",
                    participants: Number(c.participantsCount || 0),
                    maxParticipants: Number(c.maxParticipants || 20)
                }));
                try { localStorage.setItem('ALL_COURSES', JSON.stringify(ALL_COURSES)); } catch (_) {}
                refreshActiveViews();
            }
        });
    }

    // 6. Service-Anfragen live aus Firestore ("service_requests") abonnieren
    if (typeof window.FKCloud.subscribeServiceRequests === 'function') {
        window.FKCloud.subscribeServiceRequests((cloudReqs) => {
            cloudSyncMeta.requestsSyncedAt = Date.now();
            cloudSyncMeta.requestsSource = 'Cloud: service_requests';
            if (Array.isArray(cloudReqs) && cloudReqs.length > 0) {
                ALL_SERVICE_REQUESTS = cloudReqs;
                saveData();
            }
            refreshActiveViews();
        });
    }

    // 7. Bankverbindung aus Firestore ("webtool_config/bank_details") laden
    if (typeof window.FKCloud.getBankDetails === 'function') {
        window.FKCloud.getBankDetails().then((cloudBank) => {
            if (cloudBank) {
                ADMIN_BANK_DETAILS = {
                    accountHolder: cloudBank.accountHolder || "",
                    iban: cloudBank.iban || "",
                    bic: cloudBank.bic || "",
                    bankName: cloudBank.bankName || ""
                };
                saveData();
                refreshActiveViews();
            }
        }).catch(() => {});
    }
}

function refreshActiveViews() {
    if (activePlatform === null && homeScreen && homeScreen.style.display !== 'none') {
        renderHomeStartScreen();
        return;
    }
    const activeView = document.querySelector('.right-menu-item.active')?.getAttribute('data-target');
    if (activeView === 'dashboard') renderDashboard();
    if (activeView === 'daten') renderDataSummary();
    if (activeView === 'vertraege') renderContractManagement();
    if (activeView === 'bankverbindung') renderBankDetails();
    if (activeView === 'studios') renderStudiosManagement();
}

loginBtn.addEventListener('click', performLogin);

usernameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') performLogin();
});

if (passwordInput) {
    passwordInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') performLogin();
    });
}

// Stay Logged In Toggle
if (stayLoggedInToggle) {
    stayLoggedInToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
            const user = (currentUser && currentUser.view_username) || usernameInput.value.trim();
            if (user) {
                localStorage.setItem('stayLoggedInUser', user);
            }
        } else {
            localStorage.removeItem('stayLoggedInUser');
        }
    });
}

// 4: Abmelden Logik
logoutBtn.addEventListener('click', () => {
    if (window.FKCloud && typeof window.FKCloud.setKundenserviceOnline === 'function') {
        window.FKCloud.setKundenserviceOnline(false);
    }
    if (window.FKCloud && typeof window.FKCloud.stopEmailOutboxAutoDispatcher === 'function') {
        window.FKCloud.stopEmailOutboxAutoDispatcher();
    }
    if (window.FKStudioExtensions && typeof window.FKStudioExtensions.stopGlobalListeners === 'function') {
        window.FKStudioExtensions.stopGlobalListeners();
    }
    if (window.FKAccessControl && typeof window.FKAccessControl.stopRealtimeSubscriptions === 'function') {
        window.FKAccessControl.stopRealtimeSubscriptions();
    }
    if (window.FKTicketBotHub && typeof window.FKTicketBotHub.stopListeners === 'function') {
        window.FKTicketBotHub.stopListeners();
    }
    if (window.FKPayments && typeof window.FKPayments.stopListeners === 'function') {
        window.FKPayments.stopListeners();
    }
    localStorage.removeItem('stayLoggedInUser');
    currentUser = null;
    pendingInitialOwner = null;
    activePlatform = null;
    updateRightMenuForPlatform(null);
    homeScreen.style.display = 'none';
    if (firstLoginOnboarding) firstLoginOnboarding.style.display = 'none';
    openProfile.style.display = 'none';
    loginArea.style.display = 'flex';
    profileMenu.classList.remove('active');
    document.getElementById('studioSubNav').style.display = 'none';
    document.body.classList.remove('has-sub-nav');

    usernameInput.value = '';
    if (passwordInput) passwordInput.value = '';
    setPasswordVisible(false);
    if (stayLoggedInToggle) stayLoggedInToggle.checked = false;
});

// 5: Homescreen Navigation & Neuer Startscreen (Home)
const placeholderText = document.getElementById('mainContentPlaceholder');
const studioSubNav = document.getElementById('studioSubNav');
const rightMenuEl = document.getElementById('rightMenu');
const brandLogoHome = document.getElementById('brandLogoHome');

let activePlatform = null; // null = Home Startscreen | 'mein-studio' | 'anwendungen' | 'inhalte' | 'nutzer' | 'studios'

const PLATFORM_LABELS = {
    'mein-studio': 'Mein Fitnessstudio',
    anwendungen: 'Anwendungen Übersicht',
    inhalte: 'Inhalte',
    nutzer: 'Nutzer verwalten',
    studios: 'Studio verwalten',
    einstellungen: 'Einstellungen'
};

function normalizePlatformKey(platform) {
    if (platform === 'mein-studio' || platform === 'anwendungen-mein-studio') return { platform: 'mein-studio', defaultTarget: 'anwendungen-mein-studio' };
    if (platform === 'einstellungen' || platform === 'einstellungen-karten-api') return { platform: 'einstellungen', defaultTarget: 'einstellungen-karten-api' };
    if (platform === 'webapp') return { platform: 'anwendungen', defaultTarget: 'anwendungen-webapp' };
    if (platform === 'android') return { platform: 'anwendungen', defaultTarget: 'android-daten' };
    if (platform === 'ios') return { platform: 'anwendungen', defaultTarget: 'anwendungen-ios' };
    if (platform === 'webseite') return { platform: 'anwendungen', defaultTarget: 'webseite-daten' };
    if (platform === 'anwendungen') return { platform: 'anwendungen', defaultTarget: 'anwendungen-uebersicht' };
    if (platform === 'studios') return { platform: 'studios', defaultTarget: 'studios' };
    if (platform === 'inhalte') return { platform: 'inhalte', defaultTarget: 'inhalte-daten' };
    if (platform === 'nutzer') return { platform: 'nutzer', defaultTarget: 'nutzer-uebersicht' };
    return { platform: platform || 'anwendungen', defaultTarget: 'anwendungen-uebersicht' };
}

if (brandLogoHome) {
    brandLogoHome.addEventListener('click', () => {
        if (currentUser && homeScreen && homeScreen.style.display !== 'none') {
            showView('home');
        }
    });
}

function formatBerlinTimestamp(ts) {
    if (!ts) return 'Noch nicht geladen';
    try {
        const d = new Date(Number(ts));
        if (isNaN(d.getTime())) return 'Noch nicht geladen';
        return d.toLocaleString('de-DE', {
            timeZone: 'Europe/Berlin',
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        }) + ' Uhr';
    } catch (_) {
        return 'Noch nicht geladen';
    }
}

function escapeHomeHtml(v) {
    return String(v == null ? '' : v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function updateRightMenuForPlatform(platform) {
    if (!rightMenuEl) return;
    if (!platform) {
        const bd = (window.FKBrandHub && typeof window.FKBrandHub.getBrandDisplay === 'function')
            ? window.FKBrandHub.getBrandDisplay()
            : { fullLegalName: 'FitnessKind', shortName: 'FitnessKind', mediaCount: 0, missingLegalCount: 0 };
        const missingTotal = (window.FKBrandHub && typeof window.FKBrandHub.getMissingChecklist === 'function')
            ? window.FKBrandHub.getMissingChecklist().length : 0;
        const brandWarn = bd.missingLegalCount > 0 ? ` · Fehlt: ${bd.missingLegalCount} Rechtstext(e)` : '';
        const mapSt = (window.FKMapApiSettings && typeof window.FKMapApiSettings.getStatusSummary === 'function')
            ? window.FKMapApiSettings.getStatusSummary()
            : { active: false, configured: false };
        const mapBadgeText = mapSt.active ? '' : '!';
        const mapSubText = mapSt.active
            ? 'Karten & API (CARTO aktiv)'
            : 'Karten & API (Schlüssel einrichten)';
        // Eigener Reiter „Mein Fitnessstudio“ direkt ueber „Anwendungen Übersicht“ + Einstellungen -> Karten & API
        rightMenuEl.innerHTML = `
            <div class="right-menu-header">
                <div class="right-menu-platform-label">Startscreen · Bereiche</div>
            </div>
            <div class="right-menu-divider" style="height:2px;background:#9ca3af;margin:6px 14px;border-radius:1px;"></div>
            <div style="padding:4px 10px 12px;display:flex;flex-direction:column;gap:4px;">
                <button type="button" class="rm-home-tab" data-home-platform="mein-studio">
                    <span class="rm-home-tab-title" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                        <span>Mein Fitnessstudio</span>
                        <span id="rmBrandMissingBadge" style="display:${missingTotal > 0 ? 'inline-flex' : 'none'};align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;">${missingTotal}</span>
                    </span>
                    <span class="rm-home-tab-sub" id="rmBrandTabSub">${escapeHomeHtml(bd.fullLegalName)} · ${Number(bd.mediaCount || 0)} Medien${escapeHomeHtml(brandWarn)}</span>
                </button>
                <button type="button" class="rm-home-tab" data-home-platform="anwendungen">
                    <span class="rm-home-tab-title">Anwendungen Übersicht</span>
                    <span class="rm-home-tab-sub">Web App, Android, iOS &amp; Webseite</span>
                </button>
                <button type="button" class="rm-home-tab" data-home-platform="inhalte">
                    <span class="rm-home-tab-title">Inhalte</span>
                    <span class="rm-home-tab-sub">Banner, News, Kurse, Preise &amp; Briefkopf (PDF)</span>
                </button>
                <button type="button" class="rm-home-tab" data-home-platform="nutzer">
                    <span class="rm-home-tab-title">Nutzer verwalten</span>
                    <span class="rm-home-tab-sub">Übersicht, Warnungen, Ticket Management &amp; Nutzer</span>
                </button>
                <button type="button" class="rm-home-tab" data-home-platform="studios">
                    <span class="rm-home-tab-title">Studio verwalten</span>
                    <span class="rm-home-tab-sub">Studios, Dashboard Themen, RFID &amp; Bezahlung</span>
                </button>
                <button type="button" class="rm-home-tab" data-home-platform="einstellungen">
                    <span class="rm-home-tab-title" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                        <span>Einstellungen</span>
                        <span id="rmMapApiWarnBadge" style="display:${mapBadgeText ? 'inline-flex' : 'none'};align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;">${mapBadgeText}</span>
                    </span>
                    <span class="rm-home-tab-sub">${escapeHomeHtml(mapSubText)}</span>
                </button>
            </div>
        `;
        rightMenuEl.querySelectorAll('[data-home-platform]').forEach(btn => {
            btn.addEventListener('click', () => {
                const p = btn.getAttribute('data-home-platform');
                if (p) selectPlatform(p);
            });
        });
        return;
    }

    const resolvedPlatform = normalizePlatformKey(platform).platform;
    const label = PLATFORM_LABELS[resolvedPlatform] || resolvedPlatform;
    const greyDivider = '<div class="right-menu-divider" style="height:2px;background:#9ca3af;margin:6px 14px;border-radius:1px;"></div>';
    let itemsHtml = '';
    if (resolvedPlatform === 'einstellungen') {
        itemsHtml = `
            ${greyDivider}
            <div class="right-menu-item active" data-target="einstellungen-karten-api">Karten &amp; API</div>
            ${greyDivider}
            <div class="right-menu-item" data-target="anwendungen-mein-studio">Mein Fitnessstudio</div>
            <div class="right-menu-item" data-target="studios">Studios</div>
        `;
    } else if (resolvedPlatform === 'mein-studio') {
        const bd = (window.FKBrandHub && typeof window.FKBrandHub.getBrandDisplay === 'function')
            ? window.FKBrandHub.getBrandDisplay()
            : { fullLegalName: 'FitnessKind', shortName: 'FitnessKind', mediaCount: 0, syncedAt: 0 };
        itemsHtml = `
            ${greyDivider}
            <div class="right-menu-item active" data-target="anwendungen-mein-studio">Mein Fitnessstudio</div>
            <div style="padding:6px 14px 10px;font-size:11.5px;color:#64748b;line-height:1.4;">
                <div><strong>${escapeHomeHtml(bd.fullLegalName)}</strong></div>
                <div>Kurzname: ${escapeHomeHtml(bd.shortName)}</div>
                <div>Medien: ${Number(bd.mediaCount || 0)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(bd.syncedAt))}</div>
            </div>
            ${greyDivider}
            <div class="right-menu-item" data-target="einstellungen-karten-api">Einstellungen → Karten &amp; API</div>
            <div class="right-menu-item" data-target="inhalte-briefkopf">Briefkopf (PDF)</div>
            <div class="right-menu-item" data-target="anwendungen-uebersicht">Anwendungen Übersicht</div>
        `;
    } else if (resolvedPlatform === 'anwendungen') {
        itemsHtml = `
            ${greyDivider}
            <div class="right-menu-item" data-target="anwendungen-mein-studio">Mein Fitnessstudio</div>
            ${greyDivider}
            <div class="right-menu-item active" data-target="anwendungen-uebersicht">Übersicht</div>
            <div class="right-menu-item" data-target="anwendungen-webapp">Web App</div>
            <div class="right-menu-item" data-target="android-daten">Android App</div>
            <div class="right-menu-item is-sub" data-target="android-build">App Build-Editor</div>
            <div class="right-menu-item is-sub" data-target="android-cloud">Cloud-Status</div>
            <div class="right-menu-item" data-target="anwendungen-ios">iOS App</div>
            <div class="right-menu-item" data-target="webseite-daten">Webseite</div>
            <div class="right-menu-item is-sub" data-target="webseite-vorschau">Seiten Vorschau</div>
            <div class="right-menu-item is-sub" data-target="webseite-planer">Änderungen übernehmen</div>
        `;
    } else if (resolvedPlatform === 'inhalte') {
        itemsHtml = `
            <div class="right-menu-item active" data-target="inhalte-daten">Daten Zusammenfassung</div>
            <div class="right-menu-item" data-target="inhalte-editor">App &amp; WebApp Inhalte</div>
            <div class="right-menu-item" data-target="inhalte-webseite">Webseite Inhalte</div>
            <div class="right-menu-item" data-target="inhalte-briefkopf">Briefkopf (PDF)</div>
            <div class="right-menu-item" data-target="inhalte-cloud">Cloud-Status</div>
        `;
    } else if (resolvedPlatform === 'nutzer') {
        itemsHtml = `
            ${greyDivider}
            <div class="right-menu-item active" data-target="nutzer-uebersicht">Übersicht</div>
            <div class="right-menu-item" data-target="nutzer-warnungen">Warnungen <span id="umWarnBadge" style="display:none;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:12px;font-weight:700;margin-left:6px;"></span></div>
            ${greyDivider}
            <div class="right-menu-item" data-target="nutzer-tickets">Ticket Management <span id="umFollowUpRightBadge" style="display:none;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#dc2626;color:#fff;font-size:12px;font-weight:700;margin-left:6px;"></span></div>
            <div class="right-menu-item is-sub" data-target="nutzer-tickets">Alle Tickets</div>
            <div class="right-menu-item is-sub" data-target="nutzer-email">E-Mail</div>
            <div class="right-menu-item is-sub" data-target="nutzer-chat">Chat</div>
            <div class="right-menu-item is-sub" data-target="nutzer-whatsapp">WhatsApp</div>
            <div class="right-menu-item is-sub" data-target="nutzer-telegram">Telegram</div>
            <div class="right-menu-item is-sub" data-target="nutzer-anruf">Anrufbeantworter</div>
            <div class="right-menu-item is-sub" data-target="nutzer-wiedervorlagen">Wiedervorlagen</div>
            <div class="right-menu-item is-sub" data-target="nutzer-systemmails">System-Mails</div>
            <div class="right-menu-item is-sub" data-target="nutzer-bot">Bot &amp; Freigaben</div>
            <div class="right-menu-item is-sub" data-target="nutzer-umfragen">Umfragen</div>
            <div class="right-menu-item is-sub" data-target="nutzer-rueckrufe">Rückrufe</div>
            <div class="right-menu-item is-sub" data-target="nutzer-unzugeordnet">Unzugeordnet</div>
            <div class="right-menu-item is-sub" data-target="nutzer-archiv">Archiv</div>
            ${greyDivider}
            <div class="right-menu-item" data-target="nutzer-kunden">Nutzer</div>
            <div class="right-menu-item is-sub" data-target="nutzer-kunden">Kunden (Mitglieder, Interessenten, Gäste)</div>
            <div class="right-menu-item is-sub" data-target="nutzer-intern">Intern (Mitarbeiter &amp; Admins)</div>
        `;
    } else {
        itemsHtml = `
            <div class="right-menu-item active" data-target="studios">Studios</div>
            <div class="right-menu-item is-sub" data-target="studio-hinzufuegen">Studio hinzufügen</div>
            <div class="right-menu-item is-sub" data-target="dashboard">Dashboard Themen</div>
            <div class="right-menu-item is-sub" data-target="daten">Daten zusammenfassen</div>
            ${greyDivider}
            <div class="right-menu-item" data-target="zugangskontrolle">Zugangskontrolle &amp; RFID</div>
            <div class="right-menu-item" data-target="checkin-historie">Check-in Live-Historie</div>
            ${greyDivider}
            <div class="right-menu-item" data-target="bezahlung">Bezahlung &amp; Finanzen</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-uebersicht">Übersicht</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-anbieter">Zahlungsanbieter einrichten</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-vertraege">Verträge-Verwaltung</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-bankverbindungen">Bankverbindungen</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-sepa">SEPA-Lastschriften</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-rechnungen">Rechnungen</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-mahnwesen">Offene Posten &amp; Mahnwesen</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-kasse">Kasse &amp; manuelle Zahlungen</div>
            <div class="right-menu-item is-sub" data-target="bezahlung-berichte">Berichte &amp; Export</div>
        `;
    }

    rightMenuEl.innerHTML = `
        <div class="right-menu-header">
            <button type="button" class="right-menu-back" id="backToHomeHubBtn">← Startscreen</button>
            <div class="right-menu-platform-label">${label}</div>
        </div>
        ${itemsHtml}
    `;

    const backBtn = document.getElementById('backToHomeHubBtn');
    if (backBtn) {
        backBtn.addEventListener('click', () => showView('home'));
    }

    rightMenuEl.querySelectorAll('.right-menu-item').forEach(item => {
        item.addEventListener('click', () => {
            const target = item.getAttribute('data-target');
            if (target === 'studio-hinzufuegen') editingStudioDocId = null;
            showView(target);
        });
    });

    if (window.FKStudioExtensions && typeof window.FKStudioExtensions.updateGlobalReminderUi === 'function') {
        window.FKStudioExtensions.updateGlobalReminderUi();
    }
    if (window.FKUserManagement && typeof window.FKUserManagement.updateWarningBadge === 'function') {
        window.FKUserManagement.updateWarningBadge();
    }
}

window.selectPlatform = function(platform, initialTarget) {
    const resolved = normalizePlatformKey(platform);
    activePlatform = resolved.platform;
    updateRightMenuForPlatform(activePlatform);
    if (activePlatform === 'anwendungen') {
        syncWebseiteConfigFromCloud().finally(() => {
            if (activePlatform === 'anwendungen') {
                const activeTarget = document.querySelector('.right-menu-item.active')?.getAttribute('data-target');
                if (activeTarget === 'webseite-daten') renderWebseiteDataSummary();
                else if (activeTarget === 'anwendungen-uebersicht') renderApplicationsOverview();
            }
        });
    }
    showView(initialTarget || resolved.defaultTarget);
};

function renderHomeStartScreen() {
    const nowMs = Date.now();
    const cloudReady = !!(window.FKCloud && typeof window.FKCloud.isReady === 'function' && window.FKCloud.isReady());
    const acSummary = (window.FKAccessControl && typeof window.FKAccessControl.getDashboardSummary === 'function')
        ? window.FKAccessControl.getDashboardSummary(nowMs)
        : {
            turnstilesTotal: 0,
            turnstilesOnline: 0,
            turnstilesOffline: 0,
            turnstilesError: '',
            turnstilesSyncedAt: 0,
            turnstiles: [],
            checkInsTodayAllowed: 0,
            checkInsTodayDenied: 0,
            recentCheckIns: [],
            eventsError: '',
            eventsSyncedAt: 0
        };
    const followStats = (window.FKStudioExtensions && typeof window.FKStudioExtensions.getFollowUpStats === 'function')
        ? window.FKStudioExtensions.getFollowUpStats()
        : { due: 0, today: 0, later: 0, total: 0, source: 'Nicht geladen', syncedAt: 0, error: '' };
    const vmStats = (window.FKVoicemail && typeof window.FKVoicemail.getDashboardStats === 'function')
        ? window.FKVoicemail.getDashboardStats()
        : { newCalls: 0, missedCalls: 0, callbacksDue: 0, totalCalls: 0, onlineProviders: 0, statusLabel: 'Bereit, Live-Verbindung braucht Einrichtung', source: 'Cloud (voicemail_tickets)', syncedAt: 0, error: '' };
    const payStats = (window.FKPayments && typeof window.FKPayments.getDashboardStats === 'function')
        ? window.FKPayments.getDashboardStats()
        : { openCount: 0, openAmount: 0, failedCount: 0, activeProviders: 0, source: 'Cloud (payment_transactions)', syncedAt: 0, error: '' };
    const hasFinance = !!(window.FKCloud && typeof window.FKCloud.hasFinanceRight === 'function' && window.FKCloud.hasFinanceRight(currentUser));

    const totalCustomers = Array.isArray(ALL_MEMBERS) ? ALL_MEMBERS.length : 0;
    const activeMembers = Array.isArray(ALL_MEMBERS) ? ALL_MEMBERS.filter(m => m.isMember).length : 0;
    const activeChipCount = Array.isArray(ALL_MEMBERS)
        ? ALL_MEMBERS.filter(m => m.chipUid && String(m.chipStatus || 'active') !== 'blocked').length
        : 0;
    const openServiceCount = Array.isArray(ALL_SERVICE_REQUESTS)
        ? ALL_SERVICE_REQUESTS.filter(r => r.status !== 'Abgeschlossen').length
        : 0;
    const unreadChatCount = Array.isArray(ALL_CHATS)
        ? ALL_CHATS.filter(c => Number(c.unread || 0) > 0 || c.status === 'open').length
        : 0;

    const listenerErrors = [];
    if (acSummary.turnstilesError) listenerErrors.push(`Drehkreuze (access_turnstiles): ${acSummary.turnstilesError}`);
    if (acSummary.eventsError) listenerErrors.push(`Check-in-Historie (access_checkin_events): ${acSummary.eventsError}`);
    if (followStats.error) listenerErrors.push(`Wiedervorlagen (webtool_followups): ${followStats.error}`);
    if (vmStats.error) listenerErrors.push(`Anrufbeantworter (voicemail_tickets): ${vmStats.error}`);
    if (payStats.error) listenerErrors.push(`Bezahlung (payment_transactions): ${payStats.error}`);

    const turnstileList = (acSummary.turnstiles || []).slice(0, 8);

    placeholderText.innerHTML = `
        <div class="home-dash-wrap">
            <div class="home-dash-head">
                <div>
                    <h2>Startscreen Dashboard</h2>
                    <p class="home-dash-sub">Zentrale Live-Übersicht über Betrieb, Zugangskontrolle, Anrufbeantworter, Mitglieder und Aufgaben. Die 4 Hauptbereiche befinden sich rechts in den Reitern.</p>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span class="ac-cloud-pill ${cloudReady ? 'is-online' : 'is-offline'}">
                        ${cloudReady ? 'Cloud verbunden (fitnessapp-c2e81)' : 'Offline (lokaler Stand)'} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(nowMs))}
                    </span>
                    <button type="button" class="onboarding-btn-primary wt-preview-btn" data-dash-nav="studios:dashboard">Dashboard Themen (Studios)</button>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="homeDashRefreshBtn">Aktualisieren</button>
                </div>
            </div>

            ${listenerErrors.length ? `
                <div class="ac-err-banner" role="alert">
                    Listener-Fehler erkannt: ${escapeHomeHtml(listenerErrors.join(' | '))}
                </div>
            ` : ''}

            <div class="home-dash-kpi-grid">
                <button type="button" class="home-dash-kpi" data-dash-nav="studios:dashboard">
                    <span class="home-dash-kpi-lbl">Studios &amp; Daten zusammenfassen</span>
                    <span class="home-dash-kpi-val">${Array.isArray(CLOUD_STUDIOS) ? CLOUD_STUDIOS.length : 0}</span>
                    <span class="home-dash-kpi-meta">Live-Auswertung pro Studio oder gesamt</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(studiosSyncMeta.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(studiosSyncMeta.syncedAt))}</span>
                </button>

                <button type="button" class="home-dash-kpi" data-dash-nav="nutzer:nutzer-anruf">
                    <span class="home-dash-kpi-lbl">Anrufbeantworter &amp; Rückrufe</span>
                    <span class="home-dash-kpi-val" style="color:${(vmStats.newCalls + vmStats.callbacksDue) > 0 ? '#dc2626' : 'inherit'};">${vmStats.newCalls} neu</span>
                    <span class="home-dash-kpi-meta">Verpasst: ${vmStats.missedCalls} · Rückruf fällig: ${vmStats.callbacksDue} · ${escapeHomeHtml(vmStats.onlineProviders > 0 ? 'Online' : 'Einrichtung nötig')}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(vmStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(vmStats.syncedAt))}</span>
                </button>

                <button type="button" class="home-dash-kpi" data-dash-nav="studios:zugangskontrolle">
                    <span class="home-dash-kpi-lbl">Drehkreuze Online</span>
                    <span class="home-dash-kpi-val" style="color:${acSummary.turnstilesTotal > 0 && acSummary.turnstilesOnline === acSummary.turnstilesTotal ? '#15803d' : (acSummary.turnstilesOffline > 0 ? '#b91c1c' : 'inherit')};">${acSummary.turnstilesOnline} / ${acSummary.turnstilesTotal}</span>
                    <span class="home-dash-kpi-meta">Offline / Fehler: ${acSummary.turnstilesOffline} · nur echter Heartbeat</span>
                    <span class="home-dash-kpi-meta">Quelle: Cloud (access_turnstiles) · Stand: ${escapeHomeHtml(formatBerlinTimestamp(acSummary.turnstilesSyncedAt))}</span>
                </button>

                <button type="button" class="home-dash-kpi" data-dash-nav="nutzer:nutzer-kunden">
                    <span class="home-dash-kpi-lbl">Kunden &amp; Mitglieder</span>
                    <span class="home-dash-kpi-val">${totalCustomers}</span>
                    <span class="home-dash-kpi-meta">Mitglieder: ${activeMembers} · Aktive Backup-Chips: ${activeChipCount}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(cloudSyncMeta.usersSource)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(cloudSyncMeta.usersSyncedAt))}</span>
                </button>

                <button type="button" class="home-dash-kpi" data-dash-nav="nutzer:nutzer-wiedervorlagen">
                    <span class="home-dash-kpi-lbl">Fällige Wiedervorlagen</span>
                    <span class="home-dash-kpi-val" style="color:${Number(followStats.due || 0) > 0 ? '#dc2626' : 'inherit'};">${Number(followStats.due || 0)}</span>
                    <span class="home-dash-kpi-meta">Heute: ${Number(followStats.today || 0)} · Offen gesamt: ${Number(followStats.total || 0)}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(followStats.source || 'Cloud (webtool_followups)')} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(followStats.syncedAt))}</span>
                </button>

                ${hasFinance ? `
                <button type="button" class="home-dash-kpi" data-dash-nav="studios:bezahlung-mahnwesen">
                    <span class="home-dash-kpi-lbl">Offene Posten (Finanzen)</span>
                    <span class="home-dash-kpi-val" style="color:${payStats.openCount > 0 ? '#dc2626' : '#15803d'};">${payStats.openCount}</span>
                    <span class="home-dash-kpi-meta">Fehlgeschlagen: ${payStats.failedCount} · Anbieter aktiv: ${payStats.activeProviders}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(payStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(payStats.syncedAt))}</span>
                </button>
                ` : `
                <button type="button" class="home-dash-kpi" data-dash-nav="nutzer:nutzer-chat">
                    <span class="home-dash-kpi-lbl">Offene Service-Chats &amp; Anfragen</span>
                    <span class="home-dash-kpi-val">${unreadChatCount + openServiceCount}</span>
                    <span class="home-dash-kpi-meta">Chats: ${unreadChatCount} · Service-Anfragen: ${openServiceCount}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(cloudSyncMeta.chatsSource)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(cloudSyncMeta.chatsSyncedAt))}</span>
                </button>
                `}
            </div>

            <div class="home-dash-panels">
                <div class="home-dash-panel">
                    <div class="home-dash-panel-head">
                        <h3>Dashboard Themen &amp; Check-in Vorschau</h3>
                        <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-dash-nav="studios:checkin-historie">Check-in Tabelle öffnen</button>
                    </div>
                    <div class="home-dash-kpi-meta" style="margin-bottom:10px;">
                        Die Check-in Live-Historie ist als visuelle Tabellen-Vorbereitung bereit (ohne Cloud-Anbindung). Studio-Auswertungen liegen zentral unter „Studio verwalten &rarr; Studios &rarr; Dashboard Themen“.
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="onboarding-btn-primary wt-preview-btn" data-dash-nav="studios:daten">Daten zusammenfassen</button>
                        <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-dash-nav="studios:bezahlung-anbieter">Bezahlungstool einrichten</button>
                        <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-dash-nav="anwendungen:anwendungen-mein-studio">Mein Fitnessstudio</button>
                    </div>
                </div>

                <div class="home-dash-panel">
                    <div class="home-dash-panel-head">
                        <h3>Drehkreuz- &amp; RFID-Status</h3>
                        <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-dash-nav="studios:zugangskontrolle">Zugangskontrolle öffnen</button>
                    </div>
                    <div class="home-dash-kpi-meta" style="margin-bottom:10px;">
                        Quelle: Cloud (access_turnstiles) · Aktualisiert: ${escapeHomeHtml(formatBerlinTimestamp(acSummary.turnstilesSyncedAt))}
                    </div>
                    ${turnstileList.length ? `
                        <div class="table-scroll-wrapper">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Drehkreuz / Studio</th>
                                        <th>Status</th>
                                        <th>Letzter Heartbeat</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${turnstileList.map(ts => {
                                        const st = (window.FKCloud && typeof window.FKCloud.evaluateTurnstileOnline === 'function')
                                            ? window.FKCloud.evaluateTurnstileOnline(ts, nowMs)
                                            : { online: false, status: 'offline', label: 'Offline' };
                                        const isOn = !!st.online;
                                        return `
                                            <tr>
                                                <td><strong>${escapeHomeHtml(ts.name || 'Drehkreuz')}</strong><br><small style="opacity:.75;">${escapeHomeHtml(ts.studio || '—')} · ${escapeHomeHtml(ts.vendorLabel || ts.vendorId || 'RFID')}</small></td>
                                                <td><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${isOn ? '#dcfce7' : '#fee2e2'};color:${isOn ? '#15803d' : '#b91c1c'};">${isOn ? 'ONLINE' : (st.status === 'error' ? 'FEHLER' : 'OFFLINE')}</span></td>
                                                <td style="font-size:12px;">${ts.lastHeartbeatAt ? escapeHomeHtml(formatBerlinTimestamp(ts.lastHeartbeatAt)) : 'Noch kein Heartbeat'}</td>
                                            </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : `
                        <div style="padding:14px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb;font-size:13px;color:#4b5563;">
                            Noch kein RFID-Leser oder Drehkreuz eingerichtet. Im Bereich „Studio verwalten &rarr; Zugangskontrolle &amp; RFID“ können Systeme aller Hersteller eingerichtet und getestet werden.
                        </div>
                    `}
                </div>
            </div>
        </div>
    `;

    placeholderText.querySelectorAll('[data-dash-nav]').forEach(el => {
        el.addEventListener('click', () => {
            const raw = el.getAttribute('data-dash-nav') || '';
            const parts = raw.split(':');
            if (parts.length === 2) {
                selectPlatform(parts[0], parts[1]);
            }
        });
    });

    const refBtn = document.getElementById('homeDashRefreshBtn');
    if (refBtn) {
        refBtn.addEventListener('click', () => renderHomeStartScreen());
    }
}

function renderApplicationsOverview() {
    const cloudReady = !!(window.FKCloud && window.FKCloud.isReady && window.FKCloud.isReady());
    const webCfg = getLocalWebseiteConfig();
    const totalLinks = webCfg.footerCategories.reduce((sum, c) => sum + (Array.isArray(c.items) ? c.items.length : 0), 0);
    const brandInfo = (window.FKBrandHub && typeof window.FKBrandHub.getBrandDisplay === 'function')
        ? window.FKBrandHub.getBrandDisplay()
        : { shortName: 'FitnessKind', fullLegalName: 'FitnessKind', mediaCount: 0, primaryMediaUrl: '', source: 'Standard', syncedAt: 0 };

    placeholderText.innerHTML = `
        <div class="webseite-view ac-summary-view">
            <div class="ac-hero-head">
                <div>
                    <h2>Anwendungen Übersicht</h2>
                    <p class="webseite-subtitle">Zentrale Studio-Identität („Mein Fitnessstudio“) und alle digitalen Anwendungen: Web App, Android App, iOS App und Webseite.</p>
                </div>
                <div class="ac-head-actions">
                    <span class="ac-cloud-pill ${cloudReady ? 'is-online' : 'is-offline'}">
                        ${cloudReady ? 'Cloud verbunden (fitnessapp-c2e81)' : 'Offline (lokaler Cache)'}
                    </span>
                </div>
            </div>

            <div style="margin:12px 0 18px;padding:18px 20px;border-radius:14px;border:2px solid #dc2626;background:linear-gradient(135deg,rgba(220,38,38,0.06),rgba(15,23,42,0.02));display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:14px;min-width:260px;">
                    ${brandInfo.primaryMediaUrl
                        ? `<img src="${escapeHomeHtml(brandInfo.primaryMediaUrl)}" alt="Studio-Logo" style="width:54px;height:54px;border-radius:12px;object-fit:cover;border:1px solid rgba(0,0,0,0.1);">`
                        : `<div style="width:54px;height:54px;border-radius:12px;background:#dc2626;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">${escapeHomeHtml((brandInfo.shortName || 'FK').slice(0, 2).toUpperCase())}</div>`}
                    <div>
                        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#dc2626;">Zentrale Marken- &amp; Firmendaten</div>
                        <div style="font-size:19px;font-weight:800;margin:2px 0;">Mein Fitnessstudio · ${escapeHomeHtml(brandInfo.fullLegalName || brandInfo.shortName)}</div>
                        <div style="font-size:13px;opacity:.8;">Kurzname: <strong>${escapeHomeHtml(brandInfo.shortName)}</strong> · Medien in Galerie: <strong>${Number(brandInfo.mediaCount || 0)}</strong> · Quelle: ${escapeHomeHtml(brandInfo.source || 'Cloud (admin_config/brand_profile)')} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(brandInfo.syncedAt))}</div>
                    </div>
                </div>
                <div>
                    <button type="button" class="onboarding-btn-primary wt-preview-btn" data-app-target="anwendungen-mein-studio">Mein Fitnessstudio verwalten</button>
                </div>
            </div>

            <div class="home-platform-grid" style="margin-top: 8px;">
                <button type="button" class="home-platform-card" data-app-target="anwendungen-webapp">
                    <span class="home-platform-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                            <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4V8h16v10zm-2-9H6v2h12V9z"/>
                        </svg>
                    </span>
                    <span class="home-platform-name">Web App</span>
                    <span class="home-platform-sub">Browser-App (Desktop, Tablet &amp; Mobil) · Live</span>
                </button>

                <button type="button" class="home-platform-card" data-app-target="android-daten">
                    <span class="home-platform-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                            <path d="M17.6 9.48l1.84-3.18a.5.5 0 0 0-.18-.68.5.5 0 0 0-.68.18l-1.87 3.24A11.43 11.43 0 0 0 12 8c-1.69 0-3.28.37-4.71 1.04L5.42 5.8a.5.5 0 0 0-.68-.18.5.5 0 0 0-.18.68L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z"/>
                        </svg>
                    </span>
                    <span class="home-platform-name">Android App</span>
                    <span class="home-platform-sub">FitnessKindV6 · Build-Editor &amp; Cloud-Status</span>
                </button>

                <button type="button" class="home-platform-card" data-app-target="anwendungen-ios">
                    <span class="home-platform-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-.115 1.85-1 2.96 1.07.08 2.16-.52 2.82-1.33z"/>
                        </svg>
                    </span>
                    <span class="home-platform-name">iOS App</span>
                    <span class="home-platform-badge">Noch nicht entwickelt</span>
                </button>

                <button type="button" class="home-platform-card" data-app-target="webseite-daten">
                    <span class="home-platform-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.987 7.987 0 0 1 5.07 16zm2.95-8H5.07a7.987 7.987 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"/>
                        </svg>
                    </span>
                    <span class="home-platform-name">Webseite</span>
                    <span class="home-platform-sub">${catCountLabel(webCfg.footerCategories.length, totalLinks)} · Vorschau &amp; Planer</span>
                </button>
            </div>
        </div>
    `;

    placeholderText.querySelectorAll('[data-app-target]').forEach(card => {
        card.addEventListener('click', () => {
            const target = card.getAttribute('data-app-target');
            if (target) showView(target);
        });
    });
}

function catCountLabel(cats, links) {
    return `${cats} Kategorien · ${links} Einträge`;
}

function renderWebAppOverview() {
    const cloudReady = !!(window.FKCloud && window.FKCloud.isReady && window.FKCloud.isReady());
    placeholderText.innerHTML = `
        <div class="webseite-view ac-summary-view">
            <div class="ac-hero-head">
                <div>
                    <h2>Web App – Übersicht (webapp.html)</h2>
                    <p class="webseite-subtitle">Browser-basierte FitnessKind WebApp mit voller Cloud-Synchronisation für Mitglieder &amp; Gäste.</p>
                </div>
                <div class="ac-head-actions">
                    <span class="ac-cloud-pill ${cloudReady ? 'is-online' : 'is-offline'}">
                        ${cloudReady ? '● Cloud verbunden (fitnessapp-c2e81)' : '○ Offline (lokaler Cache)'}
                    </span>
                    <a href="webapp.html" target="_blank" rel="noopener" class="onboarding-btn-primary wt-preview-btn" style="text-decoration:none;">Web App öffnen ↗</a>
                </div>
            </div>

            <div class="dashboard-grid">
                <div class="dash-card">
                    <div class="user-info-label">Plattform-Status</div>
                    <div class="dash-value" style="color:#16a34a;">Aktiv</div>
                    <div style="color:#6b7280;font-size:0.8rem;">Desktop, Tablet &amp; Mobil</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Bekannte Kunden</div>
                    <div class="dash-value">${ALL_MEMBERS.length}</div>
                    <div style="color:#6b7280;font-size:0.8rem;">Sync mit App &amp; WebApp</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Kurse gesamt</div>
                    <div class="dash-value">${ALL_COURSES.length}</div>
                    <div style="color:#6b7280;font-size:0.8rem;">In ${STUDIOS.length} Studios</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Studios angebunden</div>
                    <div class="dash-value">${STUDIOS.length}</div>
                    <div style="color:#6b7280;font-size:0.8rem;">Live-Studioauswahl</div>
                </div>
            </div>

            <div class="ac-split-cards" style="margin-top:20px;">
                <div class="ac-mode-card is-focus">
                    <div class="ac-mode-badge">Inhalte &amp; Design</div>
                    <h3>App &amp; WebApp Inhalte</h3>
                    <p>Banner, News, Banner-Widgets, Kurse, Wettkämpfe und Tarife inklusive 1:1 Desktop-, Tablet- und Mobil-Vorschau bearbeiten.</p>
                    <button type="button" class="onboarding-btn-primary wt-preview-btn" id="waJumpInhalteBtn">→ Inhalte öffnen</button>
                </div>
                <div class="ac-mode-card">
                    <div class="ac-mode-badge is-future">Eigene Kategorie</div>
                    <h3>Studio verwalten</h3>
                    <p>Studios, Check-Ins, Dashboard Themen, Verträge und Bankverbindung sind jetzt gebündelt im Startscreen unter <strong>Studio verwalten</strong>.</p>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="waJumpStudiosBtn">→ Studio verwalten öffnen</button>
                </div>
            </div>
        </div>
    `;

    document.getElementById('waJumpInhalteBtn')?.addEventListener('click', () => selectPlatform('inhalte', 'inhalte-editor'));
    document.getElementById('waJumpStudiosBtn')?.addEventListener('click', () => selectPlatform('studios', 'studios'));
}

function renderIosAppOverview() {
    placeholderText.innerHTML = `
        <div class="webseite-view ac-summary-view">
            <div class="ac-hero-head">
                <div>
                    <h2>iOS App – Übersicht</h2>
                    <p class="webseite-subtitle">Native Apple iOS-Anwendung für iPhone &amp; iPad.</p>
                </div>
                <div class="ac-head-actions">
                    <span class="home-platform-badge">Noch nicht entwickelt</span>
                </div>
            </div>

            <div class="ios-info-banner" style="max-width:none;">
                <strong>Hinweis (iOS App):</strong> Die native iOS App wurde bisher noch nicht entwickelt – die Daten- und Verwaltungsstruktur entspricht konzeptionell der Android App (<code>FitnessKindV6</code>) und greift künftig auf dieselbe Firebase-Cloud (<code>fitnessapp-c2e81</code>) zu.
            </div>

            <div class="ac-split-cards">
                <div class="ac-mode-card">
                    <div class="ac-mode-badge">Vorlage &amp; Architektur</div>
                    <h3>Android App (FitnessKindV6)</h3>
                    <p>Aktuelle App-Struktur, Build-Konfiguration und Live-Cloud-Status der Android-Referenzimplementierung einsehen.</p>
                    <button type="button" class="onboarding-btn-primary wt-preview-btn" id="iosJumpAndroidBtn">→ Zur Android App</button>
                </div>
                <div class="ac-mode-card">
                    <div class="ac-mode-badge is-future">Vorbereitete Cloud-Inhalte</div>
                    <h3>Zentrale Inhalte</h3>
                    <p>Alle Banner, Widgets, Kurse, Preise und Studios werden bereits plattformübergreifend über den Bereich <strong>Inhalte</strong> gepflegt.</p>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="iosJumpInhalteBtn">→ Inhalte öffnen</button>
                </div>
            </div>
        </div>
    `;

    document.getElementById('iosJumpAndroidBtn')?.addEventListener('click', () => showView('android-daten'));
    document.getElementById('iosJumpInhalteBtn')?.addEventListener('click', () => selectPlatform('inhalte', 'inhalte-editor'));
}

const WEBSEITE_STORAGE_KEY = 'fk_webseite_content';

function getLocalWebseiteConfig() {
    try {
        const raw = localStorage.getItem(WEBSEITE_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                websiteDomainUrl: String(parsed.websiteDomainUrl || '').trim(),
                pricingBannerUrl: String(parsed.pricingBannerUrl || ''),
                footerCategories: Array.isArray(parsed.footerCategories) ? parsed.footerCategories : [],
                updatedAt: parsed.updatedAt || null
            };
        }
    } catch (_) {}
    return { websiteDomainUrl: '', pricingBannerUrl: '', footerCategories: [], updatedAt: null };
}

function setLocalWebseiteConfig(cfg) {
    try {
        localStorage.setItem(WEBSEITE_STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
}

async function syncWebseiteConfigFromCloud() {
    if (!window.FKCloud || !window.FKCloud.getWebseiteConfig) return;
    try {
        const cloudCfg = await window.FKCloud.getWebseiteConfig();
        if (cloudCfg) {
            setLocalWebseiteConfig({
                websiteDomainUrl: String(cloudCfg.websiteDomainUrl || '').trim(),
                pricingBannerUrl: String(cloudCfg.pricingBannerUrl || ''),
                footerCategories: Array.isArray(cloudCfg.footerCategories) ? cloudCfg.footerCategories : [],
                updatedAt: cloudCfg.updatedAt || null
            });
        }
    } catch (_) {}
}

function escapeHtmlSafe(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderWebseiteDataSummary() {
    const cfg = getLocalWebseiteConfig();
    const hasBanner = !!cfg.pricingBannerUrl;
    const catCount = cfg.footerCategories.length;
    const totalLinks = cfg.footerCategories.reduce((sum, c) => sum + (Array.isArray(c.items) ? c.items.length : 0), 0);
    const updatedLabel = cfg.updatedAt
        ? new Date(cfg.updatedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' Uhr'
        : 'Noch nicht bearbeitet';

    placeholderText.innerHTML = `
        <div class="dashboard-view webseite-section-view">
            <h2 class="webseite-view-title">Webseite – Daten Zusammenfassung</h2>
            <div class="dashboard-grid">
                <div class="dash-card">
                    <div class="user-info-label">Webseite (Domain/URL)</div>
                    <div class="dash-value" style="font-size:1rem;word-break:break-all;">${cfg.websiteDomainUrl ? escapeHtmlSafe(cfg.websiteDomainUrl) : 'Noch nicht eingetragen'}</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Foto-Banner (Preise &amp; Leistung)</div>
                    <div class="dash-value" style="font-size:1.35rem;">${hasBanner ? 'Hinterlegt' : 'Platzhalter'}</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Footer-Kategorien</div>
                    <div class="dash-value">${catCount}</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Footer-Einträge gesamt</div>
                    <div class="dash-value">${totalLinks}</div>
                </div>
            </div>
            <div class="home-dash-panel" style="margin:14px 0;text-align:left;">
                <label for="wtSummaryWebsiteUrlInput" style="display:block;font-weight:700;font-size:13px;margin-bottom:4px;">Webseite (Domain/URL) — zentrale Cloud-Quelle</label>
                <div style="font-size:12px;color:#475569;margin-bottom:8px;">Erscheint in „Mein Fitnessstudio“ als erkannte Website-Quelle für die Impressum-Prüfung (es wird niemals eine fremde Domain geraten).</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <input id="wtSummaryWebsiteUrlInput" type="url" value="${escapeHtmlSafe(cfg.websiteDomainUrl)}" placeholder="z. B. https://dein-studio.de" style="flex:1;min-width:240px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;">
                    <button type="button" class="onboarding-btn-primary" id="wtSummaryWebsiteUrlSaveBtn">Domain in Cloud speichern</button>
                </div>
                <div id="wtSummaryWebsiteUrlMsg" style="margin-top:6px;font-size:12px;font-weight:700;"></div>
            </div>
            <div class="webseite-meta-row">
                <span>Letzte Aktualisierung: <strong>${escapeHtmlSafe(updatedLabel)}</strong></span>
                <div class="webseite-quick-actions">
                    <button type="button" class="onboarding-btn-secondary" onclick="showView('webseite-vorschau')">Seiten Vorschau</button>
                    <button type="button" class="onboarding-btn-primary" onclick="selectPlatform('inhalte', 'inhalte-webseite')">→ Webseite Inhalte bearbeiten (Bereich Inhalte)</button>
                </div>
            </div>
        </div>
    `;

    const saveUrlBtn = document.getElementById('wtSummaryWebsiteUrlSaveBtn');
    if (saveUrlBtn) {
        saveUrlBtn.onclick = async () => {
            const inp = document.getElementById('wtSummaryWebsiteUrlInput');
            const msgEl = document.getElementById('wtSummaryWebsiteUrlMsg');
            let val = String(inp ? inp.value : '').trim();
            if (val && !/^https?:\/\//i.test(val) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(val)) val = 'https://' + val;
            if (val) {
                try {
                    const u = new URL(val);
                    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad');
                    val = u.href;
                } catch (_) {
                    if (msgEl) { msgEl.style.color = '#b91c1c'; msgEl.textContent = 'Bitte eine gültige Web-Adresse eingeben (z. B. https://dein-studio.de).'; }
                    return;
                }
            }
            const nextCfg = Object.assign({}, getLocalWebseiteConfig(), { websiteDomainUrl: val, updatedAt: Date.now() });
            setLocalWebseiteConfig(nextCfg);
            if (inp) inp.value = val;
            try {
                if (window.FKCloud && typeof window.FKCloud.saveWebseiteConfig === 'function') {
                    await window.FKCloud.saveWebseiteConfig(nextCfg);
                }
                if (msgEl) { msgEl.style.color = '#15803d'; msgEl.textContent = val ? 'Webseite (Domain/URL) in der Cloud gespeichert – in „Mein Fitnessstudio“ ab sofort als Quelle erkennbar.' : 'Webseite (Domain/URL) geleert und in der Cloud gespeichert.'; }
            } catch (err) {
                if (msgEl) { msgEl.style.color = '#b91c1c'; msgEl.textContent = 'Cloud-Speichern fehlgeschlagen: ' + String((err && err.message) || err); }
            }
        };
    }
}

function renderWebseiteContentEditor() {
    if (window.FKWebsiteBuilder && window.FKWebsiteBuilder.openCurrentPageEditor) {
        window.FKWebsiteBuilder.openCurrentPageEditor(placeholderText, {
            onOpenNewBuilder: () => {
                window.FKWebsiteBuilder.open(placeholderText, {
                    onExit: () => renderWebseiteContentEditor()
                });
            }
        });
        return;
    }
    placeholderText.innerHTML = `<div class="placeholder-text">Webseiten-Editor konnte nicht geladen werden.</div>`;
}

function renderWebseitePreview() {
    const hasBuilderSite = !!(window.FKWebsiteBuilder && window.FKWebsiteBuilder.hasSavedProject());
    const builderVer = hasBuilderSite ? window.FKWebsiteBuilder.getCurrentVersionLabel() : '';

    placeholderText.innerHTML = `
        <div class="webseite-preview-view">
            <div class="webseite-preview-toolbar">
                <h2 class="webseite-view-title" style="margin:0; font-size:1.25rem;">Seiten Vorschau</h2>
                <div class="webseite-preview-controls">
                    ${hasBuilderSite ? `
                    <div class="webseite-device-toggle" role="group" aria-label="Webseiten-Quelle">
                        <button type="button" class="wt-src-btn active" data-src="standard">Standard</button>
                        <button type="button" class="wt-src-btn" data-src="builder">Builder (${escapeHtmlSafe(builderVer)})</button>
                    </div>` : ''}
                    <div class="webseite-device-toggle" role="group" aria-label="Geräteansicht">
                        <button type="button" class="wt-dev-btn active" data-width="100%">Desktop</button>
                        <button type="button" class="wt-dev-btn" data-width="768px">Tablet</button>
                        <button type="button" class="wt-dev-btn" data-width="390px">Mobil</button>
                    </div>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wtPreviewReloadBtn">Aktualisieren</button>
                    <a href="webseite.html" target="_blank" rel="noopener" class="onboarding-btn-primary wt-preview-btn" style="text-decoration:none;">Neu öffnen ↗</a>
                </div>
            </div>
            <div class="webseite-preview-stage">
                <iframe id="wtWebseitePreviewFrame" class="webseite-preview-frame" src="webseite.html" title="FitnessKind Webseite Vorschau"></iframe>
            </div>
        </div>
    `;

    const frame = document.getElementById('wtWebseitePreviewFrame');
    const stage = frame && frame.parentElement;
    let previewSrcMode = 'standard';
    let previewDeviceKey = 'desktop';

    function applyPreviewScale() {
        if (window.FKWebsiteBuilder && window.FKWebsiteBuilder.fitScaledPreviewFrame) {
            window.FKWebsiteBuilder.fitScaledPreviewFrame(stage, frame, previewDeviceKey);
        } else if (frame) {
            frame.style.width = previewDeviceKey === 'mobile' ? '390px' : (previewDeviceKey === 'tablet' ? '768px' : '100%');
        }
    }

    function pushPreviewDeviceToFrame() {
        if (frame && frame.contentWindow && previewSrcMode === 'standard') {
            frame.contentWindow.postMessage({ type: 'fk_wb_set_preview_device', device: previewDeviceKey }, '*');
        }
    }

    if (frame) {
        frame.addEventListener('load', () => {
            applyPreviewScale();
            setTimeout(pushPreviewDeviceToFrame, 60);
        });
    }
    if (window._fkPreviewResizeObs) { try { window._fkPreviewResizeObs.disconnect(); } catch (_) {} }
    if (typeof ResizeObserver !== 'undefined' && stage) {
        window._fkPreviewResizeObs = new ResizeObserver(applyPreviewScale);
        window._fkPreviewResizeObs.observe(stage);
    }
    requestAnimationFrame(applyPreviewScale);

    function loadPreviewFrame() {
        if (!frame) return;
        if (previewSrcMode === 'builder' && window.FKWebsiteBuilder) {
            frame.removeAttribute('src');
            frame.srcdoc = window.FKWebsiteBuilder.getPublishedHtml();
        } else {
            frame.removeAttribute('srcdoc');
            frame.src = 'webseite.html?preview=' + Date.now();
        }
        applyPreviewScale();
    }

    document.querySelectorAll('.wt-src-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.wt-src-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            previewSrcMode = btn.getAttribute('data-src') || 'standard';
            loadPreviewFrame();
        });
    });

    document.querySelectorAll('.wt-dev-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.wt-dev-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const w = btn.getAttribute('data-width') || '100%';
            previewDeviceKey = w === '390px' ? 'mobile' : (w === '768px' ? 'tablet' : 'desktop');
            applyPreviewScale();
            pushPreviewDeviceToFrame();
        });
    });

    const reloadBtn = document.getElementById('wtPreviewReloadBtn');
    if (reloadBtn && frame) {
        reloadBtn.addEventListener('click', loadPreviewFrame);
    }
}

// ================= WEBSEITE VERÖFFENTLICHUNGS- & ZEITPLANER (ÄNDERUNGEN ÜBERNEHMEN) =================
const WEBSEITE_PLANS_KEY = 'fk_webseite_publish_plans';

function loadWebseitePlans() {
    try {
        const raw = localStorage.getItem(WEBSEITE_PLANS_KEY);
        if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) return arr;
        }
    } catch (_) {}
    return [];
}

async function persistWebseitePlans(plans) {
    try {
        localStorage.setItem(WEBSEITE_PLANS_KEY, JSON.stringify(plans || []));
    } catch (_) {}
    try {
        if (window.FKCloud && window.FKCloud.saveWebseiteSchedules) {
            await window.FKCloud.saveWebseiteSchedules(plans || []);
        }
    } catch (_) {}
}

function toDatetimeLocalValue(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatPlanDateTime(ms) {
    if (!ms) return '—';
    return new Date(ms).toLocaleString('de-DE', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    }) + ' Uhr';
}

function getPlanStatusInfo(plan, nowMs) {
    if (plan.paused) return { code: 'paused', label: 'Pausiert' };
    const start = Number(plan.startAt || 0);
    const end = plan.durationType === 'range' ? Number(plan.endAt || 0) : 0;
    if (start > nowMs) return { code: 'scheduled', label: 'Geplant' };
    if (end && nowMs > end) return { code: 'expired', label: 'Abgelaufen' };
    return { code: 'active', label: 'Aktiv (Live)' };
}

function getCurrentlyActiveVersionKey(plans, versions) {
    const now = Date.now();
    const started = (plans || [])
        .filter(p => p && !p.paused && Number(p.startAt || 0) <= now)
        .sort((a, b) => Number(b.startAt || 0) - Number(a.startAt || 0));
    if (started.length) {
        const latest = started[0];
        if (latest.durationType === 'range' && latest.endAt && now > Number(latest.endAt)) {
            if (latest.afterAction === 'specific' && latest.afterVersionKey) return latest.afterVersionKey;
            if (latest.afterAction === 'previous' && latest.previousVersionKey) return latest.previousVersionKey;
        } else {
            return latest.versionKey;
        }
    }
    return (versions && versions[0]) ? versions[0].key : 'standard_original';
}

function renderWebseitePublishPlanner() {
    const versions = (window.FKWebsiteBuilder && window.FKWebsiteBuilder.getAllPublishableVersions)
        ? window.FKWebsiteBuilder.getAllPublishableVersions()
        : [{ key: 'standard_original', title: 'Standard-Webseite (Originalzustand)', note: '' }];

    let plans = loadWebseitePlans();
    const now = Date.now();
    const activeKey = getCurrentlyActiveVersionKey(plans, versions);
    const activeVerMeta = versions.find(v => v.key === activeKey) || versions[0];

    const versionOptionsHtml = versions.map(v => {
        const noteSuffix = v.note ? ` – ${v.note.slice(0, 42)}` : '';
        return `<option value="${escapeHtmlSafe(v.key)}">${escapeHtmlSafe(v.title + noteSuffix)}</option>`;
    }).join('');

    const defaultStart = toDatetimeLocalValue(now + 15 * 60 * 1000);
    const defaultEnd = toDatetimeLocalValue(now + 7 * 24 * 60 * 60 * 1000);

    placeholderText.innerHTML = `
        <div class="webseite-editor-view wb-planner-view">
            <div class="wb-planner-head">
                <div>
                    <h2 class="webseite-view-title" style="margin:0 0 4px 0;">Änderungen übernehmen – Veröffentlichungsplaner</h2>
                    <p class="webseite-editor-desc" style="margin:0;">Planen Sie genau, ab wann und wie lange eine Webseiten-Version live geschaltet wird – inklusive automatischer Rückkehr oder Versionswechsel.</p>
                </div>
                <div class="wb-planner-live-pill">
                    <span class="wb-conn-dot is-on"></span>
                    <span>Aktuell live: <strong>${escapeHtmlSafe(activeVerMeta ? activeVerMeta.title : 'Standard')}</strong></span>
                </div>
            </div>

            <div class="wb-planner-grid">
                <!-- Links: Neuen Übernahme-Plan anlegen -->
                <div class="webseite-editor-card wb-planner-form-card">
                    <h3>Neue Übernahme planen</h3>
                    <form id="wtPublishPlanForm" class="wb-planner-form">
                        <div class="wb-field">
                            <label for="wtPlanSourceVersion">1. Welche Seite / Version soll übernommen werden?</label>
                            <select id="wtPlanSourceVersion">${versionOptionsHtml}</select>
                        </div>

                        <div class="wb-field">
                            <label>2. Ab wann übernehmen?</label>
                            <div class="wb-pill-row">
                                <button type="button" class="wb-pill active" data-pstart="now">Sofort übernehmen</button>
                                <button type="button" class="wb-pill" data-pstart="scheduled">Ab bestimmtem Zeitpunkt</button>
                            </div>
                            <div id="wtPlanStartPickerWrap" style="display:none; margin-top:6px;">
                                <input type="datetime-local" id="wtPlanStartAt" value="${defaultStart}">
                            </div>
                        </div>

                        <div class="wb-field">
                            <label>3. Wie lange soll diese Version aktiv sein?</label>
                            <div class="wb-pill-row">
                                <button type="button" class="wb-pill active" data-pdur="permanent">Dauerhaft</button>
                                <button type="button" class="wb-pill" data-pdur="range">Nur für bestimmten Zeitraum</button>
                            </div>
                            <div id="wtPlanEndPickerWrap" style="display:none; margin-top:8px;">
                                <label class="wb-mini-lbl" style="margin-bottom:6px;">
                                    <span>Aktiv bis:</span>
                                    <input type="datetime-local" id="wtPlanEndAt" value="${defaultEnd}">
                                </label>
                                <div class="wb-pill-row">
                                    <button type="button" class="wb-pill" data-quick-days="1">+24 Std</button>
                                    <button type="button" class="wb-pill" data-quick-days="7">+7 Tage</button>
                                    <button type="button" class="wb-pill" data-quick-days="14">+14 Tage</button>
                                    <button type="button" class="wb-pill" data-quick-days="30">+30 Tage</button>
                                </div>
                            </div>
                        </div>

                        <div class="wb-field" id="wtPlanAfterWrap" style="display:none;">
                            <label>4. Was soll nach Ablauf des Zeitraums passieren?</label>
                            <div class="wb-pill-row">
                                <button type="button" class="wb-pill active" data-pafter="previous">Zur vorherigen Version zurückkehren</button>
                                <button type="button" class="wb-pill" data-pafter="specific">Zu anderer Version wechseln</button>
                            </div>
                            <div id="wtPlanAfterVerWrap" style="display:none; margin-top:6px;">
                                <select id="wtPlanAfterVersion">${versionOptionsHtml}</select>
                            </div>
                        </div>

                        <div class="wb-field">
                            <label for="wtPlanTitleInput">Plan-Bezeichnung / Notiz (optional)</label>
                            <input type="text" id="wtPlanTitleInput" placeholder="z. B. Sommer-Aktion, Black Friday Banner, Relaunch…">
                        </div>

                        <div class="wb-planner-error" id="wtPlanError" style="display:none;"></div>
                        <div class="webseite-save-feedback" id="wtPlanSuccess" style="display:none;"></div>

                        <button type="submit" class="onboarding-btn-primary" id="wtPlanSubmitBtn" style="width:100%;">Sofort übernehmen</button>
                    </form>
                </div>

                <!-- Rechts: Zeitplan-Übersicht -->
                <div class="webseite-editor-card wb-planner-list-card">
                    <div class="webseite-card-row-head" style="margin-bottom:12px;">
                        <div>
                            <h3 style="margin:0;">Geplante &amp; aktive Übernahmen</h3>
                            <p class="webseite-editor-desc" style="margin:2px 0 0 0;">Übersicht aller Veröffentlichungen, Zeitfenster und Rückkehr-Regeln.</p>
                        </div>
                        <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wtPlanRefreshBtn">Aktualisieren</button>
                    </div>
                    <div id="wtPlansTimelineList" class="wb-plans-list"></div>
                </div>
            </div>
        </div>
    `;

    let startMode = 'now';         // 'now' | 'scheduled'
    let durationMode = 'permanent'; // 'permanent' | 'range'
    let afterMode = 'previous';    // 'previous' | 'specific'

    const startWrap = document.getElementById('wtPlanStartPickerWrap');
    const endWrap = document.getElementById('wtPlanEndPickerWrap');
    const afterWrap = document.getElementById('wtPlanAfterWrap');
    const afterVerWrap = document.getElementById('wtPlanAfterVerWrap');
    const submitBtn = document.getElementById('wtPlanSubmitBtn');
    const errBox = document.getElementById('wtPlanError');
    const okBox = document.getElementById('wtPlanSuccess');

    function updateSubmitLabel() {
        if (!submitBtn) return;
        if (startMode === 'now' && durationMode === 'permanent') {
            submitBtn.textContent = 'Sofort dauerhaft übernehmen';
        } else if (startMode === 'now' && durationMode === 'range') {
            submitBtn.textContent = 'Sofort für gewählten Zeitraum aktivieren';
        } else {
            submitBtn.textContent = 'Veröffentlichung im Planer speichern';
        }
    }

    placeholderText.querySelectorAll('[data-pstart]').forEach(btn => {
        btn.addEventListener('click', () => {
            startMode = btn.getAttribute('data-pstart');
            placeholderText.querySelectorAll('[data-pstart]').forEach(b => b.classList.toggle('active', b === btn));
            if (startWrap) startWrap.style.display = startMode === 'scheduled' ? 'block' : 'none';
            updateSubmitLabel();
        });
    });

    placeholderText.querySelectorAll('[data-pdur]').forEach(btn => {
        btn.addEventListener('click', () => {
            durationMode = btn.getAttribute('data-pdur');
            placeholderText.querySelectorAll('[data-pdur]').forEach(b => b.classList.toggle('active', b === btn));
            if (endWrap) endWrap.style.display = durationMode === 'range' ? 'block' : 'none';
            if (afterWrap) afterWrap.style.display = durationMode === 'range' ? 'flex' : 'none';
            updateSubmitLabel();
        });
    });

    placeholderText.querySelectorAll('[data-pafter]').forEach(btn => {
        btn.addEventListener('click', () => {
            afterMode = btn.getAttribute('data-pafter');
            placeholderText.querySelectorAll('[data-pafter]').forEach(b => b.classList.toggle('active', b === btn));
            if (afterVerWrap) afterVerWrap.style.display = afterMode === 'specific' ? 'block' : 'none';
        });
    });

    placeholderText.querySelectorAll('[data-quick-days]').forEach(btn => {
        btn.addEventListener('click', () => {
            const days = Number(btn.getAttribute('data-quick-days') || 7);
            const startInp = document.getElementById('wtPlanStartAt');
            const baseMs = (startMode === 'scheduled' && startInp && startInp.value)
                ? new Date(startInp.value).getTime()
                : Date.now();
            const endInp = document.getElementById('wtPlanEndAt');
            if (endInp) endInp.value = toDatetimeLocalValue(baseMs + days * 24 * 60 * 60 * 1000);
        });
    });

    function versionTitleByKey(k) {
        const found = versions.find(v => v.key === k);
        return found ? found.title : (k || 'Vorherige Version');
    }

    function renderPlansList() {
        const listEl = document.getElementById('wtPlansTimelineList');
        if (!listEl) return;
        const nowMs = Date.now();
        const sorted = plans.slice().sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

        if (!sorted.length) {
            listEl.innerHTML = `<div class="wb-agent-empty">Noch keine geplanten Übernahmen vorhanden. Erstelle links deinen ersten Veröffentlichungsplan.</div>`;
            return;
        }

        listEl.innerHTML = sorted.map(plan => {
            const st = getPlanStatusInfo(plan, nowMs);
            const periodTxt = plan.durationType === 'range'
                ? `${formatPlanDateTime(plan.startAt)} → ${formatPlanDateTime(plan.endAt)}`
                : `Ab ${formatPlanDateTime(plan.startAt)} · Dauerhaft`;
            const afterTxt = plan.durationType === 'range'
                ? (plan.afterAction === 'specific'
                    ? `Danach Wechsel zu: ${versionTitleByKey(plan.afterVersionKey)}`
                    : `Danach Rückkehr zu vorheriger Version (${versionTitleByKey(plan.previousVersionKey)})`)
                : 'Bleibt dauerhaft aktiv bis zur nächsten Änderung';

            return `
                <div class="wb-plan-item is-${st.code}">
                    <div class="wb-plan-item-head">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span class="wb-plan-status is-${st.code}">${st.label}</span>
                            <strong>${escapeHtmlSafe(plan.title || versionTitleByKey(plan.versionKey))}</strong>
                        </div>
                        <div class="wb-plan-actions">
                            ${st.code !== 'active' ? `<button type="button" class="onboarding-btn-secondary wt-preview-btn" data-plan-now="${escapeHtmlSafe(plan.id)}">Jetzt starten</button>` : ''}
                            <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-plan-toggle="${escapeHtmlSafe(plan.id)}">${plan.paused ? 'Fortsetzen' : 'Pausieren'}</button>
                            <button type="button" class="webseite-cat-del" data-plan-del="${escapeHtmlSafe(plan.id)}">Löschen</button>
                        </div>
                    </div>
                    <div class="wb-plan-meta">
                        <div><strong>Version:</strong> ${escapeHtmlSafe(versionTitleByKey(plan.versionKey))}</div>
                        <div><strong>Zeitraum:</strong> ${escapeHtmlSafe(periodTxt)}</div>
                        <div><strong>Nach Ablauf:</strong> ${escapeHtmlSafe(afterTxt)}</div>
                    </div>
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('[data-plan-now]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-plan-now');
                const p = plans.find(x => x.id === id);
                if (!p) return;
                p.paused = false;
                p.startAt = Date.now();
                await persistWebseitePlans(plans);
                renderWebseitePublishPlanner();
            });
        });

        listEl.querySelectorAll('[data-plan-toggle]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-plan-toggle');
                const p = plans.find(x => x.id === id);
                if (!p) return;
                p.paused = !p.paused;
                await persistWebseitePlans(plans);
                renderWebseitePublishPlanner();
            });
        });

        listEl.querySelectorAll('[data-plan-del]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-plan-del');
                plans = plans.filter(x => x.id !== id);
                await persistWebseitePlans(plans);
                renderWebseitePublishPlanner();
            });
        });
    }

    document.getElementById('wtPublishPlanForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (errBox) { errBox.style.display = 'none'; errBox.textContent = ''; }
        if (okBox) okBox.style.display = 'none';

        const versionKey = document.getElementById('wtPlanSourceVersion')?.value || 'standard_original';
        const planTitle = (document.getElementById('wtPlanTitleInput')?.value || '').trim();
        const startAt = startMode === 'scheduled'
            ? new Date(document.getElementById('wtPlanStartAt')?.value || '').getTime()
            : Date.now();
        const endAt = durationMode === 'range'
            ? new Date(document.getElementById('wtPlanEndAt')?.value || '').getTime()
            : null;

        if (!startAt || isNaN(startAt)) {
            errBox.textContent = 'Bitte wählen Sie ein gültiges Start-Datum und eine Uhrzeit.';
            errBox.style.display = 'block';
            return;
        }
        if (durationMode === 'range') {
            if (!endAt || isNaN(endAt) || endAt <= startAt) {
                errBox.textContent = 'Das End-Datum muss nach dem Startzeitpunkt liegen.';
                errBox.style.display = 'block';
                return;
            }
        }

        const afterVersionKey = afterMode === 'specific'
            ? (document.getElementById('wtPlanAfterVersion')?.value || '')
            : '';

        let cachedBuilderHtml = '';
        if (versionKey.startsWith('builder:') && window.FKWebsiteBuilder && window.FKWebsiteBuilder.getBuilderHtmlForVersion) {
            cachedBuilderHtml = window.FKWebsiteBuilder.getBuilderHtmlForVersion(Number(versionKey.split(':')[1]));
        }

        const newPlan = {
            id: 'plan_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            title: planTitle || versionTitleByKey(versionKey),
            versionKey,
            startMode,
            startAt,
            durationType: durationMode,
            endAt,
            afterAction: durationMode === 'range' ? afterMode : 'none',
            afterVersionKey,
            previousVersionKey: activeKey,
            cachedBuilderHtml,
            paused: false,
            createdAt: Date.now()
        };

        plans.push(newPlan);
        await persistWebseitePlans(plans);

        if (okBox) {
            okBox.textContent = startMode === 'now'
                ? `„${newPlan.title}“ wurde sofort übernommen!`
                : `Veröffentlichung „${newPlan.title}“ wurde für ${formatPlanDateTime(startAt)} geplant.`;
            okBox.style.display = 'block';
        }
        renderPlansList();
    });

    document.getElementById('wtPlanRefreshBtn').addEventListener('click', () => renderWebseitePublishPlanner());

    // Cloud-Sync für geplante Veröffentlichungen
    if (window.FKCloud && window.FKCloud.getWebseiteSchedules) {
        window.FKCloud.getWebseiteSchedules().then(cloudPlans => {
            if (Array.isArray(cloudPlans) && cloudPlans.length && !plans.length) {
                plans = cloudPlans;
                try { localStorage.setItem(WEBSEITE_PLANS_KEY, JSON.stringify(plans)); } catch (_) {}
                renderPlansList();
            }
        }).catch(() => {});
    }

    renderPlansList();
    updateSubmitLabel();
}

window.renderBankDetails = function() {
    placeholderText.innerHTML = `
        <div class="bank-details-view" style="width:100%; text-align:left; max-width: 600px; margin: 0 auto;">
            <h2 style="color:red; margin-bottom:20px;">Eigene Bankverbindung</h2>
            <p style="margin-bottom:20px; color:#666;">Hinterlegen Sie hier die Bankverbindung, auf die Ihre Mitglieder Zahlungen leisten sollen.</p>

            <table class="member-data-table" style="width:100%; margin-bottom:30px;">
                <tr>
                    <td><strong>Kontoinhaber</strong></td>
                    <td><input type="text" id="bankAccountHolder" value="${ADMIN_BANK_DETAILS.accountHolder || ''}" placeholder="Name des Inhabers"></td>
                </tr>
                <tr>
                    <td><strong>IBAN</strong></td>
                    <td><input type="text" id="bankIban" value="${ADMIN_BANK_DETAILS.iban || ''}" placeholder="DE00 0000 ..."></td>
                </tr>
                <tr>
                    <td><strong>BIC</strong></td>
                    <td><input type="text" id="bankBic" value="${ADMIN_BANK_DETAILS.bic || ''}" placeholder="XXXXXX"></td>
                </tr>
                <tr>
                    <td><strong>Bankname</strong></td>
                    <td><input type="text" id="bankName" value="${ADMIN_BANK_DETAILS.bankName || ''}" placeholder="Name der Bank"></td>
                </tr>
            </table>

            <button class="login-btn" style="width:100%; background-color:red;" onclick="saveBankDetails()">Bankverbindung speichern</button>
        </div>
    `;
};

window.saveBankDetails = async function() {
    ADMIN_BANK_DETAILS.accountHolder = document.getElementById('bankAccountHolder').value.trim();
    ADMIN_BANK_DETAILS.iban = document.getElementById('bankIban').value.trim();
    ADMIN_BANK_DETAILS.bic = document.getElementById('bankBic').value.trim();
    ADMIN_BANK_DETAILS.bankName = document.getElementById('bankName').value.trim();

    saveData();
    try {
        if (window.FKCloud && typeof window.FKCloud.saveBankDetails === 'function') {
            await window.FKCloud.saveBankDetails(ADMIN_BANK_DETAILS);
            alert("Bankverbindung wurde erfolgreich in der Cloud gespeichert.");
            return;
        }
    } catch (e) {
        alert("Bankverbindung lokal gespeichert, aber Cloud-Fehler: " + (e.message || e));
        return;
    }
    alert("Bankverbindung wurde lokal gespeichert (Cloud nicht aktiv).");
};

window.showView = function(target) {
    if (target !== 'anwendungen-mein-studio' && target !== 'mein-studio' && window.FKBrandHub && typeof window.FKBrandHub.hasUnsavedChanges === 'function' && window.FKBrandHub.hasUnsavedChanges()) {
        if (!window.confirm('In „Mein Fitnessstudio“ gibt es ungespeicherte Änderungen. Wirklich verlassen ohne zu speichern?')) {
            return;
        }
        if (typeof window.FKBrandHub.clearUnsavedFlags === 'function') window.FKBrandHub.clearUnsavedFlags();
    }

    const staleMailModal = document.getElementById('umMailConnectWrap');
    if (staleMailModal) staleMailModal.remove();

    const contentAreaEl = document.getElementById('contentArea');
    if (contentAreaEl) contentAreaEl.scrollTop = 0;

    if (target === 'home') {
        activePlatform = null;
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        updateRightMenuForPlatform(null);
        renderHomeStartScreen();
        return;
    }

    if (target === 'mein-studio') target = 'anwendungen-mein-studio';
    const appTargets = ['anwendungen-uebersicht', 'anwendungen-webapp', 'anwendungen-ios', 'android-daten', 'android-build', 'android-cloud', 'webseite-daten', 'webseite-vorschau', 'webseite-planer'];
    const paymentSubMap = {
        'bezahlung': 'uebersicht',
        'bezahlung-uebersicht': 'uebersicht',
        'bezahlung-anbieter': 'anbieter',
        'bezahlung-vertraege': 'vertraege',
        'vertraege': 'vertraege',
        'bezahlung-bankverbindungen': 'bankverbindungen',
        'bankverbindung': 'bankverbindungen',
        'bezahlung-sepa': 'sepa',
        'bezahlung-rechnungen': 'rechnungen',
        'bezahlung-mahnwesen': 'mahnwesen',
        'bezahlung-kasse': 'kasse',
        'bezahlung-berichte': 'berichte'
    };
    const studioTargets = ['studios', 'studio-hinzufuegen', 'zugangskontrolle', 'checkin-historie', 'dashboard', 'daten', ...Object.keys(paymentSubMap)];
    const ticketSubMap = {
        'nutzer-tickets': 'alle',
        'nutzer-email': 'email',
        'nutzer-chat': 'chat',
        'nutzer-whatsapp': 'whatsapp',
        'nutzer-telegram': 'telegram',
        'nutzer-anruf': 'anruf',
        'nutzer-wiedervorlagen': 'wiedervorlagen',
        'nutzer-systemmails': 'systemmails',
        'nutzer-bot': 'bot',
        'nutzer-umfragen': 'umfragen',
        'nutzer-rueckrufe': 'rueckrufe',
        'nutzer-unzugeordnet': 'unzugeordnet',
        'nutzer-archiv': 'archiv'
    };
    const nutzerTargets = ['nutzer-uebersicht', 'nutzer-warnungen', 'nutzer-kunden', 'nutzer-intern', ...Object.keys(ticketSubMap)];
    if (target === 'anwendungen-mein-studio' && activePlatform !== 'mein-studio') {
        activePlatform = 'mein-studio';
        updateRightMenuForPlatform('mein-studio');
    } else if (target === 'einstellungen-karten-api' && activePlatform !== 'einstellungen') {
        activePlatform = 'einstellungen';
        updateRightMenuForPlatform('einstellungen');
    } else if (appTargets.includes(target) && activePlatform !== 'anwendungen') {
        activePlatform = 'anwendungen';
        updateRightMenuForPlatform('anwendungen');
    } else if (studioTargets.includes(target) && activePlatform !== 'studios') {
        activePlatform = 'studios';
        updateRightMenuForPlatform('studios');
    } else if (nutzerTargets.includes(target) && activePlatform !== 'nutzer') {
        activePlatform = 'nutzer';
        updateRightMenuForPlatform('nutzer');
    }

    const activeHighlightTarget = target === 'vertraege'
        ? 'bezahlung-vertraege'
        : (target === 'bankverbindung' ? 'bezahlung-bankverbindungen' : target);
    const items = document.querySelectorAll('.right-menu-item');
    items.forEach(item => {
        item.classList.remove('active');
        if (item.getAttribute('data-target') === activeHighlightTarget) item.classList.add('active');
    });

    if (target === 'anwendungen-uebersicht') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderApplicationsOverview();
    } else if (target === 'einstellungen-karten-api') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        // Einstellungen -> Karten & API verweist direkt auf den einzigen Bereich "Karten und API" in "Mein Fitnessstudio" (keine doppelte Einrichtung)
        if (window.FKBrandHub && typeof window.FKBrandHub.renderBrandHubView === 'function') {
            window.FKBrandHub.renderBrandHubView(placeholderText, { currentUser });
            setTimeout(() => {
                const sec = document.getElementById('fkBrMapApiSection');
                if (sec) {
                    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    sec.classList.add('fk-br-highlight');
                    setTimeout(() => sec.classList.remove('fk-br-highlight'), 1800);
                }
            }, 60);
        } else if (window.FKMapApiSettings && typeof window.FKMapApiSettings.renderSettingsView === 'function') {
            window.FKMapApiSettings.renderSettingsView(placeholderText, {
                currentUser,
                onNavigate: nextTarget => showView(nextTarget)
            });
        }
    } else if (target === 'anwendungen-mein-studio') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKBrandHub && typeof window.FKBrandHub.renderBrandHubView === 'function') {
            window.FKBrandHub.renderBrandHubView(placeholderText, {
                currentUser,
                onNavigate: nextTarget => showView(nextTarget)
            });
        }
    } else if (target === 'anwendungen-webapp') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderWebAppOverview();
    } else if (target === 'anwendungen-ios') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderIosAppOverview();
    } else if (target === 'studios') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        editingStudioDocId = null;
        renderStudiosManagement();
    } else if (target === 'studio-hinzufuegen') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderStudioFormView(editingStudioDocId);
    } else if (target === 'zugangskontrolle') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAccessControl && typeof window.FKAccessControl.renderAccessControlView === 'function') {
            window.FKAccessControl.renderAccessControlView(placeholderText, {
                currentUser,
                studios: STUDIOS,
                onNavigate: nextTarget => showView(nextTarget)
            });
        }
    } else if (target === 'checkin-historie') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderCheckInVisualPreparedTable();
    } else if (Object.prototype.hasOwnProperty.call(paymentSubMap, target)) {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKPayments && typeof window.FKPayments.renderPaymentsView === 'function') {
            window.FKPayments.renderPaymentsView(placeholderText, {
                currentUser,
                members: ALL_MEMBERS,
                studios: STUDIOS,
                contracts: ALL_CONTRACTS,
                onNavigate: nextTarget => showView(nextTarget)
            }, paymentSubMap[target]);
        }
    } else if (target === 'dashboard') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderStudioDashboardTopicsView('daten');
    } else if (target === 'daten') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderStudioDashboardTopicsView('daten');
    } else if (target === 'webseite-daten') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderWebseiteDataSummary();
    } else if (target === 'webseite-inhalte') {
        // Webseite-Inhalt-Editor lebt jetzt zentral im Bereich "Inhalte"
        selectPlatform('inhalte', 'inhalte-webseite');
        return;
    } else if (target === 'webseite-vorschau') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderWebseitePreview();
    } else if (target === 'webseite-planer') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderWebseitePublishPlanner();
    } else if (target === 'inhalte-daten') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAndroidContentEditor) {
            window.FKAndroidContentEditor.renderAndroidDataSummary(placeholderText, (nextTarget, catKey) => {
                if (nextTarget === 'inhalte-editor') {
                    window._pendingAndroidCat = catKey || 'news';
                }
                showView(nextTarget);
            });
        }
    } else if (target === 'inhalte-editor') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAndroidContentEditor) {
            const cat = window._pendingAndroidCat || null;
            window._pendingAndroidCat = null;
            window.FKAndroidContentEditor.openAndroidContentEditor(placeholderText, cat);
        }
    } else if (target === 'inhalte-webseite') {
        if (activePlatform !== 'inhalte') {
            activePlatform = 'inhalte';
            updateRightMenuForPlatform('inhalte');
            document.querySelectorAll('.right-menu-item').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-target') === 'inhalte-webseite');
            });
        }
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderWebseiteContentEditor();
    } else if (target === 'inhalte-briefkopf') {
        if (activePlatform !== 'inhalte') {
            activePlatform = 'inhalte';
            updateRightMenuForPlatform('inhalte');
            document.querySelectorAll('.right-menu-item').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-target') === 'inhalte-briefkopf');
            });
        }
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKStudioExtensions && typeof window.FKStudioExtensions.renderBriefkopfEditor === 'function') {
            window.FKStudioExtensions.renderBriefkopfEditor(placeholderText);
        }
    } else if (target === 'inhalte-cloud') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAndroidContentEditor) {
            window.FKAndroidContentEditor.renderAndroidCloudStatus(placeholderText);
        }
    } else if (nutzerTargets.includes(target)) {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        const umCtx = {
            currentUser,
            members: ALL_MEMBERS,
            studios: STUDIOS,
            contracts: ALL_CONTRACTS,
            onNavigate: nextTarget => showView(nextTarget)
        };
        if (Object.prototype.hasOwnProperty.call(ticketSubMap, target)) {
            if (window.FKTicketBotHub && typeof window.FKTicketBotHub.renderTicketManagementView === 'function') {
                window.FKTicketBotHub.renderTicketManagementView(placeholderText, umCtx, ticketSubMap[target]);
            }
        } else if (window.FKUserManagement) {
            if (target === 'nutzer-kunden') window.FKUserManagement.renderCustomers(placeholderText, umCtx);
            else if (target === 'nutzer-warnungen') window.FKUserManagement.renderWarnings(placeholderText, umCtx);
            else if (target === 'nutzer-intern') window.FKUserManagement.renderInternal(placeholderText, umCtx);
            else window.FKUserManagement.renderOverview(placeholderText, umCtx);
        }
    } else if (target === 'android-daten') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAndroidContentEditor) {
            window.FKAndroidContentEditor.renderAndroidAppOverview(placeholderText, {
                onOpenBuild: () => showView('android-build'),
                onOpenCloud: () => showView('android-cloud'),
                onOpenInhalte: () => selectPlatform('inhalte')
            });
        }
    } else if (target === 'android-build') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAndroidContentEditor) {
            window.FKAndroidContentEditor.renderAndroidBuildEditor(placeholderText, () => selectPlatform('inhalte'));
        }
    } else if (target === 'android-cloud') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        if (window.FKAndroidContentEditor) {
            window.FKAndroidContentEditor.renderAndroidCloudStatus(placeholderText);
        }
    } else {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        placeholderText.innerHTML = `<div class="placeholder-text">Ansicht: ${escapeHomeHtml(target)}</div>`;
    }
};

// =========================================================================
// Aufgabe 5: Check-in Live-Historie (NUR visuelle Tabellen-Vorbereitung,
// OHNE Cloud-Anbindung, OHNE Listener, OHNE Fake-Daten; Drehkreuz unberührt)
// =========================================================================
const checkInPreviewState = {
    rows: [],
    search: '',
    studioFilter: 'alle',
    methodFilter: 'alle',
    resultFilter: 'alle',
    colWidths: {
        zeit: 165,
        nutzer: 240,
        studio: 160,
        eingang: 150,
        art: 135,
        ergebnis: 230
    }
};

window.FKCheckInTablePreview = {
    setRows(nextRows) {
        checkInPreviewState.rows = Array.isArray(nextRows) ? nextRows.slice() : [];
        const activeTarget = document.querySelector('.right-menu-item.active')?.getAttribute('data-target');
        if (activeTarget === 'checkin-historie') renderCheckInVisualPreparedTable();
    },
    getRows() {
        return checkInPreviewState.rows.slice();
    }
};

function openCheckInPreviewDetailModal(row) {
    document.getElementById('fkCheckInDetailModal')?.remove();
    const wrap = document.createElement('div');
    wrap.id = 'fkCheckInDetailModal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:10020;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:20px;';
    const allowed = row && row.result === 'allowed';
    wrap.innerHTML = `
        <div role="dialog" aria-modal="true" aria-label="Check-in Details" style="width:560px;max-width:94vw;height:460px;max-height:86vh;background:#ffffff;color:#111827;border-radius:14px;border:1px solid #d1d5db;box-shadow:0 24px 60px rgba(0,0,0,0.28);display:flex;flex-direction:column;overflow:hidden;">
            <div style="padding:14px 18px;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;gap:12px;">
                <div>
                    <h3 style="margin:0;font-size:17px;">Check-in Detailansicht</h3>
                    <div style="font-size:12px;color:#6b7280;">Vorbereitetes Detail-Popup · Quelle: Vorschau-Struktur (ohne Cloud-Anbindung)</div>
                </div>
                <button type="button" id="fkCheckInDetailCloseX" style="border:1px solid #d1d5db;background:#f9fafb;color:#111827;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">Schließen</button>
            </div>
            <div style="flex:1;overflow-y:auto;padding:18px;display:flex;flex-direction:column;gap:12px;">
                ${row ? `
                    <div style="display:flex;align-items:center;gap:14px;">
                        ${row.photoUrl
                            ? `<img src="${escapeHomeHtml(row.photoUrl)}" alt="Studiofoto" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid #e5e7eb;">`
                            : `<div style="width:64px;height:64px;border-radius:50%;background:#e5e7eb;color:#374151;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;">${escapeHomeHtml((row.userName || '?').slice(0, 2).toUpperCase())}</div>`}
                        <div>
                            <div style="font-size:18px;font-weight:800;">${escapeHomeHtml(row.userName || 'Unbekannt')}</div>
                            <div style="font-size:13px;color:#4b5563;">${escapeHomeHtml(row.studio || '—')} · ${escapeHomeHtml(row.entrance || 'Haupteingang')}</div>
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:13px;">
                        <div style="padding:10px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;"><strong>Zeitpunkt</strong><br>${escapeHomeHtml(row.timestamp ? formatBerlinTimestamp(row.timestamp) : '—')}</div>
                        <div style="padding:10px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;"><strong>Art</strong><br>${escapeHomeHtml(row.method || '—')}</div>
                        <div style="padding:10px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;"><strong>Ergebnis</strong><br><span style="color:${allowed ? '#15803d' : '#b91c1c'};font-weight:700;">${allowed ? 'Erlaubt' : 'Abgelehnt'}</span></div>
                        <div style="padding:10px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;"><strong>Grund / Hinweis</strong><br>${escapeHomeHtml(row.reason || '—')}</div>
                    </div>
                ` : `
                    <div style="padding:16px;border-radius:10px;border:1px solid #e5e7eb;background:#f9fafb;font-size:13px;color:#374151;line-height:1.5;">
                        <strong>Tabelle vorbereitet, Cloud-Anbindung folgt.</strong><br>
                        Dieses feste Detail-Popup zeigt künftig Studiofoto, Zeitstempel, Eingang, Methode (QR/Chip/manuell) sowie den konkreten Zulassungs- oder Ablehnungsgrund an, sobald die Cloud-Anbindung aktiviert wird.
                    </div>
                `}
            </div>
            <div style="padding:12px 18px;border-bottom:none;border-top:1px solid #e5e7eb;display:flex;justify-content:flex-end;">
                <button type="button" id="fkCheckInDetailCloseBtn" class="onboarding-btn-secondary wt-preview-btn">Schließen</button>
            </div>
        </div>
    `;
    const closeFn = () => {
        document.removeEventListener('keydown', onEsc);
        wrap.remove();
    };
    const onEsc = e => { if (e.key === 'Escape') closeFn(); };
    document.addEventListener('keydown', onEsc);
    wrap.addEventListener('click', e => { if (e.target === wrap) closeFn(); });
    document.body.appendChild(wrap);
    document.getElementById('fkCheckInDetailCloseX')?.addEventListener('click', closeFn);
    document.getElementById('fkCheckInDetailCloseBtn')?.addEventListener('click', closeFn);
}

function renderCheckInVisualPreparedTable() {
    const nowLabel = formatBerlinTimestamp(Date.now());
    const studioOptions = Array.isArray(CLOUD_STUDIOS) ? CLOUD_STUDIOS.map(s => s.name).filter(Boolean) : [];
    const q = String(checkInPreviewState.search || '').trim().toLowerCase();
    const filteredRows = checkInPreviewState.rows.filter(r => {
        if (checkInPreviewState.studioFilter !== 'alle' && String(r.studio || '') !== checkInPreviewState.studioFilter) return false;
        if (checkInPreviewState.methodFilter !== 'alle' && String(r.method || '').toLowerCase() !== checkInPreviewState.methodFilter) return false;
        if (checkInPreviewState.resultFilter !== 'alle' && String(r.result || '').toLowerCase() !== checkInPreviewState.resultFilter) return false;
        if (q) {
            const hay = `${r.userName || ''} ${r.studio || ''} ${r.entrance || ''} ${r.method || ''} ${r.reason || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cols = [
        { key: 'zeit', label: 'Zeit' },
        { key: 'nutzer', label: 'Nutzer (Foto & Name)' },
        { key: 'studio', label: 'Studio' },
        { key: 'eingang', label: 'Eingang' },
        { key: 'art', label: 'Art (QR / Chip / manuell)' },
        { key: 'ergebnis', label: 'Ergebnis (erlaubt / abgelehnt mit Grund)' }
    ];

    placeholderText.innerHTML = `
        <div class="webseite-view ac-summary-view">
            <div class="ac-hero-head">
                <div>
                    <h2>Check-in Live-Historie (Tabellen-Vorbereitung)</h2>
                    <p class="webseite-subtitle">Visuelle Struktur analog zur Kundenliste mit verstellbaren Spaltenbreiten, Trennlinien, Suche, Filter und festem Detail-Popup. Drehkreuz &amp; Zugangskontrolle bleiben unberührt.</p>
                </div>
                <div class="ac-head-actions" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                    <span class="ac-cloud-pill is-offline">Ohne Cloud-Anbindung · Stand: ${escapeHomeHtml(nowLabel)}</span>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkCiDetailPreviewBtn">Detail-Popup Vorschau</button>
                </div>
            </div>

            <div style="margin:10px 0 14px;padding:12px 16px;border-radius:10px;border:1px solid #d97706;background:rgba(217,119,6,0.08);font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                <div>
                    <strong>Status: Tabelle vorbereitet, Cloud-Anbindung folgt.</strong>
                    <span> Es werden bewusst noch keine Cloud-Listener gestartet, keine Firestore-Daten geladen und keine Fake-Zeilen angezeigt.</span>
                </div>
                <span style="font-size:12px;opacity:.85;">Quelle: Visuelle Vorbereitung (0 Cloud-Zeilen) · Stand: ${escapeHomeHtml(nowLabel)}</span>
            </div>

            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
                <input type="text" id="fkCiSearchInput" value="${escapeHomeHtml(checkInPreviewState.search)}" placeholder="Suche nach Nutzer, Studio, Eingang, Grund ..." style="flex:1;min-width:220px;padding:9px 12px;border-radius:8px;border:1px solid #d1d5db;">
                <select id="fkCiStudioFilter" style="padding:9px 12px;border-radius:8px;border:1px solid #d1d5db;">
                    <option value="alle">Alle Studios</option>
                    ${studioOptions.map(st => `<option value="${escapeHomeHtml(st)}" ${checkInPreviewState.studioFilter === st ? 'selected' : ''}>${escapeHomeHtml(st)}</option>`).join('')}
                </select>
                <select id="fkCiMethodFilter" style="padding:9px 12px;border-radius:8px;border:1px solid #d1d5db;">
                    <option value="alle" ${checkInPreviewState.methodFilter === 'alle' ? 'selected' : ''}>Alle Arten</option>
                    <option value="qr" ${checkInPreviewState.methodFilter === 'qr' ? 'selected' : ''}>QR-Code</option>
                    <option value="chip" ${checkInPreviewState.methodFilter === 'chip' ? 'selected' : ''}>RFID-Chip</option>
                    <option value="manuell" ${checkInPreviewState.methodFilter === 'manuell' ? 'selected' : ''}>Manuell</option>
                </select>
                <select id="fkCiResultFilter" style="padding:9px 12px;border-radius:8px;border:1px solid #d1d5db;">
                    <option value="alle" ${checkInPreviewState.resultFilter === 'alle' ? 'selected' : ''}>Alle Ergebnisse</option>
                    <option value="allowed" ${checkInPreviewState.resultFilter === 'allowed' ? 'selected' : ''}>Erlaubt</option>
                    <option value="denied" ${checkInPreviewState.resultFilter === 'denied' ? 'selected' : ''}>Abgelehnt</option>
                </select>
            </div>

            <div style="overflow-x:auto;border:1px solid #cbd5e1;border-radius:10px;background:#ffffff;">
                <style>
                    #fkCiPreparedTable { table-layout: fixed; width: 100%; border-collapse: collapse; font-size: 13px; }
                    #fkCiPreparedTable th, #fkCiPreparedTable td { border-right: 1px solid #cbd5e1; border-bottom: 1px solid #e2e8f0; padding: 10px 12px; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    #fkCiPreparedTable th:last-child, #fkCiPreparedTable td:last-child { border-right: none; }
                    #fkCiPreparedTable thead th { background: #f8fafc; font-weight: 700; position: relative; user-select: none; color: #0f172a; }
                    #fkCiPreparedTable .fk-ci-resizer { position: absolute; right: 0; top: 0; bottom: 0; width: 7px; cursor: col-resize; }
                    #fkCiPreparedTable .fk-ci-resizer:hover { background: rgba(220,38,38,0.28); }
                    #fkCiPreparedTable tbody tr:hover { background: rgba(220,38,38,0.04); }
                </style>
                <table id="fkCiPreparedTable">
                    <colgroup>
                        ${cols.map(c => `<col data-ci-col="${c.key}" style="width:${Number(checkInPreviewState.colWidths[c.key] || 160)}px;">`).join('')}
                    </colgroup>
                    <thead>
                        <tr>
                            ${cols.map((c, idx) => `<th>${escapeHomeHtml(c.label)}${idx < cols.length - 1 ? `<span class="fk-ci-resizer" data-ci-resize="${c.key}" title="Spaltenbreite anpassen"></span>` : ''}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>
                        ${filteredRows.length ? filteredRows.map((r, i) => {
                            const allowed = r.result === 'allowed';
                            return `
                                <tr data-ci-row-idx="${i}" style="cursor:pointer;">
                                    <td>${escapeHomeHtml(r.timestamp ? formatBerlinTimestamp(r.timestamp) : '—')}</td>
                                    <td>
                                        <span style="display:inline-flex;align-items:center;gap:8px;">
                                            ${r.photoUrl
                                                ? `<img src="${escapeHomeHtml(r.photoUrl)}" alt="Foto" style="width:26px;height:26px;border-radius:50%;object-fit:cover;">`
                                                : `<span style="display:inline-flex;width:26px;height:26px;border-radius:50%;align-items:center;justify-content:center;background:#e5e7eb;color:#374151;font-size:11px;font-weight:700;">${escapeHomeHtml((r.userName || '?').slice(0, 2).toUpperCase())}</span>`}
                                            <strong>${escapeHomeHtml(r.userName || 'Unbekannt')}</strong>
                                        </span>
                                    </td>
                                    <td>${escapeHomeHtml(r.studio || '—')}</td>
                                    <td>${escapeHomeHtml(r.entrance || '—')}</td>
                                    <td>${escapeHomeHtml(r.method || '—')}</td>
                                    <td>
                                        <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${allowed ? '#dcfce7' : '#fee2e2'};color:${allowed ? '#15803d' : '#b91c1c'};">${allowed ? 'Erlaubt' : 'Abgelehnt'}</span>
                                        ${r.reason ? ` <span style="opacity:.8;">${escapeHomeHtml(r.reason)}</span>` : ''}
                                    </td>
                                </tr>
                            `;
                        }).join('') : `
                            <tr>
                                <td colspan="6" style="text-align:center;padding:34px 18px;color:#475569;white-space:normal;">
                                    <div style="font-size:15px;font-weight:700;margin-bottom:4px;">Tabelle vorbereitet, Cloud-Anbindung folgt</div>
                                    <div style="font-size:13px;">Spaltenstruktur, Filter, Spaltenbreiten-Regler und Detail-Popup sind vollständig vorbereitet. Sobald die Cloud-Quelle später angebunden wird, werden reale Check-ins direkt über <code>window.FKCheckInTablePreview.setRows(...)</code> eingespeist.</div>
                                </td>
                            </tr>
                        `}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    document.getElementById('fkCiDetailPreviewBtn')?.addEventListener('click', () => openCheckInPreviewDetailModal(null));
    document.getElementById('fkCiSearchInput')?.addEventListener('input', e => {
        checkInPreviewState.search = e.target.value;
        renderCheckInVisualPreparedTable();
    });
    document.getElementById('fkCiStudioFilter')?.addEventListener('change', e => {
        checkInPreviewState.studioFilter = e.target.value;
        renderCheckInVisualPreparedTable();
    });
    document.getElementById('fkCiMethodFilter')?.addEventListener('change', e => {
        checkInPreviewState.methodFilter = e.target.value;
        renderCheckInVisualPreparedTable();
    });
    document.getElementById('fkCiResultFilter')?.addEventListener('change', e => {
        checkInPreviewState.resultFilter = e.target.value;
        renderCheckInVisualPreparedTable();
    });
    placeholderText.querySelectorAll('[data-ci-row-idx]').forEach(tr => {
        tr.addEventListener('click', () => {
            const idx = Number(tr.getAttribute('data-ci-row-idx'));
            if (filteredRows[idx]) openCheckInPreviewDetailModal(filteredRows[idx]);
        });
    });

    // Verstellbare Spaltenbreiten wie in der Kundenliste
    placeholderText.querySelectorAll('[data-ci-resize]').forEach(handle => {
        handle.addEventListener('mousedown', e => {
            e.preventDefault();
            const key = handle.getAttribute('data-ci-resize');
            const colEl = placeholderText.querySelector(`col[data-ci-col="${key}"]`);
            if (!colEl) return;
            const startX = e.clientX;
            const startW = colEl.getBoundingClientRect().width || Number(checkInPreviewState.colWidths[key] || 160);
            const onMove = ev => {
                const nextW = Math.max(90, Math.min(520, Math.round(startW + (ev.clientX - startX))));
                checkInPreviewState.colWidths[key] = nextW;
                colEl.style.width = nextW + 'px';
            };
            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    });
}

// =========================================================================
// Aufgabe 4: Dashboard-Themen unter Kategorie Studios + Daten zusammenfassen
// =========================================================================
const studioDashState = {
    studio: 'alle',
    period: 'heute',
    tab: 'daten'
};

function getPeriodWindowMs(periodKey) {
    const now = Date.now();
    const d = new Date(now);
    let startMs = 0;
    let prevStartMs = 0;
    let label = 'Heute';
    let prevLabel = 'Gestern (Vorperiode)';
    if (periodKey === 'woche') {
        const day = (d.getDay() + 6) % 7; // Montag = 0
        const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
        startMs = monday.getTime();
        prevStartMs = startMs - 7 * 86400000;
        label = 'Aktuelle Woche';
        prevLabel = 'Vorwoche (historischer Vergleich)';
    } else if (periodKey === 'monat') {
        const first = new Date(d.getFullYear(), d.getMonth(), 1);
        startMs = first.getTime();
        prevStartMs = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
        label = 'Aktueller Monat';
        prevLabel = 'Vormonat (historischer Vergleich)';
    } else {
        const todayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        startMs = todayStart.getTime();
        prevStartMs = startMs - 86400000;
        label = 'Heute';
        prevLabel = 'Gestern (historischer Vergleich)';
    }
    return { now, startMs, prevStartMs, label, prevLabel };
}

function renderStudioDashboardTopicsView(initialTab) {
    if (initialTab) studioDashState.tab = initialTab;
    const hasFinance = !!(window.FKCloud && typeof window.FKCloud.hasFinanceRight === 'function' && window.FKCloud.hasFinanceRight(currentUser));
    if (studioDashState.tab === 'finanzen' && !hasFinance) studioDashState.tab = 'daten';

    const win = getPeriodWindowMs(studioDashState.period);
    const studioFilter = studioDashState.studio;
    const matchesStudio = val => {
        if (studioFilter === 'alle') return true;
        return String(val || '').trim().toLowerCase() === studioFilter.toLowerCase();
    };

    const membersFiltered = (Array.isArray(ALL_MEMBERS) ? ALL_MEMBERS : []).filter(m => matchesStudio(m.studio || m.favStudio));
    const activeMembers = membersFiltered.filter(m => m.isMember);
    const coursesFiltered = (Array.isArray(ALL_COURSES) ? ALL_COURSES : []).filter(c => matchesStudio(c.studio));
    const studiosVisible = (Array.isArray(CLOUD_STUDIOS) ? CLOUD_STUDIOS : []).filter(s => matchesStudio(s.name));

    const acSummary = (window.FKAccessControl && typeof window.FKAccessControl.getDashboardSummary === 'function')
        ? window.FKAccessControl.getDashboardSummary(win.now)
        : { turnstilesTotal: 0, turnstilesOnline: 0, turnstilesOffline: 0, checkInsTodayAllowed: 0, checkInsTodayDenied: 0, recentCheckIns: [], turnstiles: [], eventsSyncedAt: 0, turnstilesSyncedAt: 0, eventsError: '', turnstilesError: '' };
    const ticketStats = (window.FKTicketBotHub && typeof window.FKTicketBotHub.getTicketStats === 'function')
        ? window.FKTicketBotHub.getTicketStats(studioFilter === 'alle' ? '' : studioFilter)
        : { open: 0, total: 0, unassigned: 0, periodCount: 0, source: 'Cloud (support_tickets)', syncedAt: 0, error: '' };
    const vmStats = (window.FKVoicemail && typeof window.FKVoicemail.getDashboardStats === 'function')
        ? window.FKVoicemail.getDashboardStats(studioFilter === 'alle' ? '' : studioFilter)
        : { newCalls: 0, missedCalls: 0, callbacksDue: 0, totalCalls: 0, onlineProviders: 0, statusLabel: 'Bereit, Live-Verbindung braucht Einrichtung', source: 'Cloud (voicemail_tickets)', syncedAt: 0, error: '' };
    const payStats = (window.FKPayments && typeof window.FKPayments.getDashboardStats === 'function')
        ? window.FKPayments.getDashboardStats(studioFilter === 'alle' ? '' : studioFilter)
        : { openCount: 0, openAmount: 0, failedCount: 0, monthRevenue: 0, activeProviders: 0, source: 'Cloud (payment_transactions)', syncedAt: 0, error: '' };

    const checkInFiltered = (acSummary.recentCheckIns || []).filter(ev => matchesStudio(ev.studio) && Number(ev.timestamp || 0) >= win.startMs);
    const checkInPrev = (acSummary.recentCheckIns || []).filter(ev => matchesStudio(ev.studio) && Number(ev.timestamp || 0) >= win.prevStartMs && Number(ev.timestamp || 0) < win.startMs);
    const turnstilesFiltered = (acSummary.turnstiles || []).filter(ts => matchesStudio(ts.studio));
    const onlineTurnstiles = turnstilesFiltered.filter(ts => {
        const st = (window.FKCloud && typeof window.FKCloud.evaluateTurnstileOnline === 'function')
            ? window.FKCloud.evaluateTurnstileOnline(ts, win.now)
            : { online: false };
        return !!st.online;
    }).length;

    const listenerErrors = [acSummary.eventsError, acSummary.turnstilesError, ticketStats.error, vmStats.error, payStats.error].filter(Boolean);
    const fmtEur = n => Number(n || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

    let tabBodyHtml = '';
    if (studioDashState.tab === 'daten') {
        tabBodyHtml = `
            <div style="margin-bottom:10px;font-size:12px;color:#475569;">
                Ausgewählter Zeitraum: <strong>${escapeHomeHtml(win.label)}</strong> · Historischer Vergleichszeitraum: <strong>${escapeHomeHtml(win.prevLabel)}</strong> (historische Zahlen sind klar getrennt und werden niemals als Live-Zähler ausgegeben).
            </div>
            <div class="home-dash-kpi-grid">
                <button type="button" class="home-dash-kpi" data-sd-nav="nutzer:nutzer-kunden">
                    <span class="home-dash-kpi-lbl">Mitglieder &amp; Kunden</span>
                    <span class="home-dash-kpi-val">${activeMembers.length}</span>
                    <span class="home-dash-kpi-meta">Kunden gesamt im Filter: ${membersFiltered.length}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(cloudSyncMeta.usersSource)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(cloudSyncMeta.usersSyncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:checkin-historie">
                    <span class="home-dash-kpi-lbl">Check-ins (${escapeHomeHtml(win.label)})</span>
                    <span class="home-dash-kpi-val">${checkInFiltered.length}</span>
                    <span class="home-dash-kpi-meta">Vorperiode (${escapeHomeHtml(win.prevLabel)}): ${checkInPrev.length}</span>
                    <span class="home-dash-kpi-meta">Quelle: Cloud (access_checkin_events) · Stand: ${escapeHomeHtml(formatBerlinTimestamp(acSummary.eventsSyncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="nutzer:nutzer-tickets">
                    <span class="home-dash-kpi-lbl">Offene Tickets</span>
                    <span class="home-dash-kpi-val" style="color:${ticketStats.open > 0 ? '#dc2626' : 'inherit'};">${ticketStats.open}</span>
                    <span class="home-dash-kpi-meta">Unzugeordnet: ${ticketStats.unassigned} · Gesamt: ${ticketStats.total}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(ticketStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(ticketStats.syncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="nutzer:nutzer-anruf">
                    <span class="home-dash-kpi-lbl">Anrufe &amp; Rückrufe</span>
                    <span class="home-dash-kpi-val">${vmStats.totalCalls}</span>
                    <span class="home-dash-kpi-meta">Neu: ${vmStats.newCalls} · Verpasst: ${vmStats.missedCalls} · Rückruf fällig: ${vmStats.callbacksDue}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(vmStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(vmStats.syncedAt))}</span>
                </button>
                ${hasFinance ? `
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:bezahlung-mahnwesen">
                    <span class="home-dash-kpi-lbl">Offene Posten</span>
                    <span class="home-dash-kpi-val" style="color:${payStats.openCount > 0 ? '#dc2626' : '#15803d'};">${fmtEur(payStats.openAmount)}</span>
                    <span class="home-dash-kpi-meta">Offene Vorgänge: ${payStats.openCount} · Fehlgeschlagen: ${payStats.failedCount}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(payStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(payStats.syncedAt))}</span>
                </button>
                ` : ''}
                <button type="button" class="home-dash-kpi" data-sd-nav="inhalte:inhalte-editor">
                    <span class="home-dash-kpi-lbl">Kurse im Studio-Filter</span>
                    <span class="home-dash-kpi-val">${coursesFiltered.length}</span>
                    <span class="home-dash-kpi-meta">Aktive Studios im Filter: ${studiosVisible.length}</span>
                    <span class="home-dash-kpi-meta">Quelle: Cloud (courses) · Stand: ${escapeHomeHtml(formatBerlinTimestamp(studiosSyncMeta.syncedAt))}</span>
                </button>
            </div>

            <div style="margin-top:20px;">
                <h3 style="margin-bottom:8px;">Studio-Übersicht <span style="font-size:12px;font-weight:500;color:#64748b;">(Quelle: ${escapeHomeHtml(studiosSyncMeta.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(studiosSyncMeta.syncedAt))})</span></h3>
                <div class="table-scroll-wrapper">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Studio</th>
                                <th>Mitglieder (Cloud)</th>
                                <th>Kurse</th>
                                <th>Öffnungszeiten</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${studiosVisible.length ? studiosVisible.map(s => {
                                const mCount = (Array.isArray(ALL_MEMBERS) ? ALL_MEMBERS : []).filter(m => String(m.studio || m.favStudio || '').toLowerCase() === s.name.toLowerCase()).length;
                                const cCount = (Array.isArray(ALL_COURSES) ? ALL_COURSES : []).filter(c => String(c.studio || '').toLowerCase() === s.name.toLowerCase()).length;
                                return `
                                    <tr>
                                        <td><strong>${escapeHomeHtml(s.name)}</strong></td>
                                        <td>${mCount}</td>
                                        <td>${cCount}</td>
                                        <td>${escapeHomeHtml(s.openingHours || '—')}</td>
                                        <td><span class="status-badge status-active">${escapeHomeHtml(s.occupancy || 'Aktiv')}</span></td>
                                    </tr>`;
                            }).join('') : `
                                <tr><td colspan="5" style="text-align:center;color:#64748b;padding:18px;">Noch keine Studios in der Cloud angelegt.</td></tr>
                            `}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } else if (studioDashState.tab === 'auslastung') {
        tabBodyHtml = `
            <div class="home-dash-kpi-grid">
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:zugangskontrolle">
                    <span class="home-dash-kpi-lbl">Drehkreuze Online</span>
                    <span class="home-dash-kpi-val">${onlineTurnstiles} / ${turnstilesFiltered.length}</span>
                    <span class="home-dash-kpi-meta">Nur echter Heartbeat zählt als online</span>
                    <span class="home-dash-kpi-meta">Quelle: Cloud (access_turnstiles) · Stand: ${escapeHomeHtml(formatBerlinTimestamp(acSummary.turnstilesSyncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:checkin-historie">
                    <span class="home-dash-kpi-lbl">Zutritte (${escapeHomeHtml(win.label)})</span>
                    <span class="home-dash-kpi-val">${checkInFiltered.filter(e => e.result === 'allowed').length}</span>
                    <span class="home-dash-kpi-meta">Abgelehnt: ${checkInFiltered.filter(e => e.result !== 'allowed').length} · Vorperiode: ${checkInPrev.length}</span>
                    <span class="home-dash-kpi-meta">Quelle: Cloud (access_checkin_events) · Stand: ${escapeHomeHtml(formatBerlinTimestamp(acSummary.eventsSyncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:studios">
                    <span class="home-dash-kpi-lbl">Aktive Standorte</span>
                    <span class="home-dash-kpi-val">${studiosVisible.length}</span>
                    <span class="home-dash-kpi-meta">Studios in Cloud-Konfiguration</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(studiosSyncMeta.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(studiosSyncMeta.syncedAt))}</span>
                </button>
            </div>
        `;
    } else if (studioDashState.tab === 'tickets') {
        tabBodyHtml = `
            <div class="home-dash-kpi-grid">
                <button type="button" class="home-dash-kpi" data-sd-nav="nutzer:nutzer-tickets">
                    <span class="home-dash-kpi-lbl">Offene Tickets</span>
                    <span class="home-dash-kpi-val">${ticketStats.open}</span>
                    <span class="home-dash-kpi-meta">Unzugeordnet: ${ticketStats.unassigned} · Gesamt: ${ticketStats.total}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(ticketStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(ticketStats.syncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="nutzer:nutzer-anruf">
                    <span class="home-dash-kpi-lbl">Anrufbeantworter (Neu)</span>
                    <span class="home-dash-kpi-val">${vmStats.newCalls}</span>
                    <span class="home-dash-kpi-meta">Verpasst: ${vmStats.missedCalls} · Status: ${escapeHomeHtml(vmStats.statusLabel)}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(vmStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(vmStats.syncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="nutzer:nutzer-rueckrufe">
                    <span class="home-dash-kpi-lbl">Rückrufe fällig</span>
                    <span class="home-dash-kpi-val" style="color:${vmStats.callbacksDue > 0 ? '#dc2626' : 'inherit'};">${vmStats.callbacksDue}</span>
                    <span class="home-dash-kpi-meta">Direkt im Ticket Management abarbeiten</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(vmStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(vmStats.syncedAt))}</span>
                </button>
            </div>
        `;
    } else if (studioDashState.tab === 'finanzen' && hasFinance) {
        tabBodyHtml = `
            <div class="home-dash-kpi-grid">
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:bezahlung-mahnwesen">
                    <span class="home-dash-kpi-lbl">Offene Posten</span>
                    <span class="home-dash-kpi-val" style="color:${payStats.openCount > 0 ? '#dc2626' : '#15803d'};">${fmtEur(payStats.openAmount)}</span>
                    <span class="home-dash-kpi-meta">Offene Vorgänge: ${payStats.openCount}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(payStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(payStats.syncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:bezahlung-berichte">
                    <span class="home-dash-kpi-lbl">Einnahmen laufender Monat (historisch/gebucht)</span>
                    <span class="home-dash-kpi-val">${fmtEur(payStats.monthRevenue)}</span>
                    <span class="home-dash-kpi-meta">Fehlgeschlagene Zahlungen: ${payStats.failedCount}</span>
                    <span class="home-dash-kpi-meta">Quelle: ${escapeHomeHtml(payStats.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(payStats.syncedAt))}</span>
                </button>
                <button type="button" class="home-dash-kpi" data-sd-nav="studios:bezahlung-anbieter">
                    <span class="home-dash-kpi-lbl">Zahlungsanbieter aktiv</span>
                    <span class="home-dash-kpi-val">${payStats.activeProviders}</span>
                    <span class="home-dash-kpi-meta">Direkt zur Einrichtung &amp; Eigenem SEPA-System</span>
                    <span class="home-dash-kpi-meta">Quelle: Cloud (payment_providers) · Stand: ${escapeHomeHtml(formatBerlinTimestamp(payStats.syncedAt))}</span>
                </button>
            </div>
        `;
    }

    placeholderText.innerHTML = `
        <div class="webseite-view ac-summary-view">
            <div class="ac-hero-head">
                <div>
                    <h2>Dashboard Themen (Studios)</h2>
                    <p class="webseite-subtitle">Zentrale Studio-Auswertung für ein einzelnes Studio oder alle Studios zusammen. Jede Kennzahl führt per Klick direkt in den passenden Bereich.</p>
                </div>
                <div class="ac-head-actions" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <select id="fkSdStudioSelect" style="padding:8px 12px;border-radius:8px;border:1px solid #d1d5db;font-weight:600;">
                        <option value="alle" ${studioFilter === 'alle' ? 'selected' : ''}>Alle Studios zusammen (${Array.isArray(CLOUD_STUDIOS) ? CLOUD_STUDIOS.length : 0})</option>
                        ${(Array.isArray(CLOUD_STUDIOS) ? CLOUD_STUDIOS : []).map(s => `<option value="${escapeHomeHtml(s.name)}" ${studioFilter === s.name ? 'selected' : ''}>${escapeHomeHtml(s.name)}</option>`).join('')}
                    </select>
                    <select id="fkSdPeriodSelect" style="padding:8px 12px;border-radius:8px;border:1px solid #d1d5db;font-weight:600;">
                        <option value="heute" ${studioDashState.period === 'heute' ? 'selected' : ''}>Heute</option>
                        <option value="woche" ${studioDashState.period === 'woche' ? 'selected' : ''}>Woche</option>
                        <option value="monat" ${studioDashState.period === 'monat' ? 'selected' : ''}>Monat</option>
                    </select>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkSdRefreshBtn">Aktualisieren</button>
                </div>
            </div>

            ${listenerErrors.length ? `<div class="ac-err-banner" role="alert">Listener-Fehler: ${escapeHomeHtml(listenerErrors.join(' | '))}</div>` : ''}

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 16px;border-bottom:1px solid #e5e7eb;padding-bottom:10px;">
                <button type="button" class="${studioDashState.tab === 'daten' ? 'onboarding-btn-primary' : 'onboarding-btn-secondary'} wt-preview-btn" data-sd-tab="daten">Daten zusammenfassen</button>
                <button type="button" class="${studioDashState.tab === 'auslastung' ? 'onboarding-btn-primary' : 'onboarding-btn-secondary'} wt-preview-btn" data-sd-tab="auslastung">Auslastung</button>
                <button type="button" class="${studioDashState.tab === 'tickets' ? 'onboarding-btn-primary' : 'onboarding-btn-secondary'} wt-preview-btn" data-sd-tab="tickets">Tickets &amp; Anrufe</button>
                ${hasFinance ? `<button type="button" class="${studioDashState.tab === 'finanzen' ? 'onboarding-btn-primary' : 'onboarding-btn-secondary'} wt-preview-btn" data-sd-tab="finanzen">Finanzen-Kurzüberblick</button>` : ''}
            </div>

            ${tabBodyHtml}
        </div>
    `;

    document.getElementById('fkSdStudioSelect')?.addEventListener('change', e => {
        studioDashState.studio = e.target.value;
        renderStudioDashboardTopicsView();
    });
    document.getElementById('fkSdPeriodSelect')?.addEventListener('change', e => {
        studioDashState.period = e.target.value;
        renderStudioDashboardTopicsView();
    });
    document.getElementById('fkSdRefreshBtn')?.addEventListener('click', () => renderStudioDashboardTopicsView());
    placeholderText.querySelectorAll('[data-sd-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
            studioDashState.tab = btn.getAttribute('data-sd-tab') || 'daten';
            renderStudioDashboardTopicsView();
        });
    });
    placeholderText.querySelectorAll('[data-sd-nav]').forEach(btn => {
        btn.addEventListener('click', () => {
            const raw = btn.getAttribute('data-sd-nav') || '';
            const parts = raw.split(':');
            if (parts.length === 2) selectPlatform(parts[0], parts[1]);
        });
    });
}

function renderDashboard() {
    renderStudioDashboardTopicsView('daten');
}

function renderDataSummary() {
    renderStudioDashboardTopicsView('daten');
}

function initStudios() {
    // Legacy studioSubNav entfernt — Studios werden direkt in renderStudiosManagement() gerendert.
}

function toggleStudioSelection() {
    // Legacy studioSubNav entfernt.
}

function updateStudioView() {
    renderStudiosManagement();
}

window.openStudioCreateForm = function() {
    editingStudioDocId = null;
    showView('studio-hinzufuegen');
};

window.openStudioEditForm = function(docId) {
    editingStudioDocId = String(docId || '').trim() || null;
    showView('studio-hinzufuegen');
};

window.searchStudiosList = function(val) {
    studioSearchTerm = String(val || '');
    const activeEl = document.activeElement;
    const selStart = activeEl && activeEl.id === 'studioSearchInput' ? activeEl.selectionStart : null;
    renderStudiosManagement();
    if (selStart !== null) {
        const input = document.getElementById('studioSearchInput');
        if (input) {
            input.focus();
            try { input.setSelectionRange(selStart, selStart); } catch (_) {}
        }
    }
};

window.refreshStudiosFromCloud = async function() {
    studiosSyncMeta.loading = true;
    studiosSyncMeta.error = '';
    renderStudiosManagement();
    try {
        if (!window.FKCloud || typeof window.FKCloud.getAllStudiosAdmin !== 'function') {
            throw new Error('Cloud-Verbindung (FKCloud) ist nicht bereit.');
        }
        const list = await window.FKCloud.getAllStudiosAdmin();
        CLOUD_STUDIOS = Array.isArray(list) ? list : [];
        window.CLOUD_STUDIOS = CLOUD_STUDIOS;
        STUDIOS = CLOUD_STUDIOS.map(s => s.name);
        studiosSyncMeta = {
            source: 'Cloud (studios)',
            syncedAt: Date.now(),
            loading: false,
            error: ''
        };
    } catch (err) {
        studiosSyncMeta = {
            source: 'Cloud (studios)',
            syncedAt: studiosSyncMeta.syncedAt,
            loading: false,
            error: (err && err.message) ? err.message : String(err || 'Studios konnten nicht geladen werden')
        };
    }
    renderStudiosManagement();
};

let pendingDeleteStudioDocId = null;
let studioHoursRules = [];

const STUDIO_WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function parseOpeningHoursToState(rawText) {
    const text = String(rawText || '').trim();
    if (/24\s*\/\s*7|rund um die uhr/i.test(text)) {
        return { is247: true, allWeek: true, dayFrom: 'Mo', dayTo: 'So', timeFrom: '06:00', timeTo: '23:00', rules: [] };
    }
    const parts = text ? text.split(/\s*\|\s*|\s*;\s*/).map(p => p.trim()).filter(Boolean) : [];
    const parsedRules = [];
    const re = /^(Mo|Di|Mi|Do|Fr|Sa|So)(?:\s*[–\-]\s*(Mo|Di|Mi|Do|Fr|Sa|So))?\s*:\s*(\d{2}:\d{2})\s*[–\-]\s*(\d{2}:\d{2})$/i;
    for (const part of parts) {
        const m = part.match(re);
        if (m) {
            const normDay = d => STUDIO_WEEKDAYS.find(w => w.toLowerCase() === String(d || '').toLowerCase()) || 'Mo';
            const dFrom = normDay(m[1]);
            const dTo = m[2] ? normDay(m[2]) : dFrom;
            parsedRules.push({ dayFrom: dFrom, dayTo: dTo, timeFrom: m[3], timeTo: m[4] });
        }
    }
    if (parsedRules.length === 1) {
        const r = parsedRules[0];
        return {
            is247: false,
            allWeek: r.dayFrom === 'Mo' && r.dayTo === 'So',
            dayFrom: r.dayFrom,
            dayTo: r.dayTo,
            timeFrom: r.timeFrom,
            timeTo: r.timeTo,
            rules: []
        };
    }
    if (parsedRules.length > 1) {
        return {
            is247: false,
            allWeek: false,
            dayFrom: 'Mo',
            dayTo: 'Fr',
            timeFrom: '06:00',
            timeTo: '23:00',
            rules: parsedRules
        };
    }
    return { is247: false, allWeek: true, dayFrom: 'Mo', dayTo: 'So', timeFrom: '06:00', timeTo: '23:00', rules: [] };
}

function formatStudioHoursRule(r) {
    const dayLabel = r.dayFrom === r.dayTo ? r.dayFrom : `${r.dayFrom}–${r.dayTo}`;
    return `${dayLabel}: ${r.timeFrom || '06:00'} – ${r.timeTo || '23:00'}`;
}

window.syncStudioHoursBuilderUI = function() {
    const cb247 = document.getElementById('studio247Check');
    const cbWeek = document.getElementById('studioAllWeekCheck');
    const selFrom = document.getElementById('studioDayFrom');
    const selTo = document.getElementById('studioDayTo');
    const inpTFrom = document.getElementById('studioTimeFrom');
    const inpTTo = document.getElementById('studioTimeTo');
    const addBtn = document.getElementById('studioAddHoursRuleBtn');
    const hiddenInput = document.getElementById('studioHoursInput');
    const previewEl = document.getElementById('studioHoursPreview');
    const chipsEl = document.getElementById('studioHoursChips');

    const is247 = !!(cb247 && cb247.checked);
    const allWeek = !!(cbWeek && cbWeek.checked);

    if (allWeek && selFrom && selTo) {
        selFrom.value = 'Mo';
        selTo.value = 'So';
    }

    if (cbWeek) cbWeek.disabled = is247;
    if (selFrom) selFrom.disabled = is247 || allWeek;
    if (selTo) selTo.disabled = is247 || allWeek;
    if (inpTFrom) inpTFrom.disabled = is247;
    if (inpTTo) inpTTo.disabled = is247;
    if (addBtn) addBtn.disabled = is247;

    let finalStr = '';
    if (is247) {
        finalStr = '24/7 (Rund um die Uhr)';
    } else if (studioHoursRules.length > 0) {
        finalStr = studioHoursRules.map(formatStudioHoursRule).join(' | ');
    } else {
        const curRule = {
            dayFrom: allWeek ? 'Mo' : (selFrom ? selFrom.value : 'Mo'),
            dayTo: allWeek ? 'So' : (selTo ? selTo.value : 'So'),
            timeFrom: (inpTFrom && inpTFrom.value) || '06:00',
            timeTo: (inpTTo && inpTTo.value) || '23:00'
        };
        finalStr = formatStudioHoursRule(curRule);
    }

    if (hiddenInput) hiddenInput.value = finalStr;
    if (previewEl) {
        previewEl.innerHTML = `<strong>Gespeicherte Öffnungszeiten:</strong> ${escapeHomeHtml(finalStr)}`;
    }
    if (chipsEl) {
        if (is247 || studioHoursRules.length === 0) {
            chipsEl.innerHTML = '';
        } else {
            chipsEl.innerHTML = studioHoursRules.map((r, idx) => `
                <span class="studio-hours-chip">
                    ${escapeHomeHtml(formatStudioHoursRule(r))}
                    <button type="button" title="Entfernen" onclick="removeStudioHoursRule(${idx})">×</button>
                </span>
            `).join('');
        }
    }
};

window.addStudioHoursRule = function() {
    const cb247 = document.getElementById('studio247Check');
    if (cb247 && cb247.checked) return;
    const cbWeek = document.getElementById('studioAllWeekCheck');
    const selFrom = document.getElementById('studioDayFrom');
    const selTo = document.getElementById('studioDayTo');
    const inpTFrom = document.getElementById('studioTimeFrom');
    const inpTTo = document.getElementById('studioTimeTo');
    const allWeek = !!(cbWeek && cbWeek.checked);
    studioHoursRules.push({
        dayFrom: allWeek ? 'Mo' : (selFrom ? selFrom.value : 'Mo'),
        dayTo: allWeek ? 'So' : (selTo ? selTo.value : 'So'),
        timeFrom: (inpTFrom && inpTFrom.value) || '06:00',
        timeTo: (inpTTo && inpTTo.value) || '23:00'
    });
    if (cbWeek) cbWeek.checked = false;
    window.syncStudioHoursBuilderUI();
};

window.removeStudioHoursRule = function(idx) {
    studioHoursRules = studioHoursRules.filter((_, i) => i !== idx);
    window.syncStudioHoursBuilderUI();
};

window.requestDeleteStudioEntry = function(docId) {
    pendingDeleteStudioDocId = String(docId || '');
    renderStudiosManagement();
};

window.cancelDeleteStudioEntry = function() {
    pendingDeleteStudioDocId = null;
    renderStudiosManagement();
};

window.deleteStudioEntry = async function(docId) {
    pendingDeleteStudioDocId = null;
    try {
        if (!window.FKCloud || typeof window.FKCloud.deleteStudioAdmin !== 'function') {
            throw new Error('Cloud-Verbindung (FKCloud) ist nicht bereit.');
        }
        await window.FKCloud.deleteStudioAdmin(docId);
        CLOUD_STUDIOS = CLOUD_STUDIOS.filter(s => s.docId !== docId);
        window.CLOUD_STUDIOS = CLOUD_STUDIOS;
        STUDIOS = CLOUD_STUDIOS.map(s => s.name);
        studiosSyncMeta.syncedAt = Date.now();
        studiosSyncMeta.error = '';
        renderStudiosManagement();
    } catch (err) {
        studiosSyncMeta.error = 'Löschen fehlgeschlagen: ' + ((err && err.message) ? err.message : String(err));
        renderStudiosManagement();
    }
};

window.handleStudioBannerFileUpload = async function(fileInput) {
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!file) return;
    const statusEl = document.getElementById('studioFormStatus');
    const urlInput = document.getElementById('studioBannerUrlInput');
    const previewImg = document.getElementById('studioBannerPreview');
    if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#eff6ff';
        statusEl.style.color = '#1e3a8a';
        statusEl.style.border = '1px solid #bfdbfe';
        statusEl.textContent = 'Lade Studio-Foto in die Cloud hoch...';
    }
    try {
        if (!window.FKCloud || typeof window.FKCloud.uploadBannerMedia !== 'function') {
            throw new Error('Cloud-Upload (uploadBannerMedia) ist nicht verfügbar.');
        }
        const res = await window.FKCloud.uploadBannerMedia(file, 'studios');
        const uploadedUrl = (res && (res.url || res.previewUrl)) ? String(res.url || res.previewUrl) : '';
        if (!uploadedUrl) throw new Error('Keine Bild-URL vom Upload erhalten.');
        if (urlInput) urlInput.value = uploadedUrl;
        if (previewImg) {
            previewImg.src = uploadedUrl;
            previewImg.style.display = 'block';
        }
        if (statusEl) {
            statusEl.style.background = '#f0fdf4';
            statusEl.style.color = '#166534';
            statusEl.style.border = '1px solid #bbf7d0';
            statusEl.textContent = 'Studio-Foto hochgeladen. Jetzt auf „Studio in Cloud speichern“ klicken.';
        }
    } catch (err) {
        if (statusEl) {
            statusEl.style.background = '#fef2f2';
            statusEl.style.color = '#991b1b';
            statusEl.style.border = '1px solid #fecaca';
            statusEl.textContent = 'Foto-Upload fehlgeschlagen: ' + ((err && err.message) ? err.message : String(err));
        }
    }
};

function parseStudioAddressParts(fullAddr) {
    const raw = String(fullAddr || '').trim();
    if (!raw) return { street: '', houseNo: '', zip: '', city: '' };
    const parts = raw.split(',').map(p => p.trim()).filter(Boolean);
    const line1 = parts[0] || '';
    const line2 = parts.slice(1).join(', ').trim();

    let street = line1;
    let houseNo = '';
    const m1 = line1.match(/^(.+?)\s+(\d+[a-zA-Z0-9\-\/]*)$/);
    if (m1) {
        street = m1[1].trim();
        houseNo = m1[2].trim();
    }

    let zip = '';
    let city = line2;
    const m2 = line2.match(/^(\d{5})\s+(.+)$/);
    if (m2) {
        zip = m2[1].trim();
        city = m2[2].trim();
    }
    return { street, houseNo, zip, city };
}

function buildStudioAddressString() {
    const street = String(document.getElementById('studioStreetInput')?.value || '').trim();
    const houseNo = String(document.getElementById('studioHouseNoInput')?.value || '').trim();
    const zip = String(document.getElementById('studioZipInput')?.value || '').trim();
    const city = String(document.getElementById('studioCityInput')?.value || '').trim();
    const line1 = [street, houseNo].filter(Boolean).join(' ').trim();
    const line2 = [zip, city].filter(Boolean).join(' ').trim();
    return [line1, line2].filter(Boolean).join(', ');
}

function extractLatLngFromGoogleMapsUrl(url) {
    const s = String(url || '').trim();
    if (!s) return null;
    // Priorität 1: exakter Pin (!3dLAT!4dLNG) aus Google-Maps-Ortslinks
    const pinMatches = [...s.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
    if (pinMatches.length > 0) {
        const last = pinMatches[pinMatches.length - 1];
        const lat = Number(last[1]);
        const lng = Number(last[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    // Priorität 2: Kartenmittelpunkt (@LAT,LNG)
    const atMatch = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (atMatch) {
        const lat = Number(atMatch[1]);
        const lng = Number(atMatch[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    // Priorität 3: ?q=LAT,LNG oder ll=LAT,LNG
    const qMatch = s.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (qMatch) {
        const lat = Number(qMatch[1]);
        const lng = Number(qMatch[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    return null;
}

function buildAutoGoogleMapsUrl(name, address) {
    const query = [name, address].filter(Boolean).join(', ').trim();
    if (!query) return '';
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
}

window.openStudioGoogleMapsHelper = function() {
    const mapsInput = String(document.getElementById('studioMapsUrlInput')?.value || '').trim();
    const name = String(document.getElementById('studioNameInput')?.value || '').trim();
    const address = buildStudioAddressString();
    let targetUrl = 'https://www.google.com/maps';
    if (/^https?:\/\//i.test(mapsInput)) {
        targetUrl = mapsInput;
    } else {
        const autoUrl = buildAutoGoogleMapsUrl(name, address);
        if (autoUrl) targetUrl = autoUrl;
    }
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
};

window.syncStudioMapsPreview = function(fromMapsInput) {
    const name = String(document.getElementById('studioNameInput')?.value || '').trim();
    const address = buildStudioAddressString();
    const mapsInput = document.getElementById('studioMapsUrlInput');
    const latInput = document.getElementById('studioLatInput');
    const lngInput = document.getElementById('studioLngInput');
    const pinBar = document.getElementById('studioPinStatusBar');

    if (fromMapsInput && mapsInput && mapsInput.value.trim()) {
        const extracted = extractLatLngFromGoogleMapsUrl(mapsInput.value.trim());
        if (extracted) {
            if (latInput) latInput.value = extracted.lat.toFixed(6);
            if (lngInput) lngInput.value = extracted.lng.toFixed(6);
        }
    }

    const effectiveMapsUrl = (mapsInput && mapsInput.value.trim()) || buildAutoGoogleMapsUrl(name, address);
    const latVal = Number(String(latInput?.value || '').replace(',', '.').trim());
    const lngVal = Number(String(lngInput?.value || '').replace(',', '.').trim());
    const hasCoords = Number.isFinite(latVal) && Number.isFinite(lngVal) && (latVal !== 0 || lngVal !== 0);

    if (pinBar) {
        const coordLabel = hasCoords
            ? `<strong style="color:#16a34a;">Map-Pin bereit:</strong> ${latVal.toFixed(5)}, ${lngVal.toFixed(5)}`
            : `<strong>Map-Pin:</strong> wird beim Speichern automatisch aus Adresse / Google-Maps-Link ermittelt`;
        const linkHtml = effectiveMapsUrl
            ? ` · <a href="${escapeHomeHtml(effectiveMapsUrl)}" target="_blank" rel="noopener" style="color:#dc2626;font-weight:700;text-decoration:none;">In Google Maps prüfen</a>`
            : '';
        pinBar.innerHTML = `${coordLabel}${linkHtml}`;
    }
};

window.resolveStudioMapPinFromAddress = async function(silent) {
    const mapsUrl = String(document.getElementById('studioMapsUrlInput')?.value || '').trim();
    const latInput = document.getElementById('studioLatInput');
    const lngInput = document.getElementById('studioLngInput');
    const pinBar = document.getElementById('studioPinStatusBar');

    const extracted = extractLatLngFromGoogleMapsUrl(mapsUrl);
    if (extracted) {
        if (latInput) latInput.value = extracted.lat.toFixed(6);
        if (lngInput) lngInput.value = extracted.lng.toFixed(6);
        window.syncStudioMapsPreview(false);
        return extracted;
    }

    const street = String(document.getElementById('studioStreetInput')?.value || '').trim();
    const houseNo = String(document.getElementById('studioHouseNoInput')?.value || '').trim();
    const zip = String(document.getElementById('studioZipInput')?.value || '').trim();
    const city = String(document.getElementById('studioCityInput')?.value || '').trim();
    const fullAddr = buildStudioAddressString();
    if (!fullAddr) {
        if (!silent && pinBar) {
            pinBar.innerHTML = '<strong style="color:#b91c1c;">Bitte zuerst Straße, Hausnummer, PLZ oder Stadt eingeben (oder Google-Maps-Link einfügen).</strong>';
        }
        return null;
    }

    if (!silent && pinBar) {
        pinBar.innerHTML = 'Ermittle genaue Map-Koordinaten aus der Adresse...';
    }

    try {
        const params = new URLSearchParams({ format: 'json', limit: '1', countrycodes: 'de' });
        if (street || houseNo) params.set('street', [street, houseNo].filter(Boolean).join(' '));
        if (zip) params.set('postalcode', zip);
        if (city) params.set('city', city);
        let resp = await fetch('https://nominatim.openstreetmap.org/search?' + params.toString(), {
            headers: { 'Accept': 'application/json' }
        });
        let data = resp.ok ? await resp.json() : [];
        if (!Array.isArray(data) || data.length === 0) {
            const fallbackParams = new URLSearchParams({ format: 'json', limit: '1', q: fullAddr + ', Deutschland' });
            resp = await fetch('https://nominatim.openstreetmap.org/search?' + fallbackParams.toString(), {
                headers: { 'Accept': 'application/json' }
            });
            data = resp.ok ? await resp.json() : [];
        }
        if (Array.isArray(data) && data.length > 0) {
            const lat = Number(data[0].lat);
            const lng = Number(data[0].lon);
            if (Number.isFinite(lat) && Number.isFinite(lng)) {
                if (latInput) latInput.value = lat.toFixed(6);
                if (lngInput) lngInput.value = lng.toFixed(6);
                window.syncStudioMapsPreview(false);
                return { lat, lng };
            }
        }
        if (!silent && pinBar) {
            pinBar.innerHTML = '<strong style="color:#b45309;">Adresse nicht automatisch aufgelöst — Google-Maps-Link mit Pin oder Koordinaten manuell prüfen.</strong>';
        }
    } catch (_) {
        if (!silent) window.syncStudioMapsPreview(false);
    }
    return null;
};

window.saveStudioFormSubmission = async function(ev) {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    if (typeof window.syncStudioHoursBuilderUI === 'function') window.syncStudioHoursBuilderUI();
    const statusEl = document.getElementById('studioFormStatus');
    const saveBtn = document.getElementById('studioFormSaveBtn');
    const docIdInput = document.getElementById('studioDocIdInput');
    const name = String(document.getElementById('studioNameInput')?.value || '').trim();
    const street = String(document.getElementById('studioStreetInput')?.value || '').trim();
    const houseNumber = String(document.getElementById('studioHouseNoInput')?.value || '').trim();
    const zipCode = String(document.getElementById('studioZipInput')?.value || '').trim();
    const city = String(document.getElementById('studioCityInput')?.value || '').trim();
    const address = buildStudioAddressString();
    const zipVal = zipCode;
    const phone = String(document.getElementById('studioPhoneInput')?.value || '').trim();
    const website = String(document.getElementById('studioWebsiteInput')?.value || '').trim();
    const openingHours = String(document.getElementById('studioHoursInput')?.value || '').trim();
    const existingDocId = String(docIdInput?.value || '').trim();
    const existingStudio = existingDocId ? CLOUD_STUDIOS.find(s => s.docId === existingDocId) : null;
    const occupancy = existingStudio && existingStudio.occupancy ? String(existingStudio.occupancy) : '';
    const mapsInputVal = String(document.getElementById('studioMapsUrlInput')?.value || '').trim();
    const googleMapsUrl = mapsInputVal || buildAutoGoogleMapsUrl(name, address);
    const reviewUrl = String(document.getElementById('studioReviewUrlInput')?.value || '').trim();
    const bannerImageUrl = existingStudio && existingStudio.bannerImageUrl ? String(existingStudio.bannerImageUrl) : '';

    if (!name) {
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#fef2f2';
            statusEl.style.color = '#991b1b';
            statusEl.style.border = '1px solid #fecaca';
            statusEl.textContent = 'Bitte einen Studio-Namen angeben.';
        }
        return;
    }

    if (zipVal && !/^\d{5}$/.test(zipVal)) {
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#fef2f2';
            statusEl.style.color = '#991b1b';
            statusEl.style.border = '1px solid #fecaca';
            statusEl.textContent = 'Die PLZ muss genau 5 Ziffern enthalten (wie bei der Mitgliedschaftserstellung).';
        }
        return;
    }

    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Ermittle Standort & speichert...';
    }
    if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#eff6ff';
        statusEl.style.color = '#1e3a8a';
        statusEl.style.border = '1px solid #bfdbfe';
        statusEl.textContent = 'Prüfe Google-Maps-Position und speichere Studio in der Cloud (Firestore "studios")...';
    }

    // Automatisch Pin-Koordinaten aus Google-Maps-Link oder Adresse ermitteln, falls noch leer
    let latRaw = String(document.getElementById('studioLatInput')?.value || '').replace(',', '.').trim();
    let lngRaw = String(document.getElementById('studioLngInput')?.value || '').replace(',', '.').trim();
    const fromMaps = extractLatLngFromGoogleMapsUrl(mapsInputVal);
    if (fromMaps && (!latRaw || !lngRaw)) {
        latRaw = String(fromMaps.lat);
        lngRaw = String(fromMaps.lng);
    }
    if ((!latRaw || !lngRaw) && address) {
        const resolved = await window.resolveStudioMapPinFromAddress(true);
        if (resolved) {
            latRaw = String(resolved.lat);
            lngRaw = String(resolved.lng);
        }
    }

    const latitude = latRaw ? Number(latRaw) : 0;
    const longitude = lngRaw ? Number(lngRaw) : 0;
    if ((latRaw && !Number.isFinite(latitude)) || (lngRaw && !Number.isFinite(longitude))) {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = editingStudioDocId ? 'Änderungen speichern' : 'Studio in Cloud speichern';
        }
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#fef2f2';
            statusEl.style.color = '#991b1b';
            statusEl.style.border = '1px solid #fecaca';
            statusEl.textContent = 'Bitte gültige Zahlen für Breitengrad und Längengrad eingeben.';
        }
        return;
    }

    try {
        if (!window.FKCloud || typeof window.FKCloud.saveStudioAdmin !== 'function') {
            throw new Error('Cloud-Verbindung (FKCloud.saveStudioAdmin) ist nicht bereit.');
        }
        const saved = await window.FKCloud.saveStudioAdmin({
            docId: existingDocId || undefined,
            name,
            street,
            houseNumber,
            zipCode,
            city,
            address,
            phone,
            website,
            openingHours: openingHours || 'Mo–So: 06:00 – 23:00',
            occupancy,
            latitude,
            longitude,
            googleMapsUrl,
            reviewUrl,
            bannerImageUrl
        });
        const idx = CLOUD_STUDIOS.findIndex(s => s.docId === saved.docId);
        if (idx >= 0) CLOUD_STUDIOS[idx] = saved;
        else CLOUD_STUDIOS.push(saved);
        CLOUD_STUDIOS.sort((a, b) => a.name.localeCompare(b.name, 'de'));
        window.CLOUD_STUDIOS = CLOUD_STUDIOS;
        STUDIOS = CLOUD_STUDIOS.map(s => s.name);
        studiosSyncMeta.syncedAt = Date.now();
        studiosSyncMeta.error = '';
        editingStudioDocId = null;
        showView('studios');
    } catch (err) {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = editingStudioDocId ? 'Änderungen speichern' : 'Studio in Cloud speichern';
        }
        if (statusEl) {
            statusEl.style.display = 'block';
            statusEl.style.background = '#fef2f2';
            statusEl.style.color = '#991b1b';
            statusEl.style.border = '1px solid #fecaca';
            statusEl.textContent = 'Speichern fehlgeschlagen: ' + ((err && err.message) ? err.message : String(err));
        }
    }
};

function renderStudiosManagement() {
    const q = studioSearchTerm.trim().toLowerCase();
    const filtered = CLOUD_STUDIOS.filter(s => {
        if (!q) return true;
        return (
            String(s.name || '').toLowerCase().includes(q) ||
            String(s.address || '').toLowerCase().includes(q) ||
            String(s.phone || '').toLowerCase().includes(q)
        );
    });

    const errBanner = studiosSyncMeta.error ? `
        <div role="alert" style="margin-bottom:14px;padding:10px 14px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:13px;font-weight:600;">
            Cloud-Listener-Fehler (studios): ${escapeHomeHtml(studiosSyncMeta.error)}
        </div>
    ` : '';

    const rowsHtml = filtered.length > 0 ? filtered.map(s => {
        const coordsText = (s.latitude || s.longitude)
            ? `${Number(s.latitude).toFixed(4)}, ${Number(s.longitude).toFixed(4)}`
            : 'Nicht hinterlegt';
        const thumbHtml = s.bannerImageUrl
            ? `<img src="${escapeHomeHtml(s.bannerImageUrl)}" alt="${escapeHomeHtml(s.name)}" style="width:44px;height:32px;object-fit:cover;border-radius:6px;border:1px solid #e2e8f0;flex-shrink:0;" onerror="this.style.display='none'">`
            : `<div style="width:44px;height:32px;border-radius:6px;background:#f1f5f9;border:1px solid #e2e8f0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#64748b;flex-shrink:0;">FK</div>`;
        const linksHtml = [
            s.googleMapsUrl ? `<a href="${escapeHomeHtml(s.googleMapsUrl)}" target="_blank" rel="noopener" style="color:#b91c1c;font-weight:600;text-decoration:none;font-size:12px;">Maps</a>` : '',
            s.reviewUrl ? `<a href="${escapeHomeHtml(s.reviewUrl)}" target="_blank" rel="noopener" style="color:#1e40af;font-weight:600;text-decoration:none;font-size:12px;">Bewertung</a>` : ''
        ].filter(Boolean).join(' · ') || '<span style="color:#94a3b8;font-size:12px;">—</span>';
        const safeDoc = escapeHomeHtml(s.docId).replace(/'/g, '&#39;');
        const isConfirming = pendingDeleteStudioDocId === s.docId;
        const actionHtml = isConfirming
            ? `<button type="button" class="toggle-btn" style="padding:6px 10px;font-size:12px;margin-right:6px;background:#dc2626;color:#fff;border:1px solid #dc2626;" onclick="deleteStudioEntry('${safeDoc}')">Wirklich löschen</button>
               <button type="button" class="toggle-btn" style="padding:6px 10px;font-size:12px;" onclick="cancelDeleteStudioEntry()">Abbrechen</button>`
            : `<button type="button" class="toggle-btn" style="padding:6px 10px;font-size:12px;margin-right:6px;" onclick="openStudioEditForm('${safeDoc}')">Bearbeiten</button>
               <button type="button" class="toggle-btn" style="padding:6px 10px;font-size:12px;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;" onclick="requestDeleteStudioEntry('${safeDoc}')">Löschen</button>`;
        return `
            <tr>
                <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                        ${thumbHtml}
                        <div>
                            <div style="font-weight:700;color:inherit;">${escapeHomeHtml(s.name)}</div>
                            <div style="font-size:11px;color:#64748b;">ID: ${escapeHomeHtml(s.docId)}</div>
                        </div>
                    </div>
                </td>
                <td>
                    <div>${escapeHomeHtml(s.address || 'Keine Adresse')}</div>
                    <div style="font-size:12px;color:#64748b;">${escapeHomeHtml(s.phone || 'Keine Telefonnummer')}</div>
                </td>
                <td>${escapeHomeHtml(s.openingHours || '—')}</td>
                <td><span class="status-badge status-active">${escapeHomeHtml(s.occupancy || 'Aktiv')}</span></td>
                <td>
                    <div style="font-size:12px;color:#475569;">${escapeHomeHtml(coordsText)}</div>
                    <div>${linksHtml}</div>
                </td>
                <td style="white-space:nowrap;">${actionHtml}</td>
            </tr>
        `;
    }).join('') : `
        <tr>
            <td colspan="6" style="text-align:center;padding:34px 16px;color:#64748b;">
                ${CLOUD_STUDIOS.length === 0
                    ? `<div style="font-weight:700;margin-bottom:6px;">Noch keine Studios angelegt</div>
                       <div style="font-size:13px;margin-bottom:14px;">Die vorgegebenen Beispiel-Studios wurden entfernt. Lege jetzt über „Studio hinzufügen“ deinen ersten Standort direkt in der Cloud an.</div>
                       <button type="button" class="toggle-btn active" onclick="openStudioCreateForm()">+ Erstes Studio hinzufügen</button>`
                    : `<div>Keine Studios für „${escapeHomeHtml(studioSearchTerm)}“ gefunden.</div>`}
            </td>
        </tr>
    `;

    placeholderText.innerHTML = `
        <div class="studios-management-view" style="text-align:left;max-width:1180px;margin:0 auto;padding:6px 4px 24px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:16px;">
                <div>
                    <h2 style="margin:0 0 4px;font-size:22px;">Studios</h2>
                    <div style="font-size:12px;color:#64748b;">
                        <strong>${CLOUD_STUDIOS.length}</strong> ${CLOUD_STUDIOS.length === 1 ? 'Studio' : 'Studios'} (Gefiltert: ${filtered.length}) · Quelle: ${escapeHomeHtml(studiosSyncMeta.source)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(studiosSyncMeta.syncedAt))}${studiosSyncMeta.loading ? ' · Lädt...' : ''}
                    </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="toggle-btn" onclick="openStudioManagerMap()">Studios- &amp; Heatmap-Karte</button>
                    <button type="button" class="toggle-btn" onclick="refreshStudiosFromCloud()">Aktualisieren</button>
                    <button type="button" class="toggle-btn active" onclick="openStudioCreateForm()">+ Studio hinzufügen</button>
                </div>
            </div>

            ${errBanner}

            <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
                <input id="studioSearchInput" type="text" placeholder="Studios suchen (Name, Adresse, Telefon)..." value="${escapeHomeHtml(studioSearchTerm)}" oninput="searchStudiosList(this.value)" style="flex:1;min-width:240px;max-width:440px;">
            </div>

            <div class="table-scroll-wrapper" style="border:1px solid #e2e8f0;border-radius:12px;overflow:auto;">
                <table class="data-table" style="width:100%;margin:0;">
                    <thead>
                        <tr>
                            <th>Studio</th>
                            <th>Adresse &amp; Kontakt</th>
                            <th>Öffnungszeiten</th>
                            <th>Auslastung</th>
                            <th>Standort &amp; Links</th>
                            <th>Aktionen</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

window.openStudioManagerMap = function openStudioManagerMap() {
    placeholderText.innerHTML = `
        <div class="studios-map-manager-wrap" style="text-align:left;max-width:1180px;margin:0 auto;padding:6px 4px 18px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
                <div>
                    <h2 style="margin:0 0 2px;font-size:20px;">Studios- &amp; Heatmap-Karte (Studio Manager)</h2>
                    <div style="font-size:12px;color:#64748b;">Gleiche Map-Logik wie Member-App — zeigt Studios, Live-Wetter, 3D-Globus und anonymisierte Heatmap (ab 3 Personen). Keine privaten Kundenstandorte.</div>
                </div>
                <button type="button" class="toggle-btn" onclick="renderStudiosManagement()">Zurück zur Studio-Liste</button>
            </div>
            <div id="wtUnifiedMapHost" style="width:100%;height:560px;border-radius:14px;overflow:hidden;border:1px solid #1f2937;background:#070a12;"></div>
        </div>
    `;
    const host = document.getElementById('wtUnifiedMapHost');
    if (host && window.FKUnifiedMap && typeof window.FKUnifiedMap.init === 'function') {
        window.FKUnifiedMap.init({
            hostEl: host,
            getBrandProfile: () => (window.FKBrandHub && typeof window.FKBrandHub.getBrandDisplay === 'function' ? window.FKBrandHub.getBrandDisplay() : null),
            getStudiosData: () => CLOUD_STUDIOS.map(s => ({
                docId: s.docId,
                name: s.name,
                address: s.address,
                street: s.street || '',
                houseNumber: s.houseNumber || '',
                zipCode: s.zipCode || '',
                city: s.city || '',
                phone: s.phone,
                occupancy: s.occupancy,
                openingHours: s.openingHours,
                bannerImageUrl: s.bannerImageUrl,
                googleMapsUrl: s.googleMapsUrl,
                reviewUrl: s.reviewUrl,
                lat: s.latitude,
                lng: s.longitude,
                updatedAt: s.updatedAt
            })),
            getCurrentUser: () => null,
            isCloudConnected: () => true,
            getFriends: () => [],
            getActiveCheckIn: () => null,
            isAdminManager: true,
            onOpenMapApiSettings: () => selectPlatform('einstellungen', 'einstellungen-karten-api'),
            onClose: () => renderStudiosManagement(),
            toast: msg => { if (typeof showToast === 'function') showToast(msg); }
        });
        window.FKUnifiedMap.setStudiosMeta({
            source: studiosSyncMeta.source || 'Cloud (studios)',
            syncedAt: studiosSyncMeta.syncedAt || Date.now(),
            error: studiosSyncMeta.error || ''
        });
        window.FKUnifiedMap.open('manager', host);
    }
};

function renderStudioFormView(editDocId) {
    const existing = editDocId ? CLOUD_STUDIOS.find(s => s.docId === editDocId) : null;
    const isEdit = !!existing;
    const hrsState = parseOpeningHoursToState(existing ? existing.openingHours : 'Mo–So: 06:00 – 23:00');
    const parsedFallback = parseStudioAddressParts(existing ? existing.address : '');
    const addrParts = {
        street: (existing && existing.street) ? String(existing.street) : parsedFallback.street,
        houseNo: (existing && existing.houseNumber) ? String(existing.houseNumber) : parsedFallback.houseNo,
        zip: (existing && existing.zipCode) ? String(existing.zipCode) : parsedFallback.zip,
        city: (existing && existing.city) ? String(existing.city) : parsedFallback.city
    };
    const healedFromLegacy = !!(existing && existing.address && !existing.street && !existing.houseNumber && !existing.zipCode && !existing.city);
    studioHoursRules = hrsState.rules.slice();

    const dayOpts = (selected) => STUDIO_WEEKDAYS.map(d => `<option value="${d}" ${d === selected ? 'selected' : ''}>${d}</option>`).join('');
    const externalLinkSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

    placeholderText.innerHTML = `
        <div class="studio-form-view" style="text-align:left;max-width:860px;margin:0 auto;padding:6px 4px 28px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
                <div>
                    <h2 style="margin:0 0 4px;font-size:22px;">${isEdit ? 'Studio bearbeiten' : 'Studio hinzufügen'}</h2>
                    <div style="font-size:12px;color:#64748b;">Speichert direkt in Firestore („studios“) — getrennte Adresse &amp; Google-Maps-Pin landen automatisch in Studiomanager, WebApp und Android Community-Map.</div>
                </div>
                <button type="button" class="toggle-btn" onclick="showView('studios')">Zurück zu Studios</button>
            </div>

            <div id="studioFormStatus" role="alert" style="display:none;margin-bottom:14px;padding:10px 14px;border-radius:10px;font-size:13px;font-weight:600;"></div>
            ${healedFromLegacy ? `<div style="margin-bottom:12px;padding:9px 12px;border-radius:10px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;font-size:12px;font-weight:600;">Alte einzeilige Adresse („${escapeHomeHtml(existing.address)}“) wurde bestmöglich auf Straße, Hausnummer, PLZ und Stadt aufgeteilt — bitte kurz prüfen und speichern.</div>` : ''}

            <form id="studioCreateEditForm" class="studio-form-card" onsubmit="saveStudioFormSubmission(event)">
                <input type="hidden" id="studioDocIdInput" value="${escapeHomeHtml(existing ? existing.docId : '')}">
                <input type="hidden" id="studioHoursInput" value="${escapeHomeHtml(existing ? (existing.openingHours || 'Mo–So: 06:00 – 23:00') : 'Mo–So: 06:00 – 23:00')}">

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">
                    <div>
                        <label for="studioNameInput" style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">Studio-Name *</label>
                        <input id="studioNameInput" type="text" required placeholder="z. B. FitnessKind Köln-Süd" value="${escapeHomeHtml(existing ? existing.name : '')}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                    </div>
                    <div>
                        <label for="studioPhoneInput" style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">Telefonnummer (optional)</label>
                        <input id="studioPhoneInput" type="text" placeholder="z. B. +49 221 123456" value="${escapeHomeHtml(existing ? existing.phone : '')}" style="width:100%;">
                    </div>
                    <div>
                        <label for="studioWebsiteInput" style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">Studio-Webseite (optional)</label>
                        <input id="studioWebsiteInput" type="url" placeholder="z. B. https://dein-studio.de" value="${escapeHomeHtml(existing ? (existing.website || '') : '')}" style="width:100%;">
                    </div>
                </div>

                <div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
                        <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin:0;">Adresse (wie bei der Mitgliedschaftserstellung)</label>
                        <button type="button" id="studioAddressOpenMapsBtn" class="toggle-btn" onclick="openStudioGoogleMapsHelper()" title="Google Maps öffnen, Adresse suchen und Link kopieren" aria-label="Google Maps öffnen" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;font-size:12px;">
                            <span>Google Maps öffnen</span>
                            ${externalLinkSvg}
                        </button>
                    </div>
                    <div style="display:grid;gap:10px;">
                        <div style="display:flex;gap:12px;flex-wrap:wrap;">
                            <div style="flex:3;min-width:210px;">
                                <label for="studioStreetInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Straße</label>
                                <input id="studioStreetInput" type="text" placeholder="z. B. Musterstraße" value="${escapeHomeHtml(addrParts.street)}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                            </div>
                            <div style="flex:1;min-width:110px;">
                                <label for="studioHouseNoInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Hausnummer</label>
                                <input id="studioHouseNoInput" type="text" placeholder="z. B. 12a" value="${escapeHomeHtml(addrParts.houseNo)}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                            </div>
                        </div>
                        <div style="display:flex;gap:12px;flex-wrap:wrap;">
                            <div style="flex:1;min-width:120px;">
                                <label for="studioZipInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">PLZ</label>
                                <input id="studioZipInput" type="text" maxlength="5" placeholder="z. B. 50667" value="${escapeHomeHtml(addrParts.zip)}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                            </div>
                            <div style="flex:2;min-width:200px;">
                                <label for="studioCityInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Stadt</label>
                                <input id="studioCityInput" type="text" placeholder="z. B. Köln" value="${escapeHomeHtml(addrParts.city)}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                            </div>
                        </div>
                    </div>
                </div>

                <div>
                    <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">Google Maps &amp; Community-Map Pin</label>
                    <div class="studio-hours-box">
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">
                            <div>
                                <label for="studioMapsUrlInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Google Maps Link (optional — Icon öffnet Google Maps direkt)</label>
                                <div style="display:flex;align-items:stretch;gap:6px;">
                                    <input id="studioMapsUrlInput" type="url" placeholder="https://www.google.com/maps/place/..." value="${escapeHomeHtml(existing ? existing.googleMapsUrl : '')}" oninput="syncStudioMapsPreview(true)" onkeydown="if(event.key==='Enter'){event.preventDefault();syncStudioMapsPreview(true);resolveStudioMapPinFromAddress(false);}" style="flex:1;min-width:0;">
                                    <button type="button" id="studioOpenMapsBtn" class="toggle-btn" onclick="openStudioGoogleMapsHelper()" title="Google Maps öffnen (Adresse eingeben, Enter drücken &amp; Link kopieren)" aria-label="Google Maps im Browser öffnen" style="display:inline-flex;align-items:center;justify-content:center;width:38px;min-width:38px;padding:0;flex-shrink:0;">
                                        ${externalLinkSvg}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label for="studioReviewUrlInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Google Bewertungs-Link (optional)</label>
                                <input id="studioReviewUrlInput" type="url" placeholder="https://g.page/..." value="${escapeHomeHtml(existing ? existing.reviewUrl : '')}" style="width:100%;">
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                            <div id="studioPinStatusBar" class="studio-hours-preview" style="flex:1;min-width:220px;"></div>
                            <button type="button" class="toggle-btn" style="padding:7px 12px;font-size:12px;" onclick="resolveStudioMapPinFromAddress(false)">Map-Pin aus Adresse ermitteln</button>
                        </div>
                        <details style="font-size:12px;">
                            <summary style="cursor:pointer;font-weight:600;color:#64748b;">Koordinaten manuell prüfen / anpassen (optional)</summary>
                            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:8px;">
                                <div>
                                    <label for="studioLatInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Breitengrad (Latitude)</label>
                                    <input id="studioLatInput" type="text" placeholder="automatisch" value="${existing && existing.latitude ? escapeHomeHtml(String(existing.latitude)) : ''}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                                </div>
                                <div>
                                    <label for="studioLngInput" style="display:block;font-size:11.5px;font-weight:600;color:#64748b;margin-bottom:4px;">Längengrad (Longitude)</label>
                                    <input id="studioLngInput" type="text" placeholder="automatisch" value="${existing && existing.longitude ? escapeHomeHtml(String(existing.longitude)) : ''}" oninput="syncStudioMapsPreview(false)" style="width:100%;">
                                </div>
                            </div>
                        </details>
                    </div>
                </div>

                <div>
                    <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">Öffnungszeiten</label>
                    <div class="studio-hours-box">
                        <div class="studio-hours-row">
                            <span style="font-size:12.5px;font-weight:600;">Von</span>
                            <select id="studioDayFrom" onchange="syncStudioHoursBuilderUI()" style="min-width:74px;">${dayOpts(hrsState.dayFrom)}</select>
                            <span style="font-size:12.5px;font-weight:600;">bis</span>
                            <select id="studioDayTo" onchange="syncStudioHoursBuilderUI()" style="min-width:74px;">${dayOpts(hrsState.dayTo)}</select>
                            <label class="studio-hours-check" style="margin-left:6px;">
                                <input type="checkbox" id="studioAllWeekCheck" ${hrsState.allWeek ? 'checked' : ''} onchange="syncStudioHoursBuilderUI()">
                                <span>Gesamte Woche (Mo–So)</span>
                            </label>
                        </div>
                        <div class="studio-hours-row">
                            <span style="font-size:12.5px;font-weight:600;">Uhrzeit:</span>
                            <input type="time" id="studioTimeFrom" value="${escapeHomeHtml(hrsState.timeFrom)}" onchange="syncStudioHoursBuilderUI()" oninput="syncStudioHoursBuilderUI()">
                            <span style="font-size:12.5px;font-weight:600;">bis</span>
                            <input type="time" id="studioTimeTo" value="${escapeHomeHtml(hrsState.timeTo)}" onchange="syncStudioHoursBuilderUI()" oninput="syncStudioHoursBuilderUI()">
                            <button type="button" id="studioAddHoursRuleBtn" class="toggle-btn" style="padding:7px 11px;font-size:12px;" onclick="addStudioHoursRule()">+ Zeitregel hinzufügen</button>
                        </div>
                        <div id="studioHoursChips" class="studio-hours-chip-list"></div>
                        <div style="border-top:1px solid rgba(148,163,184,0.3);padding-top:9px;">
                            <label class="studio-hours-check">
                                <input type="checkbox" id="studio247Check" ${hrsState.is247 ? 'checked' : ''} onchange="syncStudioHoursBuilderUI()">
                                <span>24/7 Besuch möglich (Rund um die Uhr geöffnet)</span>
                            </label>
                        </div>
                        <div id="studioHoursPreview" class="studio-hours-preview"></div>
                    </div>
                </div>

                <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.25);">
                    <button type="button" class="toggle-btn" onclick="showView('studios')">Abbrechen</button>
                    <button id="studioFormSaveBtn" type="submit" class="toggle-btn active">${isEdit ? 'Änderungen speichern' : 'Studio in Cloud speichern'}</button>
                </div>
            </form>
        </div>
    `;

    window.syncStudioHoursBuilderUI();
    window.syncStudioMapsPreview(false);
    const formEl = document.getElementById('studioCreateEditForm');
    if (formEl) {
        formEl.addEventListener('mousedown', (ev) => {
            const t = ev.target;
            if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && !t.disabled && t.type !== 'checkbox' && t.type !== 'file') {
                setTimeout(() => { try { t.focus(); } catch (_) {} }, 0);
            }
        });
    }
    setTimeout(() => {
        const firstInput = document.getElementById('studioNameInput');
        if (firstInput && typeof firstInput.focus === 'function') {
            try { firstInput.focus(); } catch (_) {}
        }
    }, 40);
}

function renderCheckIns(studios) {
    if (checkInMode === 'aktuell') {
        const filtered = ALL_MEMBERS.filter(m => (studios.length === 0 || studios.includes(m.studio)) && m.isOnline);
        placeholderText.innerHTML = `
            <div class="checkins-view">
                <div class="view-toggle-buttons" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;gap:8px;">
                        <button class="toggle-btn active" onclick="setCheckInMode('aktuell')">Aktuell im Studio (${filtered.length})</button>
                        <button class="toggle-btn" onclick="setCheckInMode('historie')">Live-Historie</button>
                    </div>
                    <div style="font-size:12px;color:#6b7280;">
                        Quelle: ${escapeHomeHtml(cloudSyncMeta.usersSource)} · Stand: ${escapeHomeHtml(formatBerlinTimestamp(cloudSyncMeta.usersSyncedAt))}
                    </div>
                </div>
                <div class="user-grid">
                    ${filtered.map(m => `
                        <div class="user-card" onclick="showUserDetails('${m.uid}')">
                            <img src="${escapeHomeHtml(m.internalPhotoUrl || m.img)}" alt="${escapeHomeHtml(m.username)}">
                            <div class="user-name">${escapeHomeHtml(m.username)}</div>
                            <div class="user-time">${escapeHomeHtml(m.lastCheckIn.includes('·') ? m.lastCheckIn.split('·')[1].trim() : m.lastCheckIn)}</div>
                        </div>
                    `).join('')}
                    ${filtered.length === 0 ? '<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #888;">Keine Mitglieder aktuell online/im Studio.</div>' : ''}
                </div>
            </div>
        `;
    } else {
        placeholderText.innerHTML = `
            <div class="checkins-view">
                <div class="view-toggle-buttons" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;gap:8px;">
                        <button class="toggle-btn" onclick="setCheckInMode('aktuell')">Aktuell im Studio</button>
                        <button class="toggle-btn active" onclick="setCheckInMode('historie')">Live-Historie</button>
                    </div>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" onclick="showView('zugangskontrolle')">Zugangskontrolle &amp; RFID</button>
                </div>
                <div id="studioSubTabLiveCheckIns"></div>
            </div>
        `;
        const mount = document.getElementById('studioSubTabLiveCheckIns');
        if (mount && window.FKAccessControl && typeof window.FKAccessControl.renderStudioSubTabCheckIns === 'function') {
            window.FKAccessControl.renderStudioSubTabCheckIns(mount, {
                selectedStudios: studios,
                currentUser,
                studios: STUDIOS,
                onNavigate: next => showView(next)
            });
        }
    }
}

function setCheckInMode(mode) {
    checkInMode = mode;
    updateStudioView();
}

function renderEmployees(studios) {
    const present = ALL_EMPLOYEES.filter(e => e.present && (studios.length === 0 || studios.includes(e.studio)));
    const absent = ALL_EMPLOYEES.filter(e => !e.present && (studios.length === 0 || studios.includes(e.studio)));

    placeholderText.innerHTML = `
        <div class="employee-view" style="width:100%; text-align: left;">
            <div class="employee-section">
                <h4>Anwesend</h4>
                <div class="user-grid">
                    ${present.map(e => `
                        <div class="user-card">
                            <img src="${e.img}" alt="${e.name}" style="border-color: #2ecc71;">
                            <div class="user-name">${e.name}</div>
                        </div>
                    `).join('')}
                    ${present.length === 0 ? '<p style="padding-left:20px; color:#888;">Keine Mitarbeiter anwesend.</p>' : ''}
                </div>
            </div>
            <div class="employee-section" style="margin-top: 40px;">
                <h4>Nicht anwesend</h4>
                <div class="user-grid">
                    ${absent.map(e => `
                        <div class="user-card">
                            <img src="${e.img}" alt="${e.name}" style="border-color: #ccc;">
                            <div class="user-name">${e.name}</div>
                        </div>
                    `).join('')}
                    ${absent.length === 0 ? '<p style="padding-left:20px; color:#888;">Alle Mitarbeiter sind anwesend.</p>' : ''}
                </div>
            </div>
        </div>
    `;
}

function renderMembers(studios) {
    const filtered = ALL_MEMBERS.filter(m => (studios.length === 0 || studios.includes(m.studio)) &&
        m.username.toLowerCase().includes(memberSearchTerm.toLowerCase()));

    placeholderText.innerHTML = `
        <div class="members-view">
            <div class="member-search-bar" style="margin-bottom: 20px;">
                <input type="text" placeholder="Mitglieder suchen..." value="${memberSearchTerm}" oninput="searchMembers(this.value)">
                <button class="toggle-btn active" style="margin-left: 10px;" onclick="showAddMemberForm()">+ Neues Mitglied</button>
            </div>
            <div class="table-scroll-wrapper">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Mitglied</th>
                            <th>Hinterlegtes Studio</th>
                            <th>Vertrag</th>
                            <th>Offene Posten</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.map(m => `
                            <tr onclick="showUserDetails('${m.uid}')" style="cursor:pointer;">
                                <td><strong>${m.username}</strong><br><small>Hinzugefügt: ${m.added}</small></td>
                                <td>${m.studio}</td>
                                <td>${m.contract}</td>
                                <td style="color: ${m.openPayments !== '0,00 €' ? 'red' : 'inherit'}">${m.openPayments}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

let joinWizardData = {};

window.showJoinWizard = function(step = 0) {
    if (step === 0) joinWizardData = { step: 0 };
    else joinWizardData.step = step;

    const progress = ((step + 1) / 10) * 100;

    let stepHtml = '';
    let footerHtml = `
        <div class="wizard-footer">
            ${step > 0 ? `<button class="toggle-btn" onclick="showJoinWizard(${step - 1})">Zurück</button>` : '<div></div>'}
            ${step < 9 ? `<button class="toggle-btn active" onclick="saveWizardStep(${step})">Weiter</button>` : `<button class="toggle-btn active" style="background:green; border-color:green;" onclick="submitJoinProcess()">Mitgliedschaft abschließen</button>`}
        </div>
    `;

    switch(step) {
        case 0: // Membership Selection
            const activeContracts = ALL_CONTRACTS.filter(c => c.status === 'Aktiv');
            stepHtml = `
                <div class="contract-card-grid">
                    ${activeContracts.map(c => `
                        <div class="contract-card ${joinWizardData.contractName === c.name ? 'selected' : ''}" onclick="selectWizardContract('${c.name}')">
                            <h3>${c.name}</h3>
                            <div class="price">${c.monthly} € / Monat</div>
                            <div class="details">${c.leistungen}</div>
                            <div style="margin-top:auto; font-size:0.8rem; color:red;">MLVZ: ${c.term} Monate</div>
                        </div>
                    `).join('')}
                </div>
            `;
            break;
        case 1: // Personal Data
            stepHtml = `
                <div class="wizard-input-group">
                    <label>Vorname</label>
                    <input type="text" id="wizFirst" value="${joinWizardData.firstName || ''}" placeholder="Max">
                </div>
                <div class="wizard-input-group">
                    <label>Nachname</label>
                    <input type="text" id="wizLast" value="${joinWizardData.lastName || ''}" placeholder="Mustermann">
                </div>
                <div class="wizard-input-group">
                    <label>Heimatstudio</label>
                    <select id="wizStudio">
                        ${STUDIOS.map(s => `<option value="${s}" ${joinWizardData.studio === s ? 'selected' : ''}>${s}</option>`).join('')}
                    </select>
                </div>
            `;
            break;
        case 2: // DOB (Minor logic)
            stepHtml = `
                <div class="wizard-input-group">
                    <label>Geburtsdatum</label>
                    <input type="text" id="wizDob" value="${joinWizardData.dob || ''}" placeholder="tt.mm.jjjj" oninput="formatDateInput(event, this)" onchange="checkWizAge(this.value)">
                </div>
                <div id="guardianSection" style="display: ${joinWizardData.isMinor ? 'block' : 'none'}; border: 1px dashed red; padding: 15px; border-radius: 8px; margin-top: 20px;">
                    <h4 style="margin-top:0; color:red;">Erziehungsberechtigter (Minderjährig)</h4>
                    <div class="wizard-input-group">
                        <label>Name des Erziehungsberechtigten</label>
                        <input type="text" id="wizGuardianName" value="${joinWizardData.guardianName || ''}" placeholder="Vorname Nachname">
                    </div>
                </div>
            `;
            break;
        case 3: // Gender
            stepHtml = `
                <div class="wizard-input-group">
                    <label>Geschlecht</label>
                    <select id="wizGender">
                        <option value="männlich" ${joinWizardData.gender === 'männlich' ? 'selected' : ''}>männlich</option>
                        <option value="weiblich" ${joinWizardData.gender === 'weiblich' ? 'selected' : ''}>weiblich</option>
                        <option value="divers" ${joinWizardData.gender === 'divers' ? 'selected' : ''}>divers</option>
                    </select>
                </div>
            `;
            break;
        case 4: // Address
            stepHtml = `
                <div class="wizard-input-group">
                    <label>Straße + Nr.</label>
                    <input type="text" id="wizStreet" value="${joinWizardData.street || ''}" placeholder="Musterstraße 123">
                </div>
                <div style="display:flex; gap:15px;">
                    <div class="wizard-input-group" style="flex:1;">
                        <label>PLZ</label>
                        <input type="text" id="wizZip" value="${joinWizardData.zip || ''}" maxlength="5" placeholder="12345">
                    </div>
                    <div class="wizard-input-group" style="flex:2;">
                        <label>Stadt</label>
                        <input type="text" id="wizCity" value="${joinWizardData.city || ''}" placeholder="Musterstadt">
                    </div>
                </div>
            `;
            break;
        case 5: // Contact
            stepHtml = `
                <div class="wizard-input-group">
                    <label>E-Mail Adresse</label>
                    <input type="email" id="wizEmail" value="${joinWizardData.email || ''}" placeholder="name@beispiel.de">
                </div>
                <div class="wizard-input-group">
                    <label>Mobiltelefon</label>
                    <input type="text" id="wizMobile" value="${joinWizardData.mobile || ''}" placeholder="0170 1234567">
                </div>
            `;
            break;
        case 6: // Bank Details
            stepHtml = `
                <div class="wizard-input-group">
                    <label>Kontoinhaber</label>
                    <input type="text" id="wizBankHolder" value="${joinWizardData.bankHolder || (joinWizardData.firstName + ' ' + joinWizardData.lastName)}" placeholder="Name des Inhabers">
                </div>
                <div class="wizard-input-group">
                    <label>IBAN</label>
                    <input type="text" id="wizIban" value="${joinWizardData.iban || ''}" placeholder="DE00 0000 ..." oninput="formatIban(this)">
                </div>
                <div class="wizard-input-group">
                    <label>BIC (optional)</label>
                    <input type="text" id="wizBic" value="${joinWizardData.bic || ''}" placeholder="XXXXXXXX">
                </div>
            `;
            break;
        case 7: // Profile Picture
            stepHtml = `
                <div style="text-align:center;">
                    <img id="wizProfilePreview" src="${joinWizardData.profilePic || 'https://via.placeholder.com/200?text=Kein+Foto'}" class="profile-pic-preview-large">
                    <button class="toggle-btn active" onclick="openWizCamera()">Foto aufnehmen</button>
                    <p style="margin-top:15px; color:#666; font-size:0.9rem;">Ein Profilbild hilft uns bei der Identifikation im Studio.</p>
                </div>
            `;
            break;
        case 8: // Security (Password)
            stepHtml = `
                <div class="wizard-input-group">
                    <label>Passwort festlegen</label>
                    <input type="password" id="wizPassword" placeholder="Mind. 6 Zeichen">
                </div>
                <div class="wizard-input-group">
                    <label>Passwort wiederholen</label>
                    <input type="password" id="wizPasswordConfirm" placeholder="Bestätigung">
                </div>
            `;
            break;
        case 9: // Summary & Legal
            stepHtml = `
                <div class="summary-section">
                    <h4>Gewählte Mitgliedschaft</h4>
                    <div class="summary-row"><span class="summary-label">Vertrag:</span> <span>${joinWizardData.contractName}</span></div>
                </div>
                <div class="summary-section">
                    <h4>Persönliche Daten</h4>
                    <div class="summary-row"><span class="summary-label">Name:</span> <span>${joinWizardData.firstName} ${joinWizardData.lastName}</span></div>
                    <div class="summary-row"><span class="summary-label">Geburtstag:</span> <span>${joinWizardData.dob} ${joinWizardData.isMinor ? '(Minderjährig)' : ''}</span></div>
                    <div class="summary-row"><span class="summary-label">Anschrift:</span> <span>${joinWizardData.street}, ${joinWizardData.zip} ${joinWizardData.city}</span></div>
                </div>
                <div style="margin-top:20px;">
                    <label style="display:flex; align-items:center; gap:10px; cursor:pointer;">
                        <input type="checkbox" id="wizLegal">
                        <span>Ich akzeptiere die AGB und die Datenschutzerklärung.</span>
                    </label>
                </div>
            `;
            break;
    }

    placeholderText.innerHTML = `
        <div class="wizard-container">
            <div class="wizard-progress-container">
                <div class="wizard-progress-bar" style="width: ${progress}%"></div>
            </div>
            <h2 class="wizard-step-title">Schritt ${step + 1} von 10: ${getStepTitle(step)}</h2>
            <div class="wizard-content">
                ${stepHtml}
            </div>
            ${footerHtml}
        </div>
    `;
};

function getStepTitle(step) {
    const titles = [
        "Mitgliedschaft wählen",
        "Persönliche Daten",
        "Geburtsdatum",
        "Geschlecht",
        "Anschrift",
        "Kontakt",
        "Bankverbindung",
        "Profilbild",
        "Sicherheit",
        "Zusammenfassung"
    ];
    return titles[step];
}

window.selectWizardContract = function(name) {
    joinWizardData.contractName = name;
    showJoinWizard(0); // Refresh view to show selection
};

window.checkWizAge = function(dob) {
    const parts = dob.split('.');
    if (parts.length === 3) {
        const birthDate = new Date(parts[2], parts[1] - 1, parts[0]);
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;

        joinWizardData.isMinor = age < 18;
        const section = document.getElementById('guardianSection');
        if (section) section.style.display = joinWizardData.isMinor ? 'block' : 'none';
    }
};

window.saveWizardStep = function(step) {
    // Collect data from current step
    switch(step) {
        case 0:
            if (!joinWizardData.contractName) { alert("Bitte wählen Sie einen Vertrag."); return; }
            break;
        case 1:
            joinWizardData.firstName = document.getElementById('wizFirst').value.trim();
            joinWizardData.lastName = document.getElementById('wizLast').value.trim();
            joinWizardData.studio = document.getElementById('wizStudio').value;
            if (!joinWizardData.firstName || !joinWizardData.lastName) { alert("Vor- und Nachname erforderlich."); return; }
            break;
        case 2:
            const dobVal = document.getElementById('wizDob').value.trim();
            const dobRegex = /^(\d{2})\.(\d{2})\.(\d{4})$/;
            if (!dobRegex.test(dobVal)) {
                alert("Bitte geben Sie ein gültiges Geburtsdatum im Format tt.mm.jjjj ein.");
                return;
            }
            joinWizardData.dob = dobVal;
            checkWizAge(dobVal); // Ensure isMinor is up to date
            if (joinWizardData.isMinor) {
                joinWizardData.guardianName = document.getElementById('wizGuardianName').value.trim();
                if (!joinWizardData.guardianName) { alert("Name des Erziehungsberechtigten erforderlich."); return; }
            }
            break;
        case 3:
            joinWizardData.gender = document.getElementById('wizGender').value;
            break;
        case 4:
            joinWizardData.street = document.getElementById('wizStreet').value.trim();
            joinWizardData.zip = document.getElementById('wizZip').value.trim();
            joinWizardData.city = document.getElementById('wizCity').value.trim();
            break;
        case 5:
            const email = document.getElementById('wizEmail').value.trim();
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                alert("Bitte geben Sie eine gültige E-Mail-Adresse ein.");
                return;
            }
            joinWizardData.email = email;
            joinWizardData.mobile = document.getElementById('wizMobile').value.trim();
            if (!joinWizardData.mobile) { alert("Mobilnummer erforderlich."); return; }
            break;
        case 6:
            joinWizardData.bankHolder = document.getElementById('wizBankHolder').value.trim();
            joinWizardData.iban = document.getElementById('wizIban').value.trim().replace(/\s+/g, '');
            joinWizardData.bic = document.getElementById('wizBic').value.trim();
            if (joinWizardData.iban.length < 15) { alert("Bitte geben Sie eine gültige IBAN ein."); return; }
            break;
        case 8:
            const p1 = document.getElementById('wizPassword').value;
            const p2 = document.getElementById('wizPasswordConfirm').value;

            if (p1.length < 8) {
                alert("Das Passwort muss mindestens 8 Zeichen lang sein.");
                return;
            }

            const hasUpper = /[A-Z]/.test(p1);
            const hasLower = /[a-z]/.test(p1);
            const hasNum = /\d/.test(p1);
            const hasSpec = /[!@#$%^&*(),.?":{}|<>]/.test(p1);

            if (!(hasUpper && hasLower && (hasNum || hasSpec))) {
                alert("Passwort-Stärke ungenügend: Bitte verwenden Sie Groß- und Kleinbuchstaben sowie Zahlen oder Sonderzeichen.");
                return;
            }

            if (p1 !== p2) {
                alert("Passwörter stimmen nicht überein.");
                return;
            }
            joinWizardData.password = p1;
            break;
    }
    showJoinWizard(step + 1);
};

window.formatIban = function(input) {
    let v = input.value.replace(/\s+/g, '').toUpperCase();
    let parts = v.match(/.{1,4}/g);
    input.value = parts ? parts.join(' ') : v;
};

window.openWizCamera = function() {
    window.onCameraCaptureCallback = (dataUrl) => {
        joinWizardData.profilePic = dataUrl;
        const preview = document.getElementById('wizProfilePreview');
        if (preview) preview.src = dataUrl;
    };
    // Mock user UID for internal camera logic if needed, but we use the callback
    openCameraModal('WIZARD');
};

window.submitJoinProcess = async function() {
    if (!document.getElementById('wizLegal').checked) {
        alert("Bitte akzeptieren Sie die AGB.");
        return;
    }

    try {
        const displayName = `${joinWizardData.firstName} ${joinWizardData.lastName}`;
        console.log("Submitting join process for:", displayName);

        const newUser = await window.FKCloud.registerUser({
            firstName: joinWizardData.firstName,
            lastName: joinWizardData.lastName,
            email: joinWizardData.email,
            displayName: displayName,
            password: joinWizardData.password,
            isMember: true,
            accountStatus: 'member',
            accountStatusUpdatedBy: 'webtool_admin',
            contract: joinWizardData.contractName
        });

        console.log("User registered with UID:", newUser.uid);

        const profileUpdates = {
            gender: joinWizardData.gender,
            birthday: joinWizardData.dob,
            street: joinWizardData.street,
            zip: joinWizardData.zip,
            city: joinWizardData.city,
            mobile: joinWizardData.mobile,
            bankHolder: joinWizardData.bankHolder,
            iban: joinWizardData.iban,
            bic: joinWizardData.bic,
            profilePicUrl: joinWizardData.profilePic || 'default',
            favoriteStudio: joinWizardData.studio,
            studios: [joinWizardData.studio]
        };

        if (joinWizardData.isMinor) {
            profileUpdates.guardianName = joinWizardData.guardianName;
        }

        console.log("Updating profile with:", profileUpdates);
        await window.FKCloud.updateUserProfile(newUser.uid, profileUpdates);

        console.log("Profile update successful");
        alert("Willkommen bei FitnessKind! Die Registrierung war erfolgreich.");
        showView('dashboard');
    } catch (e) {
        alert("Fehler bei der Registrierung: " + e.message);
    }
};

window.saveNewMember = async function() {
    const first = document.getElementById('addMemberFirst').value.trim();
    const last = document.getElementById('addMemberLast').value.trim();
    const studio = document.getElementById('addMemberStudio').value;
    const contract = document.getElementById('addMemberContract').value;

    if (!first || !last) {
        alert("Vor- und Nachname sind erforderlich.");
        return;
    }

    try {
        const displayName = `${first} ${last}`;
        // Standard-Passwort für neu angelegte Mitglieder (sollte später vom User geändert werden)
        const tempPassword = "FitnessKind" + Math.floor(1000 + Math.random() * 9000);

        const newUser = await window.FKCloud.registerUser({
            firstName: first,
            lastName: last,
            email: `${first.toLowerCase()}.${last.toLowerCase()}@fitnesskind-member.de`, // Fallback Email
            displayName: displayName,
            password: tempPassword,
            isMember: true,
            accountStatus: 'member',
            accountStatusUpdatedBy: 'webtool_admin',
            contract: contract
        });

        // Wir setzen das Studio manuell, da registerUser es auf Default setzt
        await window.FKCloud.updateUserProfile(newUser.uid, {
            favoriteStudio: studio,
            studios: [studio]
        });

        alert(`Mitglied ${displayName} wurde angelegt.\nVorläufiges Passwort: ${tempPassword}`);
        updateStudioView();
    } catch (e) {
        alert("Fehler beim Anlegen des Mitglieds: " + e.message);
    }
};

function renderKurse(studios) {
    const filtered = ALL_COURSES.filter(c => studios.length === 0 || studios.includes(c.studio));

    placeholderText.innerHTML = `
        <div class="kurse-view">
            <h3 style="margin-bottom: 20px;">Kurse (${studios.length > 0 ? studios.join(', ') : 'Alle Studios'})</h3>
            <div class="table-scroll-wrapper">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Kurs</th>
                            <th>Uhrzeit</th>
                            <th>Dauer</th>
                            <th>Trainer</th>
                            <th>Studio</th>
                            <th>Auslastung</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.map(c => `
                            <tr>
                                <td><strong>${c.name}</strong></td>
                                <td>${c.time}</td>
                                <td>${c.duration}</td>
                                <td>${c.instructor}</td>
                                <td>${c.studio}</td>
                                <td>
                                    <div class="course-progress-track" style="width: 100px; height: 10px; background: #eee; border-radius: 5px; overflow: hidden; display: inline-block; vertical-align: middle; margin-right: 5px;">
                                        <div style="width: ${(c.participants / c.maxParticipants) * 100}%; height: 100%; background: ${c.participants >= c.maxParticipants ? 'red' : 'green'};"></div>
                                    </div>
                                    ${c.participants}/${c.maxParticipants}
                                </td>
                            </tr>
                        `).join('')}
                        ${filtered.length === 0 ? '<tr><td colspan="6" style="text-align:center; padding: 20px;">Keine Kurse für die gewählten Studios gefunden.</td></tr>' : ''}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

window.searchMembers = function(term) {
    memberSearchTerm = term;
    renderMembers(selectedStudios);
};

window.showAddMemberForm = function() {
    showJoinWizard(0);
};

window.formatDateInput = function(e, input) {
    if (e.inputType === 'deleteContentBackward') return;
    let v = input.value.replace(/\D/g, '');
    if (v.length > 8) v = v.slice(0, 8);
    if (v.length >= 5) {
        input.value = `${v.slice(0,2)}.${v.slice(2,4)}.${v.slice(4,8)}`;
    } else if (v.length >= 3) {
        input.value = `${v.slice(0,2)}.${v.slice(2,4)}`;
    } else {
        input.value = v;
    }
};

window.showContractDetails = function(contractName) {
    const contract = ALL_CONTRACTS.find(c => c.name === contractName);
    if (!contract) return;

    // Default values if not present
    const discountMonths = contract.discountMonths || "";
    const discountPrice = contract.discountPrice || "";
    const discountType = contract.discountType || "period"; // 'period' = 1. bis X., 'end' = ab Monat

    const monthlyNum = parseFloat((contract.monthly || "0").replace(',', '.'));
    const discNum = parseFloat(discountPrice.replace(',', '.'));
    let savingsPct = 0;
    if (!isNaN(monthlyNum) && !isNaN(discNum) && monthlyNum > 0) {
        savingsPct = Math.round((1 - (discNum / monthlyNum)) * 100);
    }

    const isInactive = contract.status === 'Inaktiv';
    const toggleBtnLabel = isInactive ? 'Reaktivieren' : 'Deaktivieren';
    const toggleBtnColor = isInactive ? '#2ecc71' : '#333';
    const toggleBtnAction = isInactive ? `activateContract('${contract.name}')` : `deactivateContract('${contract.name}')`;

    placeholderText.innerHTML = `
        <div class="edit-contract-view" style="width:100%; text-align:left; max-width: 800px; height: 100%; overflow-y: auto; padding-right: 10px; position: relative;">
            <button class="back-btn" onclick="renderContractManagement()">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                Zurück
            </button>
            <h2 style="color:red; margin-bottom:20px;">Vertrag: ${contract.name}</h2>

            <table class="member-data-table" style="width:100%; margin-bottom:20px;">
                <tr>
                    <td><strong>Vertragsname</strong></td>
                    <td><input type="text" id="editContractName" value="${contract.name}"></td>
                </tr>
                <tr>
                    <td><strong>Monatlicher Preis (€)</strong></td>
                    <td><input type="text" id="editContractMonthly" value="${contract.monthly}" oninput="updateContractSavings()"></td>
                </tr>
                <tr>
                    <td><strong>Starterpaket Preis (€)</strong></td>
                    <td><input type="text" id="editContractStarter" value="${contract.starter}"></td>
                </tr>
                <tr>
                    <td><strong>Mindestvertragslaufzeit (Monate)</strong></td>
                    <td><input type="number" id="editContractTerm" value="${contract.term}"></td>
                </tr>
            </table>

            <h3 style="color: red; margin-bottom: 15px;">Aktions-Einstellungen</h3>
            <table class="member-data-table" style="width:100%; margin-bottom:20px;">
                <tr>
                    <td><strong>Aktionsname</strong></td>
                    <td><input type="text" id="actionNameInput" value="${contract.baseContractName ? contract.name : (contract.name + ' Aktion')}" placeholder="Name der Aktion" oninput="toggleSaveActionButton()"></td>
                </tr>
                <tr>
                    <td><strong>Rabattierte Monate</strong></td>
                    <td><input type="number" id="discountMonths" value="${discountMonths}" placeholder="z.B. 3" oninput="toggleSaveActionButton()"></td>
                </tr>
                <tr>
                    <td><strong>Reduzierter Preis (€)</strong></td>
                    <td><input type="text" id="discountPrice" value="${discountPrice}" placeholder="0,00" oninput="updateContractSavings(); toggleSaveActionButton()"></td>
                </tr>
                <tr>
                    <td><strong>Ersparnis (%)</strong></td>
                    <td id="savingsDisplay" style="font-weight:bold; color:green;">${savingsPct}%</td>
                </tr>
            </table>

            <div style="margin-bottom:20px;">
                <label style="font-weight:bold; display:block; margin-bottom:10px;">Gültigkeit des Rabatts</label>
                <div class="view-toggle-buttons">
                    <button class="toggle-btn ${discountType === 'period' ? 'active' : ''}" id="btnTypePeriod" onclick="setDiscountType('period')">Monat bis X. Monat</button>
                    <button class="toggle-btn ${discountType === 'end' ? 'active' : ''}" id="btnTypeEnd" onclick="setDiscountType('end')">ab Monat (bis Ende MLVZ)</button>
                </div>
                <input type="hidden" id="discountType" value="${discountType}">
            </div>

            <div style="margin-bottom:20px;">
                <label style="font-weight:bold; display:block; margin-bottom:10px;">Leistung</label>
                <textarea id="editContractLeistungen" rows="5"
                    style="width:100%; border:1px solid red; border-radius:4px; padding:10px; background:transparent; color:inherit; resize: none;"
                    onkeydown="handleLeistungInput(event, this)">${contract.leistungen}</textarea>
            </div>

            <table class="member-data-table" style="width:100%; margin-bottom:30px;">
                <tr>
                    <td><strong>Gültig ab</strong></td>
                    <td><input type="text" id="editContractValidFrom" value="${contract.validFrom}" placeholder="tt.mm.jjjj" oninput="formatDateInput(event, this)"></td>
                </tr>
                <tr>
                    <td><strong>Gültig bis</strong></td>
                    <td><input type="text" id="editContractValidTo" value="${contract.validTo}" placeholder="tt.mm.jjjj" oninput="formatDateInput(event, this)"></td>
                </tr>
            </table>

            <div class="action-buttons" style="display:flex; gap:10px; justify-content: flex-start; padding-bottom: 50px;">
                <button id="saveActionBtn" class="login-btn" style="padding: 12px 25px; background-color: red; display: none;" onclick="saveContractAction('${contract.name}')">als Aktion speichern</button>
                <button class="login-btn" style="padding: 12px 25px; background-color: ${toggleBtnColor};" onclick="${toggleBtnAction}">${toggleBtnLabel}</button>
                <button class="login-btn" style="padding: 12px 25px; background-color: #888;" onclick="saveContractChanges('${contract.name}')">Änderungen speichern</button>
            </div>
        </div>
    `;
    toggleSaveActionButton(); // Initial check
};

window.toggleSaveActionButton = function() {
    const actionName = document.getElementById('actionNameInput').value.trim();
    const discMonths = document.getElementById('discountMonths').value.trim();
    const discPrice = document.getElementById('discountPrice').value.trim();
    const btn = document.getElementById('saveActionBtn');

    if (btn) {
        if (actionName && discMonths && discPrice) {
            btn.style.display = 'inline-block';
        } else {
            btn.style.display = 'none';
        }
    }
};

window.updateContractSavings = function() {
    const monthly = document.getElementById('editContractMonthly').value.replace(',', '.');
    const disc = document.getElementById('discountPrice').value.replace(',', '.');
    const display = document.getElementById('savingsDisplay');

    const monthlyNum = parseFloat(monthly);
    const discNum = parseFloat(disc);

    if (!isNaN(monthlyNum) && !isNaN(discNum) && monthlyNum > 0) {
        const pct = Math.round((1 - (discNum / monthlyNum)) * 100);
        display.textContent = pct + "%";
    } else {
        display.textContent = "0%";
    }
};

window.setDiscountType = function(type) {
    document.getElementById('discountType').value = type;
    document.getElementById('btnTypePeriod').classList.toggle('active', type === 'period');
    document.getElementById('btnTypeEnd').classList.toggle('active', type === 'end');
};

// Hilfsfunktion für Euro-Formatierung
function formatEuroValue(val) {
    if (val === undefined || val === null || val === "") return "0,00";
    // Entferne Euro-Zeichen und Tausendertrennzeichen, ersetze Komma durch Punkt für Parsing
    let s = val.toString().replace(' €', '').replace(/\./g, '').replace(',', '.').trim();
    let n = parseFloat(s);
    if (isNaN(n)) return val;
    return n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

window.saveContractAction = async function(oldName) {
    const contract = ALL_CONTRACTS.find(c => c.name === oldName);
    if (!contract) return;

    const actionNameInput = document.getElementById('actionNameInput');
    const actionName = actionNameInput ? actionNameInput.value.trim() : "";

    if (actionName === "") {
        alert("Bitte geben Sie einen Namen für die Aktion ein.");
        return;
    }

    if (actionName === oldName) {
        alert("Der Aktionsname muss sich vom Vertragsnamen unterscheiden.");
        return;
    }

    if (ALL_CONTRACTS.some(c => c.name === actionName)) {
        alert("Ein Vertrag oder eine Aktion mit diesem Namen existiert bereits.");
        return;
    }

    const today = new Date().toLocaleDateString('de-DE');
    const validFromVal = document.getElementById('editContractValidFrom').value.trim();

    // Wir erstellen eine Kopie des aktuellen Stands aus den Input-Feldern
    const newAction = {
        ...contract,
        docId: actionName,
        baseContractName: contract.baseContractName || contract.name, // Speichert den Ur-Vertrag
        name: actionName,
        monthly: formatEuroValue(document.getElementById('editContractMonthly').value),
        starter: formatEuroValue(document.getElementById('editContractStarter').value),
        term: document.getElementById('editContractTerm').value,
        leistungen: document.getElementById('editContractLeistungen').value,
        validFrom: validFromVal === "" ? today : validFromVal,
        validTo: document.getElementById('editContractValidTo').value || "unbegrenzt",
        discountMonths: document.getElementById('discountMonths').value,
        discountPrice: formatEuroValue(document.getElementById('discountPrice').value),
        discountType: document.getElementById('discountType').value,
        status: "Aktiv" // Aktionen sind nun "Aktiv" oder "Inaktiv"
    };

    ALL_CONTRACTS.push(newAction);
    saveData();
    try {
        await syncContractToCloud(newAction);
        alert("Die Aktion '" + actionName + "' wurde erfolgreich in der Cloud erstellt!");
    } catch (e) {
        alert("Aktion lokal erstellt, aber Cloud-Fehler: " + (e.message || e));
    }
    renderContractManagement();
};

window.deactivateContract = async function(name) {
    const contractIndex = ALL_CONTRACTS.findIndex(c => c.name === name);
    if (contractIndex === -1) return;

    if (confirm(`Möchten Sie den Vertrag '${name}' wirklich deaktivieren?`)) {
        ALL_CONTRACTS[contractIndex].status = "Inaktiv";
        saveData();
        try {
            await syncContractToCloud(ALL_CONTRACTS[contractIndex]);
        } catch (e) {
            alert("Cloud-Fehler beim Deaktivieren: " + (e.message || e));
        }
        showContractDetails(name); // Live Update: Bleibe in der Ansicht, aktualisiere Buttons
    }
};

window.activateContract = async function(name) {
    const contractIndex = ALL_CONTRACTS.findIndex(c => c.name === name);
    if (contractIndex === -1) return;

    ALL_CONTRACTS[contractIndex].status = "Aktiv";
    saveData();
    try {
        await syncContractToCloud(ALL_CONTRACTS[contractIndex]);
        alert("Vertrag wurde in der Cloud reaktiviert.");
    } catch (e) {
        alert("Cloud-Fehler beim Reaktivieren: " + (e.message || e));
    }
    showContractDetails(name); // Live Update
};

window.saveContractChanges = async function(oldName) {
    const contractIndex = ALL_CONTRACTS.findIndex(c => c.name === oldName);
    if (contractIndex === -1) return;

    const nameInput = document.getElementById('editContractName');
    const newName = nameInput.value.trim();

    if (!newName) {
        alert("Name darf nicht leer sein.");
        return;
    }

    // Check if name changed and if new name already exists
    if (newName !== oldName && ALL_CONTRACTS.some(c => c.name === newName)) {
        alert("Ein Vertrag mit diesem Namen existiert bereits.");
        return;
    }

    const today = new Date().toLocaleDateString('de-DE');
    const validFromVal = document.getElementById('editContractValidFrom').value.trim();
    const prevDocId = ALL_CONTRACTS[contractIndex].docId || oldName;

    // Update existing contract while keeping its status and category
    const updatedContract = {
        ...ALL_CONTRACTS[contractIndex],
        docId: newName !== oldName ? newName : prevDocId,
        name: newName,
        monthly: formatEuroValue(document.getElementById('editContractMonthly').value),
        starter: formatEuroValue(document.getElementById('editContractStarter').value),
        term: document.getElementById('editContractTerm').value,
        leistungen: document.getElementById('editContractLeistungen').value,
        validFrom: validFromVal === "" ? today : validFromVal,
        validTo: document.getElementById('editContractValidTo').value || "unbegrenzt",
        discountMonths: document.getElementById('discountMonths').value,
        discountPrice: formatEuroValue(document.getElementById('discountPrice').value),
        discountType: document.getElementById('discountType').value
    };

    ALL_CONTRACTS[contractIndex] = updatedContract;

    saveData();
    try {
        await syncContractToCloud(updatedContract, prevDocId);
        alert("Änderungen in der Cloud gespeichert.");
    } catch (e) {
        alert("Änderungen lokal gespeichert, aber Cloud-Fehler: " + (e.message || e));
    }
    showContractDetails(updatedContract.name);
};

window.renderContractManagement = function() {
    placeholderText.innerHTML = `
        <div class="contract-mgmt-view" style="width:100%; height:100%; display:flex; flex-direction:column; text-align:left;">
            <div class="contract-header-row" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <div class="sub-tabs">
                    <span class="sub-tab ${contractTopCategory === 'Mitglieder' ? 'active' : ''}" onclick="contractTopCategory='Mitglieder'; renderContractManagement()">Mitglieder</span>
                    <span class="sub-tab ${contractTopCategory === 'Interne' ? 'active' : ''}" onclick="contractTopCategory='Interne'; renderContractManagement()">Interne</span>
                </div>
                <button class="refresh-circle-btn" onclick="showNewContractForm()">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" fill="currentColor"/></svg>
                </button>
            </div>
            <div class="contract-sub-row" style="margin-bottom:20px;">
                <div class="sub-tabs">
                    <span class="sub-tab ${contractStatusCategory === 'Aktiv' ? 'active' : ''}" onclick="contractStatusCategory='Aktiv'; renderContractManagement()">Aktiv</span>
                    <span class="sub-tab ${contractStatusCategory === 'Inaktiv' ? 'active' : ''}" onclick="contractStatusCategory='Inaktiv'; renderContractManagement()">Inaktiv</span>
                    <span class="sub-tab ${contractStatusCategory === 'Aktionen' ? 'active' : ''}" onclick="contractStatusCategory='Aktionen'; renderContractManagement()">Aktionen</span>
                </div>
            </div>
            <div class="table-scroll-wrapper" style="flex:1;">
                ${renderContractList()}
            </div>
        </div>
    `;
};

window.showNewContractForm = function() {
    placeholderText.innerHTML = `
        <div class="new-contract-view" style="width:100%; text-align:left; max-width: 800px; margin: 0 auto;">
            <button class="back-btn" onclick="renderContractManagement()">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                Zurück
            </button>
            <h2 style="color:red; margin-bottom:20px;">Neuen Vertrag erstellen</h2>

            <table class="member-data-table" style="width:100%; margin-bottom:30px;">
                <tr>
                    <td><strong>Vertragsname</strong></td>
                    <td><input type="text" id="newContractName" placeholder="Name"></td>
                </tr>
                <tr>
                    <td><strong>Monatlicher Preis (€)</strong></td>
                    <td><input type="text" id="newContractMonthly" placeholder="0,00"></td>
                </tr>
                <tr>
                    <td><strong>Starterpaket Preis (€)</strong></td>
                    <td><input type="text" id="newContractStarter" placeholder="0,00"></td>
                </tr>
                <tr>
                    <td><strong>Mindestvertragslaufzeit (Monate)</strong></td>
                    <td><input type="number" id="newContractTerm" placeholder="12"></td>
                </tr>
            </table>

            <div style="margin-bottom:20px;">
                <label style="font-weight:bold; display:block; margin-bottom:10px;">Leistung</label>
                <textarea id="newContractLeistungen" rows="5"
                    style="width:100%; border:1px solid red; border-radius:4px; padding:10px; background:transparent; color:inherit; resize: none;"
                    onkeydown="handleLeistungInput(event, this)">• </textarea>
            </div>

            <table class="member-data-table" style="width:100%; margin-bottom:30px;">
                <tr>
                    <td><strong>Gültig ab</strong></td>
                    <td><input type="text" id="newContractValidFrom" placeholder="tt.mm.jjjj" oninput="formatDateInput(event, this)"></td>
                </tr>
                <tr>
                    <td><strong>Gültig bis (optional)</strong></td>
                    <td><input type="text" id="newContractValidTo" placeholder="tt.mm.jjjj" oninput="formatDateInput(event, this)"></td>
                </tr>
            </table>

            <button class="login-btn" style="width:100%;" onclick="saveNewContract()">Vertrag speichern</button>
        </div>
    `;
};

window.handleLeistungInput = function(event, textarea) {
    const lines = textarea.value.split('\n');
    const cursorPosition = textarea.selectionStart;
    const currentLineIndex = textarea.value.substr(0, cursorPosition).split('\n').length - 1;

    if (event.key === 'Enter') {
        event.preventDefault();
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        textarea.value = textarea.value.substring(0, start) + "\n• " + textarea.value.substring(end);
        textarea.selectionStart = textarea.selectionEnd = start + 3;

        // Auto-grow
        const lineCount = textarea.value.split('\n').length;
        if (lineCount > 5) {
            textarea.rows = lineCount;
        }
    } else if (event.key === 'Backspace') {
        // Prevent deleting bullet points
        const currentLine = lines[currentLineIndex];
        const lineStartPos = textarea.value.lastIndexOf('\n', cursorPosition - 1) + 1;

        if (cursorPosition <= lineStartPos + 2 && currentLine.startsWith('• ')) {
            event.preventDefault();
        }
    }
};

window.saveNewContract = async function() {
    const name = document.getElementById('newContractName').value.trim();
    const monthly = document.getElementById('newContractMonthly').value.trim();
    const starter = document.getElementById('newContractStarter').value.trim();
    const term = document.getElementById('newContractTerm').value.trim();
    const leistungen = document.getElementById('newContractLeistungen').value.trim();
    const from = document.getElementById('newContractValidFrom').value.trim();
    const to = document.getElementById('newContractValidTo').value.trim();
    const dateRe = /^\d{2}\.\d{2}\.\d{4}$/;

    if (!name) {
        alert("Bitte einen Vertragsnamen angeben.");
        return;
    }

    if (from && !dateRe.test(from)) {
        alert("Format für 'Gültig ab' muss tt.mm.jjjj sein.");
        return;
    }

    if (to && !dateRe.test(to)) {
        alert("Format für 'Gültig bis' muss tt.mm.jjjj sein.");
        return;
    }

    const newContract = {
        docId: name,
        name: name,
        monthly: formatEuroValue(monthly),
        starter: formatEuroValue(starter),
        term: term || "0",
        leistungen: leistungen,
        validFrom: from || new Date().toLocaleDateString('de-DE'),
        validTo: to || "unbegrenzt",
        category: contractTopCategory,
        status: "Aktiv"
    };

    ALL_CONTRACTS.push(newContract);
    saveData();
    try {
        await syncContractToCloud(newContract);
        alert("Vertrag '" + name + "' wurde erfolgreich in der Cloud gespeichert!");
    } catch (e) {
        alert("Vertrag lokal gespeichert, aber Cloud-Fehler: " + (e.message || e));
    }
    renderContractManagement();
};

function renderContractList() {
    const filtered = ALL_CONTRACTS.filter(c => {
        const isCorrectCategory = c.category === contractTopCategory;
        if (!isCorrectCategory) return false;

        if (contractStatusCategory === 'Aktionen') {
            return !!c.baseContractName;
        } else {
            // In Aktiv/Inaktiv zeigen wir ALLES (auch Aktionen), damit sie "wieder" da sind
            return c.status === contractStatusCategory;
        }
    });

    if (filtered.length === 0 && contractStatusCategory === 'Aktiv') {
        return `<div style="padding:40px; text-align:center; color:#888; font-size:1.2rem;">Bitte mindestens einen Vertrag erstellen.</div>`;
    }

    if (filtered.length === 0) {
        return `<div style="padding:40px; text-align:center; color:#888;">Keine Verträge in dieser Kategorie vorhanden.</div>`;
    }

    let html = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Preis (Monat)</th>
                    <th>Laufzeit</th>
                    <th>Mitglieder</th>
                    <th>Gültigkeit</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
    `;

    filtered.forEach(c => {
        let statusClass = c.status === 'Aktiv' ? 'status-active' : 'status-inactive';
        let badgeText = c.status;
        let displayName = c.name;
        let subTitle = "";

        let statusBadgesHtml = `<span class="status-badge ${statusClass}">${badgeText}</span>`;

        // Wenn es eine Aktion ist (erkenntlich an baseContractName)
        if (c.baseContractName) {
            // Wenn wir im Aktionen-Tab sind, zeigen wir den Aktionsnamen als Hauptnamen
            // In den anderen Tabs zeigen wir den Basisnamen und die Aktion als Badge
            if (contractStatusCategory === 'Aktionen') {
                displayName = c.name;
                subTitle = `<div style="font-size: 0.8rem; color: #888;">Basis: ${c.baseContractName}</div>`;
            } else {
                displayName = c.baseContractName;
            }

            if (c.status === 'Aktiv') {
                statusBadgesHtml = `
                    <span class="status-badge status-active">Aktiv</span>
                    <span class="status-badge status-action">${contractStatusCategory === 'Aktionen' ? 'Aktion' : c.name}</span>
                `;
            } else {
                statusBadgesHtml = `<span class="status-badge status-inactive">${c.name} (Inaktiv)</span>`;
            }
        }

        // Mitglieder zählen (nur aktive Mitglieder für diesen Vertrag)
        const memberCount = ALL_MEMBERS.filter(m => m.contract === c.name && m.termStatus === 'Aktiv').length;

        // Escape single quotes for the onclick handler
        const safeName = c.name.replace(/'/g, "\\'");

        html += `
            <tr onclick="showContractDetails('${safeName}')" style="cursor:pointer;">
                <td><strong>${displayName}</strong>${subTitle}</td>
                <td>${formatEuroValue(c.monthly)} €</td>
                <td>${c.term} Monate</td>
                <td>${memberCount}</td>
                <td>${c.validFrom} - ${c.validTo}</td>
                <td><div style="display:flex; flex-direction:column; gap:4px; align-items:flex-start;">${statusBadgesHtml}</div></td>
            </tr>
        `;
    });

    html += `</tbody></table>`;
    return html;
}

let currentBookingFilter = 'letzte'; // Globaler Filter Status

window.renderSubTabContent = function(username, subTab) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (subTab === 'Forderungen') {
        let payments = (MOCK_PAYMENTS[username] || []).filter(p => p.status !== 'storniert');

        if (currentBookingFilter === 'letzte') {
            payments = payments.filter(p => new Date(p.date) <= today);
        }

        return `
            <div class="booking-controls">
                <button class="sub-nav-btn ${currentBookingFilter === 'letzte' ? 'active' : ''}" onclick="currentBookingFilter='letzte'; showUserDetails('${username}', 'Zahlungen', 'Forderungen')">letzte Buchungen</button>
                <button class="sub-nav-btn ${currentBookingFilter === 'alle' ? 'active' : ''}" onclick="currentBookingFilter='alle'; showUserDetails('${username}', 'Zahlungen', 'Forderungen')">Alle Buchungen</button>
            </div>
            <div class="booking-table-wrapper">
                <table class="booking-table">
                    <thead>
                        <tr>
                            <th>Verwendung</th>
                            <th>Betrag</th>
                            <th>Fällig zum</th>
                            <th>Offen</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${payments.length > 0 ? payments.map(p => `
                            <tr>
                                <td>${p.usage}</td>
                                <td>${p.amount}</td>
                                <td>${p.due}</td>
                                <td style="${p.open !== '0,00 €' ? 'color: red; font-weight: bold;' : ''}">${p.open}</td>
                                <td><span class="status-tag ${p.status}">${p.status}</span></td>
                            </tr>
                        `).join('') : '<tr><td colspan="5" style="text-align:center;">Keine Buchungen gefunden.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
    }

    if (subTab === 'Storniert') {
        const cancelled = (MOCK_PAYMENTS[username] || []).filter(p => p.status === 'storniert');
        return `
            <div class="booking-table-wrapper">
                <table class="booking-table">
                    <thead>
                        <tr>
                            <th>Verwendung</th>
                            <th>Betrag</th>
                            <th>Datum</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${cancelled.length > 0 ? cancelled.map(p => `
                            <tr>
                                <td>${p.usage}</td>
                                <td>${p.amount}</td>
                                <td>${p.due}</td>
                                <td><span class="status-tag storniert">${p.status}</span></td>
                            </tr>
                        `).join('') : '<tr><td colspan="4" style="text-align:center;">Keine stornierten Buchungen.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
    }

    if (subTab === 'Details') {
        return `
            <div class="booking-content" style="text-align: left;">
                <h3 style="color: red;">Zahlungsdetails</h3>
                <table class="member-data-table">
                    <tr><td><strong>Zahlungsmethode</strong></td><td>Lastschrift (SEPA)</td></tr>
                    <tr><td><strong>Kontoinhaber</strong></td><td>${username}</td></tr>
                    <tr><td><strong>Mandatsreferenz</strong></td><td>FK-MAND-99234</td></tr>
                </table>
            </div>
        `;
    }

    if (subTab === 'Dokumente') {
        return `
            <div class="booking-content" style="text-align: left;">
                <h3 style="color: red;">Zahlungsbelege</h3>
                <ul style="list-style: none; padding: 0;">
                    <li style="margin-bottom: 10px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                        Rechnung_Nov_2023.pdf <button class="mini-btn" style="float: right;">Download</button>
                    </li>
                    <li style="margin-bottom: 10px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                        Rechnung_Okt_2023.pdf <button class="mini-btn" style="float: right;">Download</button>
                    </li>
                </ul>
            </div>
        `;
    }

    return `<div class="test-view">${subTab} Ansicht</div>`;
};

window.showBookingManagement = function(username) {
    showUserDetails(username, 'Zahlungen', 'Forderungen');
};

window.showUserDetails = function(uidOrUsername, tab = 'Daten', subTab = null) {
    const user = ALL_MEMBERS.find(m => m.uid === uidOrUsername || m.username === uidOrUsername);
    if (!user) return;

    const username = user.username;
    const uid = user.uid;

    // Initialisiere Mock-Daten falls nicht vorhanden
    if (!MOCK_PAYMENTS[username]) {
        MOCK_PAYMENTS[username] = [
            { id: 1, usage: "Monatsbeitrag November", amount: "49,90 €", due: "01.11.2023", open: "0,00 €", status: "bezahlt", date: "2023-11-01" },
            { id: 2, usage: "Monatsbeitrag Oktober", amount: "49,90 €", due: "01.10.2023", open: "0,00 €", status: "bezahlt", date: "2023-10-01" },
            { id: 3, usage: "Getränkeflat", amount: "9,90 €", due: "15.10.2023", open: "0,00 €", status: "bezahlt", date: "2023-10-15" },
            { id: 4, usage: "Monatsbeitrag Dezember", amount: "49,90 €", due: "01.12.2023", open: "49,90 €", status: "offen", date: "2023-12-01" },
            { id: 5, usage: "Mahngebühr", amount: "5,00 €", due: "10.11.2023", open: "5,00 €", status: "offen", date: "2023-11-10" },
            { id: 6, usage: "Stornierte Buchung", amount: "20,00 €", due: "01.09.2023", open: "0,00 €", status: "storniert", date: "2023-09-01" }
        ];
        saveData();
    }

    let contentHtml = '';

    if (tab === 'Daten') {
        const firstName = user.username.split(' ')[0] || '';
        const lastName = user.username.split(' ')[1] || '';
        const email = user.email || `${user.username.toLowerCase().replace(' ', '.')}@fitnesskind.de`;
        const gender = user.gender || 'männlich';
        const zip = user.zip || '12345';
        const city = user.city || 'Berlin';
        const mobile = user.mobile || '01701234567';
        const phone = user.phone || '0309876543';
        const street = user.street || 'Musterstraße 1';
        const birthday = user.birthday || '01.01.1990';

        const createEditBox = (val, field, type = 'text', options = null) => {
            let inputHtml = '';
            if (type === 'select' && options) {
                inputHtml = `<select onchange="updateMemberField('${user.uid}', '${field}', this.value)">
                    ${options.map(opt => `<option value="${opt}" ${val === opt ? 'selected' : ''}>${opt}</option>`).join('')}
                </select>`;
            } else {
                const onInput = field === 'mobile' || field === 'phone' ? 'oninput="this.value = this.value.replace(/[^0-9]/g, \'\')"' :
                               field === 'email' ? 'oninput="validateEmailInput(this)"' : '';
                const maxLen = field === 'zip' ? 'maxlength="5"' : '';

                inputHtml = `<input type="text" value="${val}" ${maxLen} ${onInput} onkeydown="handleMemberInputKey(event, '${user.uid}', '${field}', this)">`;
            }

            return `<div class="edit-box"><span class="old-val">${val}</span>${inputHtml}</div>`;
        };

        contentHtml = `
            <h2 style="margin-bottom: 25px; color: red;">Daten vom Mitglied</h2>
            <table class="member-data-table">
                <tr>
                    <td><strong>Geschlecht</strong></td>
                    <td>${createEditBox(gender, 'gender', 'select', ['männlich', 'weiblich', 'divers'])}</td>
                    <td><strong>Vorname</strong></td>
                    <td>${createEditBox(firstName, 'firstName')}</td>
                    <td><strong>E-Mail</strong></td>
                    <td>${createEditBox(email, 'email')}</td>
                </tr>
                <tr>
                    <td><strong>PLZ</strong></td>
                    <td>${createEditBox(zip, 'zip')}</td>
                    <td><strong>Nachname</strong></td>
                    <td>${createEditBox(lastName, 'lastName')}</td>
                    <td><strong>Telefon (mobil)</strong></td>
                    <td>${createEditBox(mobile, 'mobile')}</td>
                </tr>
                <tr>
                    <td><strong>Stadt</strong></td>
                    <td>${createEditBox(city, 'city')}</td>
                    <td><strong>Geburtsdatum</strong></td>
                    <td>${createEditBox(birthday, 'birthday')}</td>
                    <td><strong>UID (Cloud)</strong></td>
                    <td><input type="text" class="readonly-uid-input" value="${uid}" readonly style="background: #f0f0f0; border: none; font-family: monospace; font-size: 0.8rem;"></td>
                </tr>
                <tr>
                    <td><strong>Str. + Nr</strong></td>
                    <td>${createEditBox(street, 'street')}</td>
                    <td></td><td></td><td></td><td></td>
                </tr>
            </table>
        `;
    } else if (tab === 'Studio') {
        contentHtml = `
            <h2 style="margin-bottom: 25px; color: red;">Studio</h2>
            <table class="member-data-table">
                <tr><td><strong>Favorit</strong></td><td>${user.favStudio || 'Bergheim'}</td></tr>
                <tr><td><strong>weitere</strong></td><td>${user.studio || 'Euskirchen'}</td></tr>
            </table>
        `;
    } else if (tab === 'Zahlungen') {
        if (!subTab) {
            contentHtml = `
                <h2 style="margin-bottom: 25px; color: red;">Bankverbindungen</h2>
                <table class="member-data-table">
                    <tr><td><strong>Kontoinhaber</strong></td><td>${user.username}</td></tr>
                    <tr><td><strong>IBAN</strong></td><td>DE12 3456 7890 1234 5678 90</td></tr>
                </table>
                <div style="margin-top: 40px;">
                    <button class="toggle-btn active" onclick="showUserDetails('${username}', 'Zahlungen', 'Forderungen')">Buchungsverwaltung öffnen</button>
                </div>
            `;
        } else {
            // Buchungsverwaltung Sub-Ansicht
            contentHtml = `
                <div class="membership-sub-nav">
                    <button class="sub-nav-btn ${subTab === 'Forderungen' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Zahlungen', 'Forderungen')">Forderungen</button>
                    <button class="sub-nav-btn ${subTab === 'Storniert' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Zahlungen', 'Storniert')">Storniert</button>
                    <button class="sub-nav-btn ${subTab === 'Details' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Zahlungen', 'Details')">Details</button>
                    <button class="sub-nav-btn ${subTab === 'Dokumente' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Zahlungen', 'Dokumente')">Dokumente</button>
                </div>
                <div class="booking-content" style="padding: 20px; width: 100%; box-sizing: border-box;">
                    ${renderSubTabContent(username, subTab)}
                </div>
            `;
        }
    } else if (tab === 'Vertragdetails') {
        const earliestTermination = user.earliestTermination || '31.12.2023';
        const termStatus = user.termStatus || 'Aktiv';
        const termReason = user.termReason || '';

        contentHtml = `
            <h2 style="margin-bottom: 25px; color: red;">Vertragsdetails</h2>
            <table class="member-data-table">
                <tr><td><strong>Aktueller Vertrag</strong></td><td>${user.contract}</td></tr>
                <tr><td><strong>Nutzungsbeginn</strong></td><td>${user.startDate || '01.01.2023'}</td></tr>
                <tr><td><strong>Kündigungsstatus</strong></td><td>
                    <select onchange="updateMemberField('${uid}', 'termStatus', this.value)">
                        ${STATUS_TYPES.map(st => `<option value="${st}" ${termStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                </td></tr>
                <tr><td><strong>Frühestmögliche Kündigung</strong></td><td>
                    <div style="display:flex; gap:5px;">
                        <input type="text" id="editTermDate" value="${earliestTermination}" style="width:100px;">
                        <button class="mini-btn" onclick="saveMemberDate('${uid}', 'earliestTermination', 'editTermDate')">OK</button>
                    </div>
                </td></tr>
                <tr><td><strong>Kündigungsgrund</strong></td><td>
                    <div style="display:flex; gap:5px;">
                        <input type="text" id="editTermReason" value="${termReason}" placeholder="Grund eingeben">
                        <button class="mini-btn" onclick="saveMemberDate('${uid}', 'termReason', 'editTermReason')">OK</button>
                    </div>
                </td></tr>
            </table>

            <div style="margin-top: 30px; padding: 20px; border: 1px dashed red; border-radius: 8px; text-align: left; max-width: 500px;">
                <h3 style="color: red; margin-top: 0;">Kündigungslogik</h3>
                <p style="font-size: 0.9rem; color: #666;">
                    Der Vertrag hat eine Mindestlaufzeit (MLVZ) von <strong>${user.mlvz || '12'} Monaten</strong>.
                    Die Kündigungsfrist beträgt <strong>1 Monat</strong> zum Ende der MLVZ.
                    Erfolgt keine Kündigung, verlängert sich der Vertrag auf unbestimmte Zeit und ist monatlich kündbar.
                </p>
            </div>
        `;
    }

    placeholderText.innerHTML = `
        <div class="membership-view">
            <div class="membership-top-nav">
                <button class="member-nav-btn ${tab === 'Daten' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Daten')">Daten</button>
                <button class="member-nav-btn ${tab === 'Studio' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Studio')">Studio</button>
                <button class="member-nav-btn ${tab === 'Zahlungen' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Zahlungen')">Zahlungen</button>
                <button class="member-nav-btn ${tab === 'Vertragdetails' ? 'active' : ''}" onclick="showUserDetails('${username}', 'Vertragdetails')">Vertragdetails</button>
            </div>

            ${tab === 'Daten' ? `
            <div class="membership-profile-corner">
                <img src="${user.img}" alt="Profilbild" onclick="openCameraModal('${user.uid}')">
                <div class="member-profile-name">${user.username}</div>
            </div>
            ` : ''}

            <button class="icon-btn back-btn-member-absolute" onclick="updateStudioView()">
                <svg viewBox="0 0 24 24" width="24" height="24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
            </button>

            <div class="membership-center-container" style="${subTab ? 'justify-content: flex-start; margin-top: 10px;' : ''}">
                ${contentHtml}
            </div>
        </div>
    `;
};

window.showMemberBookings = function(username) {
    const user = ALL_MEMBERS.find(m => m.username === username);
    if (!user) return;
    const bookings = MOCK_BOOKINGS[username] || [];

    placeholderText.innerHTML = `
        <div class="test-view-container">
            <button class="back-btn" onclick="showUserDetails('${username}')">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                Zurück zu ${username}
            </button>
            <h2 style="margin-bottom: 20px;">Kursbuchungen & Check-Ins</h2>

            <div class="booking-table-wrapper">
                <table class="booking-table">
                    <thead>
                        <tr>
                            <th>Datum</th>
                            <th>Uhrzeit</th>
                            <th>Kurs / Event</th>
                            <th>Studio</th>
                            <th>Status</th>
                            <th>Aktion</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${bookings.map((b, index) => `
                            <tr>
                                <td>${b.date}</td>
                                <td>${b.time}</td>
                                <td><strong>${b.course}</strong></td>
                                <td>${b.studio}</td>
                                <td><span class="status-badge ${b.status === 'Abgeschlossen' ? 'status-done' : (b.status === 'Storniert' ? 'status-cancelled' : 'status-pending')}">${b.status}</span></td>
                                <td>
                                    ${b.status === 'Gebucht' ? `<button class="mini-btn" onclick="cancelBooking('${username}', ${index})">Stornieren</button>` : '-'}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div style="margin-top: 30px;">
                <button class="toggle-btn active" style="padding: 12px 30px;" onclick="alert('Neue Buchung für ${username} erstellen...')">+ Neue Buchung</button>
            </div>
        </div>
    `;
};

window.cancelBooking = async function(username, index) {
    if (confirm("Möchten Sie diese Buchung wirklich stornieren?")) {
        MOCK_BOOKINGS[username][index].status = 'Storniert';
        saveData();
        const user = ALL_MEMBERS.find(m => m.username === username || m.uid === username);
        if (user && user.uid && window.FKCloud && typeof window.FKCloud.updateUserProfile === 'function') {
            try {
                await window.FKCloud.updateUserProfile(user.uid, { webtoolBookings: MOCK_BOOKINGS[username] });
            } catch (e) {
                alert("Cloud-Fehler bei Buchungsstornierung: " + (e.message || e));
            }
        }
        showMemberBookings(username);
    }
};

window.showTestView = function(username, title) {
    const user = ALL_MEMBERS.find(m => m.username === username);
    if (!user) return;

    if (title === 'Vertrag') {
        placeholderText.innerHTML = `
            <div class="test-view-container" style="height: 100%; display: flex; flex-direction: column;">
                <button class="back-btn" onclick="showUserDetails('${username}')">
                    <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                    Zurück zu ${username}
                </button>
                <h2 style="margin-bottom: 20px;">Vertragsdetails</h2>

                <div class="user-info-grid">
                    <div class="user-info-item">
                        <div class="user-info-label">Aktueller Vertrag</div>
                        <select class="contract-select" onchange="updateMemberField('${username}', 'contract', this.value)">
                            ${CONTRACT_TYPES.map(ct => `<option value="${ct}" ${user.contract === ct ? 'selected' : ''}>${ct}</option>`).join('')}
                        </select>
                    </div>
                    <div class="user-info-item">
                        <div class="user-info-label">Nutzungsbeginn</div>
                        <div class="user-info-value">${user.startDate || '01.01.2023'}</div>
                        <div class="date-edit-container">
                            <input type="text" id="editStartDate" placeholder="Neu (tt.mm.jjjj)" onkeydown="if(event.key==='Enter') saveMemberDate('${username}', 'startDate', 'editStartDate')">
                            <button class="mini-btn" onclick="saveMemberDate('${username}', 'startDate', 'editStartDate')">OK</button>
                        </div>
                    </div>
                    <div class="user-info-item">
                        <div class="user-info-label">Frühestmögliche Kündigung</div>
                        <div class="user-info-value">${user.earliestTermination || '31.12.2023'}</div>
                        <div class="date-edit-container">
                            <input type="text" id="editTermDate" placeholder="Neu (tt.mm.jjjj)" onkeydown="if(event.key==='Enter') saveMemberDate('${username}', 'earliestTermination', 'editTermDate')">
                            <button class="mini-btn" onclick="saveMemberDate('${username}', 'earliestTermination', 'editTermDate')">OK</button>
                        </div>
                    </div>
                    <div class="user-info-item">
                        <div class="user-info-label">Kündigungsstatus</div>
                        <select class="contract-select" onchange="updateMemberField('${username}', 'termStatus', this.value)">
                            ${STATUS_TYPES.map(st => `<option value="${st}" ${user.termStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
                        </select>
                    </div>
                    <div class="user-info-item">
                        <div class="user-info-label">Kündigungsgrund</div>
                        <div class="user-info-value">${user.termReason || '-'}</div>
                        <div class="date-edit-container">
                            <input type="text" id="editTermReason" placeholder="Grund eingeben" value="${user.termReason || ''}" onkeydown="if(event.key==='Enter') saveMemberDate('${username}', 'termReason', 'editTermReason')">
                            <button class="mini-btn" onclick="saveMemberDate('${username}', 'termReason', 'editTermReason')">OK</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        return;
    }

    placeholderText.innerHTML = `
        <div class="test-view-container" style="height: 100%; display: flex; flex-direction: column;">
            <button class="back-btn" onclick="showUserDetails('${username}')">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                Zurück zu ${username}
            </button>
            <h2 style="margin-bottom: 20px;">${title}</h2>
            <div class="test-view">test</div>
        </div>
    `;
};

window.saveMemberDate = async function(uidOrUsername, field, inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const user = ALL_MEMBERS.find(m => m.uid === uidOrUsername || m.username === uidOrUsername);
    if (user) {
        const val = input.value.trim();
        user[field] = val;
        saveData();
        if (user.uid && window.FKCloud && typeof window.FKCloud.updateUserProfile === 'function') {
            try {
                await window.FKCloud.updateUserProfile(user.uid, { [field]: val });
            } catch (e) {
                alert("Fehler beim Speichern in der Cloud: " + (e.message || e));
            }
        }
        showUserDetails(user.uid || user.username, 'Vertragdetails');
    }
};

function renderServiceRequests(studios) {
    const filtered = ALL_SERVICE_REQUESTS.filter(r => studios.length === 0 || studios.includes(r.studio));

    placeholderText.innerHTML = `
        <div class="service-view">
            <h3 style="margin-bottom: 20px;">Service Anfragen (${studios.length > 0 ? studios.join(', ') : 'Alle Studios'})</h3>
            <div class="table-scroll-wrapper">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Studio</th>
                            <th>Betreff</th>
                            <th>Status</th>
                            <th>Priorität</th>
                            <th>Datum</th>
                            <th>Aktion</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.map(r => `
                            <tr>
                                <td><strong>${r.id}</strong></td>
                                <td>${r.studio}</td>
                                <td>${r.topic}</td>
                                <td><span class="status-badge ${r.status === 'Abgeschlossen' ? 'status-done' : 'status-pending'}">${r.status}</span></td>
                                <td style="color: ${r.priority === 'Hoch' ? 'red' : 'inherit'}">${r.priority}</td>
                                <td>${r.date}</td>
                                <td><button class="mini-btn" onclick="showRequestDetails('${r.id}')">Details</button></td>
                            </tr>
                        `).join('')}
                        ${filtered.length === 0 ? '<tr><td colspan="7" style="text-align:center; padding: 20px;">Keine Anfragen gefunden.</td></tr>' : ''}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

window.showRequestDetails = function(requestId) {
    const request = ALL_SERVICE_REQUESTS.find(r => r.id === requestId);
    if (!request) return;

    placeholderText.innerHTML = `
        <div class="request-details-view" style="text-align: left; width: 100%;">
            <button class="back-btn" onclick="updateStudioView()">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                Zurück
            </button>

            <h2 style="color: red; margin-bottom: 20px;">Anfrage ${request.id}</h2>

            <table class="member-data-table" style="width: 100%; margin-bottom: 20px;">
                <tr><td><strong>Betreff</strong></td><td>${request.topic}</td></tr>
                <tr><td><strong>Studio</strong></td><td>${request.studio}</td></tr>
                <tr><td><strong>Datum</strong></td><td>${request.date}</td></tr>
                <tr><td><strong>Priorität</strong></td><td><span style="color: ${request.priority === 'Hoch' ? 'red' : 'inherit'}">${request.priority}</span></td></tr>
                <tr><td><strong>Status</strong></td><td><span class="status-badge ${request.status === 'Abgeschlossen' ? 'status-done' : 'status-pending'}">${request.status}</span></td></tr>
            </table>

            <div style="margin-bottom: 20px;">
                <label style="font-weight: bold; display: block; margin-bottom: 10px;">Beschreibung</label>
                <div style="padding: 15px; border: 1px solid rgba(255,0,0,0.2); border-radius: 8px; background: rgba(0,0,0,0.02);">
                    ${request.description}
                </div>
            </div>

            <div class="request-actions">
                <button class="toggle-btn active" onclick="changeRequestStatus('${request.id}')">Status ändern</button>
                <button class="toggle-btn" style="margin-left: 10px;" onclick="addRequestComment('${request.id}')">Kommentar hinzufügen</button>
            </div>
        </div>
    `;
};

window.changeRequestStatus = async function(requestId) {
    const request = ALL_SERVICE_REQUESTS.find(r => r.id === requestId);
    if (!request) return;

    const statuses = ["Offen", "In Bearbeitung", "Abgeschlossen"];
    let nextStatus = statuses[(statuses.indexOf(request.status) + 1) % statuses.length];

    if (confirm(`Status von "${request.status}" auf "${nextStatus}" ändern?`)) {
        request.status = nextStatus;
        saveData();
        if (window.FKCloud && typeof window.FKCloud.saveServiceRequest === 'function') {
            try {
                await window.FKCloud.saveServiceRequest(request);
            } catch (e) {
                alert("Cloud-Fehler bei Service-Anfrage: " + (e.message || e));
            }
        }
        showRequestDetails(requestId);
    }
};

window.addRequestComment = async function(requestId) {
    const comment = prompt("Bitte Kommentar eingeben:");
    if (comment && comment.trim()) {
        const request = ALL_SERVICE_REQUESTS.find(r => r.id === requestId);
        if (request) {
            request.description += `\n\n--- Kommentar am ${new Date().toLocaleDateString()} ---\n${comment.trim()}`;
            saveData();
            if (window.FKCloud && typeof window.FKCloud.saveServiceRequest === 'function') {
                try {
                    await window.FKCloud.saveServiceRequest(request);
                } catch (e) {
                    alert("Cloud-Fehler beim Kommentar-Speichern: " + (e.message || e));
                }
            }
            showRequestDetails(requestId);
        }
    }
};


function renderServiceChats(studios) {
    const filteredChats = ALL_CHATS.filter(c => studios.length === 0 || studios.includes(c.studio));

    placeholderText.innerHTML = `
        <div class="chats-view">
            <h3 style="margin-bottom: 20px;">Service Chats (${studios.length > 0 ? studios.join(', ') : 'Alle Studios'})</h3>
            <div class="table-scroll-wrapper">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Erstellt am</th>
                            <th>Nutzer</th>
                            <th>Nachrichten</th>
                            <th>Letzte Nachricht</th>
                            <th>Studio</th>
                            <th>Status</th>
                            <th>Aktion</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filteredChats.map(c => `
                            <tr>
                                <td>${c.created}</td>
                                <td><strong>${c.username}</strong></td>
                                <td>${c.messageCount}</td>
                                <td style="font-style: italic; color: #666;">"${c.lastMessage}"</td>
                                <td>${c.studio}</td>
                                <td><span class="status-badge ${c.status === 'open' ? 'status-pending' : 'status-done'}">${c.status === 'open' ? 'Offen' : 'Geschlossen'}</span></td>
                                <td><button class="mini-btn" onclick="showChatHistory('${c.id}')">Öffnen</button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

let currentChatUnsub = null;

window.showChatHistory = function(chatId) {
    const chat = ALL_CHATS.find(c => c.id === chatId);
    if (!chat) return;

    // Vorheriges Abo beenden
    if (currentChatUnsub) {
        currentChatUnsub();
        currentChatUnsub = null;
    }

    placeholderText.innerHTML = `
        <div class="chat-history-view">
            <div class="chat-toolbar">
                <button class="icon-btn back-btn" onclick="updateStudioView()">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                </button>
                <div class="user-header-info">
                    <img src="${chat.avatar === 'default' ? 'https://i.pravatar.cc/150?u=' + chat.username : chat.avatar}" class="chat-avatar" alt="Avatar">
                    <div class="user-text">
                        <div class="chat-title" onclick="showUserDetails('${chat.targetUid}')" style="cursor:pointer;">${chat.username}</div>
                        <div class="user-status ${chat.status === 'open' ? 'online' : 'offline'}">${chat.status === 'open' ? 'Online' : 'Geschlossen'}</div>
                    </div>
                </div>
                <button class="icon-btn options-btn" onclick="toggleChatStatus('${chatId}')" title="Status ändern (Offen/Geschlossen)">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" fill="currentColor"/></svg>
                </button>
            </div>
            <div class="chat-divider"></div>
            <div class="chat-messages" id="chatMessageContainer">
                <div style="text-align:center; padding:20px; color:#888;">Lade Nachrichten...</div>
            </div>
            <div class="chat-divider"></div>
            <div class="chat-input-bar">
                <button class="icon-btn plus-btn" onclick="sendChatImage('${chatId}')" title="Bild senden">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" fill="currentColor"/></svg>
                </button>
                <input type="text" id="chatReplyInput" placeholder="Nachricht schreiben..." onkeydown="if(event.key==='Enter') sendChatReply('${chatId}')">
                <button class="send-circle-btn" onclick="sendChatReply('${chatId}')">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" fill="white"/></svg>
                </button>
            </div>
        </div>
    `;

    // Abo für Nachrichten starten
    currentChatUnsub = window.FKCloud.subscribeChatMessages("direct", chatId, currentUser.uid, currentUser.save_username, (messages) => {
        const container = document.getElementById('chatMessageContainer');
        if (!container) return;

        let lastDate = "";
        container.innerHTML = messages.map(m => {
            const dateStr = m.date || "Heute";
            let dateHeader = "";
            if (dateStr !== lastDate) {
                dateHeader = `<div class="chat-date-separator"><span>${dateStr}</span></div>`;
                lastDate = dateStr;
            }
            return `
                ${dateHeader}
                <div class="message ${m.from === 'me' ? 'support' : 'user'}">
                    ${m.isImage ? `<img src="${m.imageUrl}" style="width:100%; border-radius:8px; margin-bottom:5px; border: 1px solid rgba(255,255,255,0.2);">` : ''}
                    <div class="msg-text">${m.text}</div>
                    <div class="msg-time">${m.time}</div>
                </div>
            `;
        }).join('');
        container.scrollTop = container.scrollHeight;
    });

    // Chat als gelesen markieren
    window.FKCloud.markChatRead("direct", chatId, currentUser.uid);
};

window.sendChatReply = async function(chatId) {
    const input = document.getElementById('chatReplyInput');
    if (!input || !input.value.trim()) return;

    const chat = ALL_CHATS.find(c => c.id === chatId);
    if (!chat || !chat.targetUser) return;

    const text = input.value.trim();
    input.value = '';

    try {
        await window.FKCloud.sendDirectMessage(currentUser, chat.targetUser, text);
        // UI aktualisiert sich über Subscription
    } catch (e) {
        alert("Fehler beim Senden: " + e.message);
    }
};

window.sendChatImage = function(chatId) {
    alert("Bild-Upload wird in dieser Version noch nicht unterstützt. Bitte nutzen Sie Textnachrichten.");
};

window.toggleChatStatus = function(chatId) {
    alert("Status-Wechsel (Offen/Geschlossen) ist in der Cloud-Version aktuell nur für Nutzer verfügbar.");
};


window.handleMemberInputKey = function(event, uid, field, input) {
    if (event.key === 'Enter') {
        let value = input.value.trim();

        // Validierungen
        if (field === 'zip') {
            if (value.length !== 5 || isNaN(value)) {
                alert("PLZ muss genau 5 Zahlen sein.");
                input.classList.add('input-error');
                return;
            }
        }
        if (field === 'firstName' || field === 'lastName' || field === 'city') {
            if (value.length < 2) {
                alert("Eingabe muss mindestens 2 Zeichen lang sein.");
                input.classList.add('input-error');
                return;
            }
        }
        if (field === 'email') {
            const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!re.test(value)) {
                alert("Bitte eine gültige E-Mail Adresse eingeben.");
                input.classList.add('input-error');
                return;
            }
        }
        if (field === 'street') {
            if (!value.includes(' ') || value.split(' ').pop().match(/\d+/) === null) {
                alert("Bitte Straße und Hausnummer mit Leerzeichen getrennt eingeben.");
                input.classList.add('input-error');
                return;
            }
        }
        if (field === 'birthday') {
            const dateRe = /^\d{2}\.\d{2}\.\d{4}$/;
            if (!dateRe.test(value)) {
                alert("Geburtsdatum muss im Format tt.mm.jjjj sein.");
                input.classList.add('input-error');
                return;
            }
        }

        input.classList.remove('input-error');
        updateMemberField(uid, field, value);
        input.blur();
    }
};

window.validateEmailInput = function(input) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (re.test(input.value.trim())) {
        input.classList.remove('input-error');
    } else {
        input.classList.add('input-error');
    }
};

window.updateMemberField = async function(uidOrUsername, field, value) {
    const user = ALL_MEMBERS.find(m => m.uid === uidOrUsername || m.username === uidOrUsername);
    if (!user) return;
    const uid = user.uid;

    const updates = {};
    if (field === 'firstName' || field === 'lastName') {
        const parts = user.username.split(' ');
        if (field === 'firstName') {
            parts[0] = value;
            updates.firstName = value;
        } else {
            parts[1] = value;
            updates.lastName = value;
        }
        updates.view_username = parts.join(' ');
        updates.profileName = updates.view_username;
        updates.save_username = updates.view_username.replace(/\s+/g, "").toLowerCase();
    } else if (field === 'gender') {
        updates.gender = value;
    } else if (field === 'zip') {
        updates.zipCode = value;
        updates.zip = value;
    } else if (field === 'city') {
        updates.city = value;
    } else if (field === 'email') {
        updates.email = value;
    } else if (field === 'mobile') {
        updates.phoneMobile = value;
        updates.mobile = value;
    } else if (field === 'phone') {
        updates.phoneLandline = value;
        updates.phone = value;
    } else if (field === 'street') {
        updates.street = value;
    } else if (field === 'birthday') {
        updates.birthDate = value;
        updates.birthday = value;
    } else if (field === 'contract') {
        updates.membershipTier = value;
        updates.contract = value;
        const nextSt = !String(value || '').toLowerCase().includes('kein vertrag') ? 'member' : 'prospect';
        if (window.FKCloud && typeof window.FKCloud.buildAccountStatusFields === 'function') {
            Object.assign(updates, window.FKCloud.buildAccountStatusFields(nextSt, 'webtool_admin'), {
                accountStatusConflict: false,
                accountStatusConflictReason: ''
            });
        }
    } else if (field === 'favStudio' || field === 'studio') {
        updates.favoriteStudio = value;
        updates.currentStudio = value;
    } else if (field === 'termStatus') {
        const nextSt = value === 'Aktiv' ? 'member' : (value === 'Gast' ? 'guest' : 'prospect');
        if (window.FKCloud && typeof window.FKCloud.buildAccountStatusFields === 'function') {
            Object.assign(updates, window.FKCloud.buildAccountStatusFields(nextSt, 'webtool_admin'), {
                accountStatusConflict: false,
                accountStatusConflictReason: ''
            });
        }
        updates.termStatus = value;
    } else {
        updates[field] = value;
    }

    try {
        await window.FKCloud.updateUserProfile(uid, updates);
        console.log(`Updated cloud field ${field} for ${uid} to ${value}`);
        // UI aktualisiert sich über den Cloud-Subscription-Stream automatisch.
    } catch (e) {
        alert("Fehler beim Speichern in der Cloud: " + e.message);
    }
};

// Refresh Button Event
const refreshBtn = document.getElementById('refreshBtn');
if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
        refreshBtn.classList.add('rotating');
        setTimeout(() => {
            refreshBtn.classList.remove('rotating');
            updateStudioView();
        }, 500);
    });
}

// Event-Listener für Sub-Tabs in der Studio-Ansicht
document.querySelectorAll('#studioSubNav .sub-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('#studioSubNav .sub-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        updateStudioView();
    });
});

closeMenu.addEventListener('click', () => sideMenu.classList.remove('active'));
closeProfile.addEventListener('click', () => profileMenu.classList.remove('active'));

document.addEventListener('click', (e) => {
    if (!sideMenu.contains(e.target) && !openMenu.contains(e.target)) sideMenu.classList.remove('active');
    if (!profileMenu.contains(e.target) && !openProfile.contains(e.target) && !openProfile.contains(e.target.parentElement)) profileMenu.classList.remove('active');
});

function applyWebToolTheme(mode) {
    localStorage.setItem('fk_webapp_theme', mode);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
    document.documentElement.classList.toggle('dark-mode', isDark);
    document.body.classList.toggle('dark-mode', isDark);
    document.querySelectorAll('input[name="wtThemeMode"]').forEach(r => {
        r.checked = (r.value === mode);
    });
}

if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if ((localStorage.getItem('fk_webapp_theme') || 'light') === 'system') {
            applyWebToolTheme('system');
        }
    });
}

function openAppearanceModal() {
    sideMenu.classList.remove('active');
    profileMenu.classList.remove('active');
    if (switchAppPopup) switchAppPopup.classList.remove('on');
    if (companyAddressPopup) companyAddressPopup.classList.remove('on');
    if (systemUpdatePopup) systemUpdatePopup.classList.remove('on');
    const currentMode = localStorage.getItem('fk_webapp_theme') || (document.body.classList.contains('dark-mode') ? 'dark' : 'light');
    document.querySelectorAll('input[name="wtThemeMode"]').forEach(r => {
        r.checked = (r.value === currentMode);
    });
    if (appearanceScrim) appearanceScrim.classList.add('on');
    if (appearancePopup) appearancePopup.classList.add('on');
}

function openSwitchAppModal() {
    sideMenu.classList.remove('active');
    profileMenu.classList.remove('active');
    if (appearancePopup) appearancePopup.classList.remove('on');
    if (companyAddressPopup) companyAddressPopup.classList.remove('on');
    if (systemUpdatePopup) systemUpdatePopup.classList.remove('on');
    if (appearanceScrim) appearanceScrim.classList.add('on');
    if (switchAppPopup) switchAppPopup.classList.add('on');
}

async function openCompanyAddressModal() {
    sideMenu.classList.remove('active');
    profileMenu.classList.remove('active');
    closeAppearanceModal();
    if (typeof window.selectPlatform === 'function') {
        window.selectPlatform('inhalte', 'inhalte-briefkopf');
    }
}

function closeAppearanceModal() {
    if (appearanceScrim) appearanceScrim.classList.remove('on');
    if (appearancePopup) appearancePopup.classList.remove('on');
    if (switchAppPopup) switchAppPopup.classList.remove('on');
    if (companyAddressPopup) companyAddressPopup.classList.remove('on');
    if (systemUpdatePopup) systemUpdatePopup.classList.remove('on');
}

function refreshSystemUpdateModalState() {
    const sysCloud = document.getElementById('wtSysCloudStatus');
    const keyInput = document.getElementById('wtCloudApiKeyInput');
    const importBtn = document.getElementById('btnImportCloudConfigFile');
    const verInfo = document.getElementById('wtUpdaterVersionInfo');
    const ready = Boolean(window.FKCloud && window.FKCloud.init());
    if (sysCloud) {
        sysCloud.className = 'sys-status-box ' + (ready ? 'is-ok' : 'is-err');
        sysCloud.textContent = ready
            ? `Verbunden mit Projekt ${window.FKCloud.getProjectId()}`
            : (window.FKCloud && window.FKCloud.getLastError ? window.FKCloud.getLastError() : 'Cloud nicht verbunden');
    }
    if (keyInput && !keyInput.value) {
        const cfgKey = window.FITNESSKIND_CLOUD_CONFIG && window.FITNESSKIND_CLOUD_CONFIG.apiKey;
        const storedKey = localStorage.getItem('fk_cloud_api_key') || sessionStorage.getItem('fk_cloud_api_key') || '';
        const candidate = (cfgKey && cfgKey !== 'YOUR_FIREBASE_WEB_API_KEY') ? cfgKey : storedKey;
        if (candidate) keyInput.value = candidate;
    }
    const isDesktop = Boolean(window.FKDesktop && window.FKDesktop.isNativeDesktop);
    if (importBtn) {
        importBtn.style.display = isDesktop ? '' : 'none';
    }
    if (verInfo) {
        if (isDesktop && typeof window.FKDesktop.getStatus === 'function') {
            window.FKDesktop.getStatus().then(st => {
                if (!st) return;
                const commitPart = st.currentCommit ? ` · Stand ${String(st.currentCommit).slice(0, 7)}` : '';
                verInfo.textContent = `Windows-App v${st.appVersion || '1.0.0'}${commitPart}`;
            }).catch(() => {});
        } else {
            verInfo.textContent = 'Browser-Version (WebToolFK) aktiv';
        }
    }
}

function openSystemUpdateModal(focusKeyInput) {
    if (sideMenu) sideMenu.classList.remove('active');
    if (profileMenu) profileMenu.classList.remove('active');
    if (appearancePopup) appearancePopup.classList.remove('on');
    if (switchAppPopup) switchAppPopup.classList.remove('on');
    if (companyAddressPopup) companyAddressPopup.classList.remove('on');
    const keyMsg = document.getElementById('wtCloudKeyMsg');
    const updMsg = document.getElementById('wtUpdaterMsg');
    if (keyMsg) keyMsg.textContent = '';
    if (updMsg) updMsg.textContent = '';
    refreshSystemUpdateModalState();
    if (appearanceScrim) appearanceScrim.classList.add('on');
    if (systemUpdatePopup) systemUpdatePopup.classList.add('on');
    if (focusKeyInput) {
        const keyInput = document.getElementById('wtCloudApiKeyInput');
        if (keyInput) setTimeout(() => keyInput.focus(), 80);
    }
}

if (openSystemUpdatePopupBtn) {
    openSystemUpdatePopupBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openSystemUpdateModal(false);
    });
}
if (closeSystemUpdatePopupBtn) closeSystemUpdatePopupBtn.addEventListener('click', closeAppearanceModal);

const btnSaveCloudApiKey = document.getElementById('btnSaveCloudApiKey');
if (btnSaveCloudApiKey) {
    btnSaveCloudApiKey.addEventListener('click', async () => {
        const inputEl = document.getElementById('wtCloudApiKeyInput');
        const msgEl = document.getElementById('wtCloudKeyMsg');
        const val = (inputEl && inputEl.value ? inputEl.value : '').trim();
        if (!val) {
            if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'Bitte zuerst einen API-Key eingeben.'; }
            return;
        }
        btnSaveCloudApiKey.disabled = true;
        try {
            if (!window.FKCloud || typeof window.FKCloud.saveAndConnectApiKey !== 'function') {
                throw new Error('Cloud-Bridge nicht geladen.');
            }
            const res = await window.FKCloud.saveAndConnectApiKey(val);
            updateCloudStatusBadge();
            refreshSystemUpdateModalState();
            if (msgEl) {
                msgEl.style.color = res.connected ? '#16a34a' : '#dc2626';
                msgEl.textContent = res.connected
                    ? '✓ Cloud-Key gespeichert und direkt verbunden.'
                    : ('Key gespeichert, aber Cloud nicht bereit: ' + (res.lastError || res.status));
            }
        } catch (err) {
            if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = err && err.message ? err.message : String(err); }
        } finally {
            btnSaveCloudApiKey.disabled = false;
        }
    });
}

const btnImportCloudConfigFile = document.getElementById('btnImportCloudConfigFile');
if (btnImportCloudConfigFile) {
    btnImportCloudConfigFile.addEventListener('click', async () => {
        const msgEl = document.getElementById('wtCloudKeyMsg');
        if (!window.FKDesktop || typeof window.FKDesktop.importCloudConfig !== 'function') return;
        const res = await window.FKDesktop.importCloudConfig();
        if (res && res.error && msgEl) {
            msgEl.style.color = '#dc2626';
            msgEl.textContent = res.error;
        } else if (res && res.ok && msgEl) {
            msgEl.style.color = '#16a34a';
            msgEl.textContent = '✓ cloud-config.local.js übernommen – Seite wird neu geladen.';
        }
    });
}

const btnCheckAppUpdates = document.getElementById('btnCheckAppUpdates');
const btnInstallAppUpdate = document.getElementById('btnInstallAppUpdate');
const wtUpdateState = { dismissedCommit: '' };
const wtEnergyAnim = { rafId: 0, displayPct: 0, targetPct: 0, active: false, phase: 0 };

function renderWebToolEnergyWave() {
    const wrap = document.getElementById('wtUpdaterProgressWrap');
    const barEl = document.getElementById('wtUpdaterProgressBar');
    const canvas = document.getElementById('wtUpdaterWaveCanvas');
    if (!wrap || !barEl || wrap.style.display === 'none') {
        wtEnergyAnim.rafId = 0;
        return;
    }

    const diff = wtEnergyAnim.targetPct - wtEnergyAnim.displayPct;
    if (Math.abs(diff) > 0.08) {
        wtEnergyAnim.displayPct += diff * 0.14;
    } else {
        wtEnergyAnim.displayPct = wtEnergyAnim.targetPct;
    }
    const pct = Math.max(0, Math.min(100, wtEnergyAnim.displayPct));
    barEl.style.width = `${pct.toFixed(2)}%`;
    wrap.setAttribute('aria-valuenow', String(Math.round(pct)));

    if (canvas) {
        const w = Math.max(120, Math.round(canvas.clientWidth || 380));
        const h = Math.max(20, Math.round(canvas.clientHeight || 26));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.clearRect(0, 0, w, h);
            const fillW = Math.max(0, Math.min(w, (pct / 100) * w));
            if (fillW > 4) {
                const midY = h / 2;
                wtEnergyAnim.phase += 0.16;
                ctx.save();
                ctx.beginPath();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                for (let x = 0; x <= fillW; x += 2) {
                    const edgeFade = Math.min(1, x / 18, Math.max(0, (fillW - x) / 14));
                    const wave = Math.sin(x * 0.085 - wtEnergyAnim.phase * 1.9) * 4.6
                        + Math.sin(x * 0.21 + wtEnergyAnim.phase * 2.8) * 2.6;
                    const spike = Math.pow(Math.max(0, Math.sin(x * 0.035 - wtEnergyAnim.phase * 1.4)), 6) * 5.2;
                    const y = midY + (wave + spike) * edgeFade * (wtEnergyAnim.active ? 1 : 0.35);
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.shadowColor = '#ff3848';
                ctx.shadowBlur = 10;
                ctx.strokeStyle = 'rgba(255, 195, 200, 0.92)';
                ctx.lineWidth = 2;
                ctx.stroke();

                const tipGrad = ctx.createRadialGradient(fillW, midY, 0, fillW, midY, 11);
                tipGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
                tipGrad.addColorStop(0.45, 'rgba(255, 58, 74, 0.85)');
                tipGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');
                ctx.fillStyle = tipGrad;
                ctx.beginPath();
                ctx.arc(fillW, midY, 11, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
    }

    if (wtEnergyAnim.active || Math.abs(wtEnergyAnim.targetPct - wtEnergyAnim.displayPct) > 0.12) {
        wtEnergyAnim.rafId = requestAnimationFrame(renderWebToolEnergyWave);
    } else {
        wtEnergyAnim.rafId = 0;
    }
}

function applyWebToolUpdateProgress(p) {
    const wrap = document.getElementById('wtUpdaterProgressWrap');
    const barEl = document.getElementById('wtUpdaterProgressBar');
    const phaseEl = document.getElementById('wtUpdaterProgressPhase');
    const pctEl = document.getElementById('wtUpdaterProgressPercent');
    if (!wrap) return;
    if (!p) {
        if (wtEnergyAnim.rafId) {
            cancelAnimationFrame(wtEnergyAnim.rafId);
            wtEnergyAnim.rafId = 0;
        }
        wtEnergyAnim.active = false;
        wtEnergyAnim.targetPct = 0;
        wtEnergyAnim.displayPct = 0;
        if (barEl) barEl.style.width = '0%';
        if (pctEl) pctEl.textContent = '0 %';
        wrap.setAttribute('aria-valuenow', '0');
        wrap.style.display = 'none';
        return;
    }
    const target = Math.max(0, Math.min(100, Math.round(Number(p.percent) || 0)));
    wrap.style.display = 'block';
    wrap.setAttribute('aria-valuenow', String(target));
    if (pctEl) pctEl.textContent = `${target} %`;
    if (phaseEl) {
        phaseEl.textContent = p.label
            ? String(p.label)
            : (p.error ? 'Fehler beim Update' : (p.done || target >= 100 ? 'Update bereit' : 'Update wird verarbeitet…'));
    }
    wtEnergyAnim.targetPct = target;
    wtEnergyAnim.active = Boolean(p.active && target < 100);
    if (p.done) wtEnergyAnim.displayPct = 100;
    if (!wtEnergyAnim.rafId) {
        wtEnergyAnim.rafId = requestAnimationFrame(renderWebToolEnergyWave);
    }
}

function formatWtBerlinNow() {
    try {
        return new Date().toLocaleString('de-DE', {
            timeZone: 'Europe/Berlin',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) + ' Uhr (MEZ)';
    } catch (_) {
        return new Date().toISOString();
    }
}

function applyWebToolUpdateBadge(res) {
    const burgerBadge = document.getElementById('wtBurgerUpdateBadge');
    const menuBadge = document.getElementById('wtMenuUpdateBadge');
    const banner = document.getElementById('wtUpdateBanner');
    const bannerCount = document.getElementById('wtUpdateBannerCount');
    const bannerText = document.getElementById('wtUpdateBannerText');
    const statusEl = document.getElementById('wtUpdaterStatusText');

    if (!res || !res.ok || !res.hasUpdate) {
        if (burgerBadge) burgerBadge.style.display = 'none';
        if (menuBadge) menuBadge.style.display = 'none';
        if (banner) banner.style.display = 'none';
        return;
    }

    const count = Math.max(1, Number(res.updateCount) || 1);
    const label = count > 99 ? '99+' : String(count);
    if (burgerBadge) {
        burgerBadge.textContent = label;
        burgerBadge.style.display = '';
    }
    if (menuBadge) {
        menuBadge.textContent = label;
        menuBadge.style.display = '';
    }
    if (bannerCount) bannerCount.textContent = label;
    if (bannerText) {
        bannerText.textContent = count === 1 ? '1 neues Update verfügbar' : `${count} neue Updates verfügbar`;
    }
    if (banner) {
        const isDismissed = res.remoteCommit && wtUpdateState.dismissedCommit === res.remoteCommit;
        banner.dataset.remoteCommit = String(res.remoteCommit || '');
        banner.style.display = isDismissed ? 'none' : '';
    }
    if (statusEl && res.remoteVersion) {
        const remSha = res.remoteShortSha ? ` (${res.remoteShortSha})` : '';
        const src = res.source || 'GitHub Compare API';
        const ts = res.checkedAtBerlin || formatWtBerlinNow();
        statusEl.textContent = `${count === 1 ? '1 neuer Commit' : `${count} neue Commits`} verfügbar: v${res.remoteVersion}${remSha} · Quelle: ${src} · Stand: ${ts}`;
    }
}

const btnWtBannerOpenUpdater = document.getElementById('btnWtBannerOpenUpdater');
const btnWtBannerDismiss = document.getElementById('btnWtBannerDismiss');
if (btnWtBannerOpenUpdater) {
    btnWtBannerOpenUpdater.addEventListener('click', () => {
        const banner = document.getElementById('wtUpdateBanner');
        if (banner) banner.style.display = 'none';
        openSystemUpdateModal(false);
    });
}
if (btnWtBannerDismiss) {
    btnWtBannerDismiss.addEventListener('click', () => {
        const banner = document.getElementById('wtUpdateBanner');
        if (banner) {
            wtUpdateState.dismissedCommit = banner.dataset.remoteCommit || wtUpdateState.dismissedCommit;
            banner.style.display = 'none';
        }
    });
}

if (window.FKDesktop && typeof window.FKDesktop.onUpdateProgress === 'function') {
    window.FKDesktop.onUpdateProgress(payload => applyWebToolUpdateProgress(payload));
}
if (window.FKDesktop && typeof window.FKDesktop.onUpdateAvailable === 'function') {
    window.FKDesktop.onUpdateAvailable(payload => applyWebToolUpdateBadge(payload));
}

if (btnCheckAppUpdates) {
    btnCheckAppUpdates.addEventListener('click', async () => {
        const statusEl = document.getElementById('wtUpdaterStatusText');
        const msgEl = document.getElementById('wtUpdaterMsg');
        if (msgEl) msgEl.textContent = '';
        if (!window.FKDesktop || typeof window.FKDesktop.checkForUpdates !== 'function') {
            if (statusEl) statusEl.textContent = `Im Browser ist stets die aktuell geladene Version aktiv · Stand: ${formatWtBerlinNow()}`;
            if (btnInstallAppUpdate) {
                btnInstallAppUpdate.textContent = 'Seite neu laden';
                btnInstallAppUpdate.style.display = '';
                btnInstallAppUpdate.onclick = () => window.location.reload();
            }
            return;
        }
        btnCheckAppUpdates.disabled = true;
        if (statusEl) statusEl.textContent = 'Prüfe GitHub auf neue Versionen…';
        try {
            const res = await window.FKDesktop.checkForUpdates();
            if (!res || !res.ok) {
                if (statusEl) statusEl.textContent = (res && res.error) ? res.error : 'Update-Prüfung fehlgeschlagen.';
                return;
            }
            applyWebToolUpdateBadge(res);
            const curVer = res.currentVersion || '1.0.0';
            const remVer = res.remoteVersion || curVer;
            const remSha = res.remoteShortSha ? ` (${res.remoteShortSha})` : '';
            const msgLine = res.remoteMessage ? ` · ${res.remoteMessage}` : '';
            const src = res.source || 'GitHub Compare API';
            const ts = res.checkedAtBerlin || formatWtBerlinNow();
            if (res.hasUpdate) {
                const count = Math.max(1, Number(res.updateCount) || 1);
                if (statusEl) statusEl.textContent = `${count === 1 ? '1 neuer Commit' : `${count} neue Commits`} verfügbar: v${remVer}${remSha}${msgLine} · Quelle: ${src} · Stand: ${ts}`;
                if (btnInstallAppUpdate) {
                    btnInstallAppUpdate.textContent = res.canAutoUpdate ? 'Update jetzt installieren' : 'Auf GitHub öffnen';
                    btnInstallAppUpdate.style.display = '';
                }
            } else {
                if (statusEl) statusEl.textContent = `Du nutzt bereits den aktuellsten Stand (v${curVer}${remSha}${msgLine}) · Quelle: ${src} · Stand: ${ts}`;
                if (btnInstallAppUpdate) {
                    btnInstallAppUpdate.style.display = res.canAutoUpdate ? '' : 'none';
                    btnInstallAppUpdate.textContent = 'Setup / Sync erneut ausführen';
                }
            }
        } catch (err) {
            if (statusEl) statusEl.textContent = 'Fehler bei Update-Prüfung: ' + (err && err.message ? err.message : String(err));
        } finally {
            btnCheckAppUpdates.disabled = false;
        }
    });
}
if (btnInstallAppUpdate) {
    btnInstallAppUpdate.addEventListener('click', async () => {
        const msgEl = document.getElementById('wtUpdaterMsg');
        const statusEl = document.getElementById('wtUpdaterStatusText');
        if (!window.FKDesktop || typeof window.FKDesktop.installAppUpdate !== 'function') return;
        btnInstallAppUpdate.disabled = true;
        if (btnCheckAppUpdates) btnCheckAppUpdates.disabled = true;
        if (msgEl) { msgEl.style.color = '#6b7280'; msgEl.textContent = 'Update läuft…'; }
        applyWebToolUpdateProgress({ percent: 4, active: true });
        try {
            const res = await window.FKDesktop.installAppUpdate();
            if (res && res.ok) {
                applyWebToolUpdateProgress({ percent: 100, active: false, done: true });
                if (msgEl) { msgEl.style.color = '#16a34a'; msgEl.textContent = res.message || '✓ Setup-Installer für das Update wurde gestartet.'; }
            } else if (res && res.fallbackUrl) {
                applyWebToolUpdateProgress(null);
                if (statusEl) statusEl.textContent = res.error || 'Kein direkter Auto-Install möglich – GitHub wird geöffnet.';
                if (typeof window.FKDesktop.openExternal === 'function') {
                    await window.FKDesktop.openExternal(res.fallbackUrl);
                }
            } else {
                applyWebToolUpdateProgress({ percent: 0, active: false, error: true });
                if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = (res && res.error) || 'Update konnte nicht installiert werden.'; }
            }
        } catch (err) {
            applyWebToolUpdateProgress({ percent: 0, active: false, error: true });
            if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = err && err.message ? err.message : String(err); }
        } finally {
            btnInstallAppUpdate.disabled = false;
            if (btnCheckAppUpdates) btnCheckAppUpdates.disabled = false;
        }
    });
}

applyWebToolTheme(localStorage.getItem('fk_webapp_theme') || 'light');

if (openAppearancePopupBtn) {
    openAppearancePopupBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openAppearanceModal();
    });
}
if (openCompanyAddressPopupBtn) {
    openCompanyAddressPopupBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openCompanyAddressModal();
    });
}
if (switchToWebAppBtn) {
    switchToWebAppBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openSwitchAppModal();
    });
}
if (closeAppearancePopupBtn) closeAppearancePopupBtn.addEventListener('click', closeAppearanceModal);
if (closeSwitchAppPopupBtn) closeSwitchAppPopupBtn.addEventListener('click', closeAppearanceModal);
if (closeCompanyAddressPopupBtn) closeCompanyAddressPopupBtn.addEventListener('click', closeAppearanceModal);
if (appearanceScrim) appearanceScrim.addEventListener('click', closeAppearanceModal);
if (btnSaveCompanyAddress) {
    btnSaveCompanyAddress.addEventListener('click', async () => {
        const getVal = id => (document.getElementById(id)?.value || '').trim();
        const payload = {
            companyName: getVal('wtCompanyName'),
            department: getVal('wtCompanyDept'),
            street: getVal('wtCompanyStreet'),
            zipCode: getVal('wtCompanyZip'),
            city: getVal('wtCompanyCity'),
            country: getVal('wtCompanyCountry') || 'Deutschland',
            phone: getVal('wtCompanyPhone'),
            email: getVal('wtCompanyEmail'),
            footerNote: getVal('wtCompanyFooter')
        };
        const msgEl = document.getElementById('wtCompanySaveMsg');
        try { localStorage.setItem('fk_webtool_company_profile_v1', JSON.stringify(payload)); } catch (_) {}
        if (window.FKCloud && typeof window.FKCloud.saveCompanyProfile === 'function') {
            btnSaveCompanyAddress.disabled = true;
            try {
                const saved = await window.FKCloud.saveCompanyProfile(payload);
                try { localStorage.setItem('fk_webtool_company_profile_v1', JSON.stringify(saved)); } catch (_) {}
                if (msgEl) { msgEl.style.color = '#16a34a'; msgEl.textContent = '✓ Unternehmensadresse in der Cloud gespeichert.'; }
                window.dispatchEvent(new CustomEvent('fk-company-profile-updated', { detail: saved }));
            } catch (err) {
                if (msgEl) { msgEl.style.color = '#dc2626'; msgEl.textContent = 'Cloud-Fehler: ' + (err.message || err); }
            } finally {
                btnSaveCompanyAddress.disabled = false;
            }
        } else {
            if (msgEl) { msgEl.style.color = '#16a34a'; msgEl.textContent = '✓ Lokal gespeichert.'; }
            window.dispatchEvent(new CustomEvent('fk-company-profile-updated', { detail: payload }));
        }
    });
}
if (btnSaveTheme) {
    btnSaveTheme.addEventListener('click', () => {
        const sel = document.querySelector('input[name="wtThemeMode"]:checked');
        applyWebToolTheme(sel ? sel.value : 'light');
        closeAppearanceModal();
    });
}
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && appearanceScrim && appearanceScrim.classList.contains('on')) {
        closeAppearanceModal();
    }
});

// Cloud-Status & gespeicherter Nutzername beim Start prüfen
window.addEventListener('DOMContentLoaded', () => {
    updateCloudStatusBadge();
    const savedUser = localStorage.getItem('stayLoggedInUser');
    if (savedUser) {
        usernameInput.value = savedUser;
        if (stayLoggedInToggle) stayLoggedInToggle.checked = true;
    }
});

window.addEventListener('beforeunload', () => {
    if (currentUser && window.FKCloud && typeof window.FKCloud.setKundenserviceOnline === 'function') {
        window.FKCloud.setKundenserviceOnline(false);
    }
});

// Kamera & Foto Logik
let currentStream = null;
let currentPhotoUser = null;

window.openCameraModal = function(uid) {
    const user = (uid === 'WIZARD') ? { img: joinWizardData.profilePic || 'https://via.placeholder.com/150?text=User', username: 'Neuer Nutzer' } : ALL_MEMBERS.find(m => m.uid === uid);
    if (!user) return;

    currentPhotoUser = (uid === 'WIZARD') ? null : uid;
    const modal = document.getElementById('cameraModal');
    const currentImg = document.getElementById('currentProfilePic');
    const statusText = document.getElementById('cameraStatus');
    const takeBtn = document.getElementById('takePicBtn');
    const video = document.getElementById('videoStream');
    const preview = document.getElementById('cameraPreview');

    currentImg.src = user.img;
    modal.style.display = 'flex';
    statusText.textContent = "Kamera wird geprüft...";
    takeBtn.textContent = "Neues Bild aufnehmen";
    takeBtn.onclick = startCamera;

    video.style.display = 'none';
    preview.classList.add('gray');

    checkCamera();
};

async function checkCamera() {
    const statusText = document.getElementById('cameraStatus');
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === 'videoinput');

        if (videoDevices.length === 0) {
            statusText.textContent = "Keine Kamera erkannt";
        } else {
            statusText.textContent = "Kamera bereit: " + (videoDevices[0].label || "Standard Kamera");
        }
    } catch (err) {
        statusText.textContent = "Kein Zugriff auf Kamera oder Fehler";
    }
}

async function startCamera() {
    const video = document.getElementById('videoStream');
    const preview = document.getElementById('cameraPreview');
    const takeBtn = document.getElementById('takePicBtn');
    const statusText = document.getElementById('cameraStatus');

    try {
        currentStream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = currentStream;
        video.style.display = 'block';
        preview.classList.remove('gray');

        const tracks = currentStream.getVideoTracks();
        if (tracks.length > 0) {
            statusText.textContent = "Aktiv: " + (tracks[0].label || "Kamera");
        }

        takeBtn.textContent = "Bestätigen";
        takeBtn.onclick = capturePhoto;
    } catch (err) {
        alert("Kamera konnte nicht gestartet werden: " + err.message);
        statusText.textContent = "Zugriff verweigert";
    }
}

function capturePhoto() {
    const video = document.getElementById('videoStream');
    const canvas = document.getElementById('captureCanvas');
    const context = canvas.getContext('2d');

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);

    if (window.onCameraCaptureCallback) {
        window.onCameraCaptureCallback(dataUrl);
        window.onCameraCaptureCallback = null;
    } else {
        const user = ALL_MEMBERS.find(m => m.uid === currentPhotoUser);
        if (user) {
            window.FKCloud.updateUserProfile(user.uid, {
                profilePicUrl: dataUrl
            }).then(() => {
                console.log("Neues Profilbild für " + user.username + " in Cloud gespeichert.");
            }).catch(err => {
                alert("Fehler beim Upload des Profilbilds: " + err.message);
            });
        }
    }

    stopCamera();
    closeCameraModalFunc();
    if (currentPhotoUser) showUserDetails(currentPhotoUser);
}

function stopCamera() {
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
        currentStream = null;
    }
}

function closeCameraModalFunc() {
    stopCamera();
    document.getElementById('cameraModal').style.display = 'none';
}

const closeCameraModal = document.getElementById('closeCameraModal');
if (closeCameraModal) closeCameraModal.addEventListener('click', closeCameraModalFunc);
