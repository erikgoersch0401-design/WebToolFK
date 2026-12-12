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
const themeSelect = document.getElementById('themeSelect');
const stayLoggedInToggle = document.getElementById('stayLoggedInToggle');

// Studios & Auswahl
const STUDIOS = ["Euskirchen", "Bergheim", "Lohmar", "Bendorf", "Koblenz", "Mühlheim-Kärlich", "Groß-Gerau"];
let selectedStudios = [];
let checkInMode = 'aktuell'; // 'aktuell' oder 'historie'
let memberSearchTerm = "";
let memberFilterCategory = "username";
let contractTopCategory = 'Mitglieder';
let contractStatusCategory = 'Aktiv';

// Cloud Konfiguration & Berechtigte Nutzer (API-Key kommt ausschließlich aus cloud-config.local.js / sicherem Speicher)
const CLOUD_KEY = (window.FITNESSKIND_CLOUD_CONFIG && window.FITNESSKIND_CLOUD_CONFIG.apiKey) || "";
const AUTHORIZED_USERS = ["FitnessKind Admin", "ErikGörsch12"];

// Zentrale Nutzerliste (Simuliert die Cloud-Daten)
let ALL_MEMBERS = JSON.parse(localStorage.getItem('ALL_MEMBERS')) || [
    {
        added: "15.01.2023",
        contract: "Gold-Abo",
        username: "Max Mustermann",
        openPayments: "0,00 €",
        studio: "Bergheim",
        favStudio: "Bergheim",
        lastCheckIn: "27.10.2023 14:20",
        img: "https://i.pravatar.cc/150?u=max",
        startDate: "01.01.2023",
        earliestTermination: "31.12.2023",
        termStatus: "Aktiv",
        termReason: ""
    },
    {
        added: "20.02.2023",
        contract: "Basis",
        username: "Anna Schmidt",
        openPayments: "15,00 €",
        studio: "Euskirchen",
        favStudio: "Euskirchen",
        lastCheckIn: "26.10.2023 09:15",
        img: "https://i.pravatar.cc/150?u=anna",
        startDate: "01.03.2023",
        earliestTermination: "28.02.2024",
        termStatus: "Aktiv",
        termReason: ""
    },
    {
        added: "10.05.2023",
        contract: "Platin",
        username: "Erik Görsch",
        openPayments: "0,00 €",
        studio: "Koblenz",
        favStudio: "Koblenz",
        lastCheckIn: "27.10.2023 18:45",
        img: "https://i.pravatar.cc/150?u=erik",
        startDate: "01.06.2023",
        earliestTermination: "31.05.2024",
        termStatus: "Aktiv",
        termReason: ""
    }
];

const CONTRACT_TYPES = ["Basis", "Silber", "Gold-Abo", "Platin", "Premium"];
const STATUS_TYPES = ["Aktiv", "Gekündigt", "Stillgelegt"];

// Mock-Chats
let ALL_CHATS = JSON.parse(localStorage.getItem('ALL_CHATS')) || [
    { id: "c1", username: "Max Mustermann", lastMessage: "Hallo, mein Schrank klemmt.", time: "10:30", studio: "Bergheim", status: "open", created: "27.10.2023", messageCount: 3 },
    { id: "c2", username: "Anna Schmidt", lastMessage: "Danke für die Hilfe!", time: "09:45", studio: "Euskirchen", status: "closed", created: "26.10.2023", messageCount: 5 },
    { id: "c3", username: "Erik Görsch", lastMessage: "Wann startet der HIIT Kurs?", time: "Gestern", studio: "Koblenz", status: "open", created: "25.10.2023", messageCount: 2 }
];

let CHAT_MESSAGES = JSON.parse(localStorage.getItem('CHAT_MESSAGES')) || {
    "c1": [
        { sender: "User", text: "Hallo, mein Schrank klemmt.", time: "10:20", date: "27.10.2023" },
        { sender: "Support", text: "Welche Nummer hat der Schrank?", time: "10:25", date: "27.10.2023" },
        { sender: "User", text: "Die 124 in der Herrenumkleide.", time: "10:30", date: "27.10.2023" }
    ],
    "c3": [
        { sender: "User", text: "Wann startet der HIIT Kurs?", time: "18:00", date: "25.10.2023" },
        { sender: "Support", text: "Morgen um 10:30 Uhr.", time: "18:05", date: "25.10.2023" }
    ]
};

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



const ALL_COURSES = JSON.parse(localStorage.getItem('ALL_COURSES')) || [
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


const ALL_EMPLOYEES = [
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
    profileMenu.classList.toggle('active');
    sideMenu.classList.remove('active');
});

// 3: Login Logik
function performLogin() {
    const user = usernameInput.value.trim();

    // Suche nach dem Nutzer (Case-Insensitive)
    const isAuthorized = AUTHORIZED_USERS.some(u => u.toLowerCase() === user.toLowerCase());

    if (isAuthorized) {
        if (stayLoggedInToggle && stayLoggedInToggle.checked) {
            localStorage.setItem('stayLoggedInUser', user);
        }

        const profileDisplay = document.getElementById('profileUsernameDisplay');
        if (profileDisplay) profileDisplay.textContent = user;

        loginArea.style.display = 'none';
        homeScreen.style.display = 'block';
        openProfile.style.display = 'block';

        showView('dashboard');
        initStudios();
    } else {
        alert("Zugriff verweigert: Dieser Nutzer ist nicht berechtigt.");
    }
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
            const user = usernameInput.value;
            if (user && AUTHORIZED_USERS.includes(user)) {
                localStorage.setItem('stayLoggedInUser', user);
            }
        } else {
            localStorage.removeItem('stayLoggedInUser');
        }
    });
}

// 4: Abmelden Logik
logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('stayLoggedInUser');
    homeScreen.style.display = 'none';
    openProfile.style.display = 'none';
    loginArea.style.display = 'flex';
    profileMenu.classList.remove('active');
    document.getElementById('studioSubNav').style.display = 'none';
    document.body.classList.remove('has-sub-nav');

    usernameInput.value = '';
    if (passwordInput) passwordInput.value = '';
    if (stayLoggedInToggle) stayLoggedInToggle.checked = false;
});

// 5: Homescreen Navigation
const navItems = document.querySelectorAll('.right-menu-item');
const placeholderText = document.getElementById('mainContentPlaceholder');
const studioSubNav = document.getElementById('studioSubNav');

// Event-Listener für Hauptmenü direkt binden
navItems.forEach(item => {
    item.addEventListener('click', () => {
        const target = item.getAttribute('data-target');
        showView(target);
    });
});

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

window.saveBankDetails = function() {
    ADMIN_BANK_DETAILS.accountHolder = document.getElementById('bankAccountHolder').value.trim();
    ADMIN_BANK_DETAILS.iban = document.getElementById('bankIban').value.trim();
    ADMIN_BANK_DETAILS.bic = document.getElementById('bankBic').value.trim();
    ADMIN_BANK_DETAILS.bankName = document.getElementById('bankName').value.trim();

    saveData();
    alert("Bankverbindung wurde erfolgreich gespeichert.");
};

window.showView = function(target) {
    const items = document.querySelectorAll('.right-menu-item');
    items.forEach(item => {
        item.classList.remove('active');
        if (item.getAttribute('data-target') === target) item.classList.add('active');
    });

    if (target === 'studios') {
        studioSubNav.style.display = 'flex';
        document.body.classList.add('has-sub-nav');
        updateStudioView();
    } else if (target === 'vertraege') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderContractManagement();
    } else if (target === 'bankverbindung') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderBankDetails();
    } else if (target === 'dashboard') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderDashboard();
    } else if (target === 'daten') {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        renderDataSummary();
    } else {
        studioSubNav.style.display = 'none';
        document.body.classList.remove('has-sub-nav');
        placeholderText.innerHTML = `<div class="placeholder-text">Ansicht: ${target}</div>`;
    }
}

function renderDashboard() {
    placeholderText.innerHTML = `
        <div class="dashboard-view">
            <h2 style="color: red; margin-bottom: 30px; text-align: left;">Dashboard Themen</h2>
            <div class="dashboard-grid">
                <div class="dash-card">
                    <div class="user-info-label">Check-Ins Heute</div>
                    <div class="dash-value">${ALL_MEMBERS.length + 12}</div>
                    <div style="color: green; font-size: 0.8rem;">↑ 12% vs. gestern</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Neue Mitglieder (Monat)</div>
                    <div class="dash-value">42</div>
                    <div style="color: green; font-size: 0.8rem;">↑ 5% vs. Vormonat</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Offene Service Anfragen</div>
                    <div class="dash-value">${ALL_SERVICE_REQUESTS.filter(r => r.status !== 'Abgeschlossen').length}</div>
                    <div style="color: red; font-size: 0.8rem;">3 Dringend</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Aktive Chats</div>
                    <div class="dash-value">${ALL_CHATS.filter(c => c.status === 'open').length}</div>
                    <div style="color: #666; font-size: 0.8rem;">Durchschn. Antwortzeit: 4 Min.</div>
                </div>
            </div>

            <div style="margin-top: 40px; text-align: left;">
                <h3 style="margin-bottom: 20px;">Letzte Aktivitäten</h3>
                <div class="table-scroll-wrapper">
                    <table class="data-table">
                        <tbody>
                            <tr><td><strong>Max Mustermann</strong> hat eingecheckt (Bergheim)</td><td style="text-align: right; color: #888;">vor 5 Min.</td></tr>
                            <tr><td><strong>Service Anfrage SR-1025</strong> wurde erstellt</td><td style="text-align: right; color: #888;">vor 25 Min.</td></tr>
                            <tr><td><strong>Erik Görsch</strong> hat eine Nachricht gesendet</td><td style="text-align: right; color: #888;">vor 1 Std.</td></tr>
                            <tr><td><strong>Anna Schmidt</strong> hat Vertrag "Platin-Abo" unterschrieben</td><td style="text-align: right; color: #888;">vor 3 Std.</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
}

function renderDataSummary() {
    const totalMembers = ALL_MEMBERS.length + 1281; // Mocking some base number
    const totalRevenue = (totalMembers * 33.15).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    placeholderText.innerHTML = `
        <div class="data-summary">
            <h2 style="color: red; margin-bottom: 30px; text-align: left;">Daten Zusammenfassung</h2>

            <div class="dashboard-grid">
                <div class="dash-card">
                    <div class="user-info-label">Gesamtmitglieder</div>
                    <div class="dash-value">${totalMembers}</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Umsatz lfd. Monat</div>
                    <div class="dash-value">${totalRevenue} €</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Offene Posten</div>
                    <div class="dash-value">850 €</div>
                </div>
                <div class="dash-card">
                    <div class="user-info-label">Kündigungsquote</div>
                    <div class="dash-value">1.2%</div>
                </div>
            </div>

            <div style="margin-top: 40px; text-align: left;">
                <h3>Studio Auslastung</h3>
                <div class="table-scroll-wrapper">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Studio</th>
                                <th>Mitglieder</th>
                                <th>Check-Ins (Monat)</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${STUDIOS.map(s => {
                                const count = ALL_MEMBERS.filter(m => m.studio === s).length + Math.floor(Math.random() * 50) + 150;
                                return `
                                <tr>
                                    <td><strong>${s}</strong></td>
                                    <td>${count}</td>
                                    <td>${count * (Math.floor(Math.random() * 10) + 5)}</td>
                                    <td><span class="status-badge status-active">Online</span></td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
}

function initStudios() {
    const container = document.getElementById('studioList');
    if (!container) return;
    container.innerHTML = "";
    STUDIOS.forEach(name => {
        const div = document.createElement('div');
        div.className = "studio-item";
        div.textContent = name;
        div.onclick = () => toggleStudioSelection(name, div);
        container.appendChild(div);
    });
}

function toggleStudioSelection(name, element) {
    if (selectedStudios.includes(name)) {
        selectedStudios = selectedStudios.filter(s => s !== name);
        element.classList.remove('selected');
    } else {
        selectedStudios.push(name);
        element.classList.add('selected');
    }
    updateStudioView();
}

function updateStudioView() {
    const activeSubTab = document.querySelector('.sub-tab.active')?.getAttribute('data-sub') || 'checkins';

    if (activeSubTab === 'checkins') renderCheckIns(selectedStudios);
    else if (activeSubTab === 'kurse') renderKurse(selectedStudios);
    else if (activeSubTab === 'mitarbeiter') renderEmployees(selectedStudios);
    else if (activeSubTab === 'mitglieder') renderMembers(selectedStudios);
    else if (activeSubTab === 'service') renderServiceRequests(selectedStudios);
    else if (activeSubTab === 'chats') renderServiceChats(selectedStudios);
}

function renderCheckIns(studios) {
    if (checkInMode === 'aktuell') {
        const filtered = ALL_MEMBERS.filter(m => studios.length === 0 || studios.includes(m.studio));
        placeholderText.innerHTML = `
            <div class="checkins-view">
                <div class="view-toggle-buttons">
                    <button class="toggle-btn active" onclick="setCheckInMode('aktuell')">Aktuell im Studio</button>
                    <button class="toggle-btn" onclick="setCheckInMode('historie')">Historie</button>
                </div>
                <div class="user-grid">
                    ${filtered.map(m => `
                        <div class="user-card" onclick="showUserDetails('${m.username}')">
                            <img src="${m.img}" alt="${m.username}">
                            <div class="user-name">${m.username}</div>
                            <div class="user-time">${m.lastCheckIn.split(' ')[1]}</div>
                        </div>
                    `).join('')}
                    ${filtered.length === 0 ? '<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: #888;">Keine Mitglieder aktuell im Studio.</div>' : ''}
                </div>
            </div>
        `;
    } else {
        const filtered = CHECKIN_HISTORY.filter(h => studios.length === 0 || studios.includes(h.studio));
        placeholderText.innerHTML = `
            <div class="checkins-view">
                <div class="view-toggle-buttons">
                    <button class="toggle-btn" onclick="setCheckInMode('aktuell')">Aktuell im Studio</button>
                    <button class="toggle-btn active" onclick="setCheckInMode('historie')">Historie</button>
                </div>
                <div class="table-scroll-wrapper">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Studio</th>
                                <th>Mitglied</th>
                                <th>Datum</th>
                                <th>Check-In</th>
                                <th>Check-Out</th>
                                <th>Gesamt</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map(h => `
                                <tr>
                                    <td>${h.studio}</td>
                                    <td onclick="showUserDetails('${h.username}')" style="cursor:pointer; font-weight:bold;">${h.username}</td>
                                    <td>${h.date}</td>
                                    <td>${h.checkin}</td>
                                    <td>${h.checkout}</td>
                                    <td>${h.total}</td>
                                </tr>
                            `).join('')}
                            ${filtered.length === 0 ? '<tr><td colspan="6" style="text-align:center; padding: 20px;">Keine Historie vorhanden.</td></tr>' : ''}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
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
                            <tr onclick="showUserDetails('${m.username}')" style="cursor:pointer;">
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

window.showAddMemberForm = function() {
    placeholderText.innerHTML = `
        <div class="add-member-view" style="width:100%; text-align:left; max-width: 600px; margin: 0 auto;">
            <button class="back-btn" onclick="updateStudioView()">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                Zurück
            </button>
            <h2 style="color:red; margin-bottom:20px;">Neues Mitglied anlegen</h2>

            <table class="member-data-table" style="width:100%; margin-bottom:30px;">
                <tr><td><strong>Vorname</strong></td><td><input type="text" id="addMemberFirst" placeholder="Max"></td></tr>
                <tr><td><strong>Nachname</strong></td><td><input type="text" id="addMemberLast" placeholder="Mustermann"></td></tr>
                <tr><td><strong>Studio</strong></td><td>
                    <select id="addMemberStudio">
                        ${STUDIOS.map(s => `<option value="${s}">${s}</option>`).join('')}
                    </select>
                </td></tr>
                <tr><td><strong>Vertrag</strong></td><td>
                    <select id="addMemberContract">
                        ${ALL_CONTRACTS.map(c => `<option value="${c.name}">${c.name}</option>`).join('')}
                    </select>
                </td></tr>
            </table>

            <button class="login-btn" style="width:100%;" onclick="saveNewMember()">Mitglied speichern</button>
        </div>
    `;
};

window.saveNewMember = function() {
    const first = document.getElementById('addMemberFirst').value.trim();
    const last = document.getElementById('addMemberLast').value.trim();
    const studio = document.getElementById('addMemberStudio').value;
    const contract = document.getElementById('addMemberContract').value;

    if (!first || !last) {
        alert("Vor- und Nachname sind erforderlich.");
        return;
    }

    const newMember = {
        added: new Date().toLocaleDateString('de-DE'),
        contract: contract,
        username: `${first} ${last}`,
        openPayments: "0,00 €",
        studio: studio,
        favStudio: studio,
        lastCheckIn: "-",
        img: `https://i.pravatar.cc/150?u=${first.toLowerCase()}${Date.now()}`,
        startDate: new Date().toLocaleDateString('de-DE'),
        earliestTermination: "-",
        termStatus: "Aktiv",
        termReason: ""
    };

    ALL_MEMBERS.push(newMember);
    saveData();
    alert(`Mitglied ${newMember.username} wurde angelegt.`);
    updateStudioView();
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
                                    <div style="width: 100px; height: 10px; background: #eee; border-radius: 5px; overflow: hidden; display: inline-block; vertical-align: middle; margin-right: 5px;">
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

window.saveContractAction = function(oldName) {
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

    alert("Die Aktion '" + actionName + "' wurde erfolgreich erstellt!");
    renderContractManagement();
};

window.deactivateContract = function(name) {
    const contractIndex = ALL_CONTRACTS.findIndex(c => c.name === name);
    if (contractIndex === -1) return;

    if (confirm(`Möchten Sie den Vertrag '${name}' wirklich deaktivieren?`)) {
        ALL_CONTRACTS[contractIndex].status = "Inaktiv";
        saveData();
        showContractDetails(name); // Live Update: Bleibe in der Ansicht, aktualisiere Buttons
    }
};

window.activateContract = function(name) {
    const contractIndex = ALL_CONTRACTS.findIndex(c => c.name === name);
    if (contractIndex === -1) return;

    ALL_CONTRACTS[contractIndex].status = "Aktiv";
    saveData();
    alert("Vertrag wurde reaktiviert.");
    showContractDetails(name); // Live Update
};

window.saveContractChanges = function(oldName) {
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

    // Update existing contract while keeping its status and category
    const updatedContract = {
        ...ALL_CONTRACTS[contractIndex],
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
    alert("Änderungen gespeichert.");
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

window.saveNewContract = function() {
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

    alert("Vertrag '" + name + "' wurde erfolgreich gespeichert!");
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
                        📄 Rechnung_Nov_2023.pdf <button class="mini-btn" style="float: right;">Download</button>
                    </li>
                    <li style="margin-bottom: 10px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                        📄 Rechnung_Okt_2023.pdf <button class="mini-btn" style="float: right;">Download</button>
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

window.showUserDetails = function(username, tab = 'Daten', subTab = null) {
    const user = ALL_MEMBERS.find(m => m.username === username);
    if (!user) return;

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
                inputHtml = `<select onchange="updateMemberField('${user.username}', '${field}', this.value)">
                    ${options.map(opt => `<option value="${opt}" ${val === opt ? 'selected' : ''}>${opt}</option>`).join('')}
                </select>`;
            } else {
                const onInput = field === 'mobile' || field === 'phone' ? 'oninput="this.value = this.value.replace(/[^0-9]/g, \'\')"' :
                               field === 'email' ? 'oninput="validateEmailInput(this)"' : '';
                const maxLen = field === 'zip' ? 'maxlength="5"' : '';

                inputHtml = `<input type="text" value="${val}" ${maxLen} ${onInput} onkeydown="handleMemberInputKey(event, '${user.username}', '${field}', this)">`;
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
                    <td><strong>Telefon (Festnetz)</strong></td>
                    <td>${createEditBox(phone, 'phone')}</td>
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
                    <select onchange="updateMemberField('${username}', 'termStatus', this.value)">
                        ${STATUS_TYPES.map(st => `<option value="${st}" ${termStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                </td></tr>
                <tr><td><strong>Frühestmögliche Kündigung</strong></td><td>
                    <div style="display:flex; gap:5px;">
                        <input type="text" id="editTermDate" value="${earliestTermination}" style="width:100px;">
                        <button class="mini-btn" onclick="saveMemberDate('${username}', 'earliestTermination', 'editTermDate')">OK</button>
                    </div>
                </td></tr>
                <tr><td><strong>Kündigungsgrund</strong></td><td>
                    <div style="display:flex; gap:5px;">
                        <input type="text" id="editTermReason" value="${termReason}" placeholder="Grund eingeben">
                        <button class="mini-btn" onclick="saveMemberDate('${username}', 'termReason', 'editTermReason')">OK</button>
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
                <img src="${user.img}" alt="Profilbild" onclick="openCameraModal('${username}')">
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

window.cancelBooking = function(username, index) {
    if (confirm("Möchten Sie diese Buchung wirklich stornieren?")) {
        MOCK_BOOKINGS[username][index].status = 'Storniert';
        saveData();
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

window.saveMemberDate = function(username, field, inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const user = ALL_MEMBERS.find(m => m.username === username);
    if (user) {
        user[field] = input.value.trim();
        saveData();
        // Falls wir in der Vertragdetails-Ansicht sind, laden wir diese neu
        showUserDetails(username, 'Vertragdetails');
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

window.changeRequestStatus = function(requestId) {
    const request = ALL_SERVICE_REQUESTS.find(r => r.id === requestId);
    if (!request) return;

    const statuses = ["Offen", "In Bearbeitung", "Abgeschlossen"];
    let nextStatus = statuses[(statuses.indexOf(request.status) + 1) % statuses.length];

    if (confirm(`Status von "${request.status}" auf "${nextStatus}" ändern?`)) {
        request.status = nextStatus;
        saveData();
        showRequestDetails(requestId);
    }
};

window.addRequestComment = function(requestId) {
    const comment = prompt("Bitte Kommentar eingeben:");
    if (comment && comment.trim()) {
        const request = ALL_SERVICE_REQUESTS.find(r => r.id === requestId);
        if (request) {
            request.description += `\n\n--- Kommentar am ${new Date().toLocaleDateString()} ---\n${comment.trim()}`;
            saveData();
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

window.showChatHistory = function(chatId) {
    const chat = ALL_CHATS.find(c => c.id === chatId);
    const messages = CHAT_MESSAGES[chatId] || [];
    if (!chat) return;

    // Gruppierung nach Datum (optional, hier einfach nur visuelle Trennung)
    let lastDate = "";

    placeholderText.innerHTML = `
        <div class="chat-history-view">
            <div class="chat-toolbar">
                <button class="icon-btn back-btn" onclick="updateStudioView()">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" fill="currentColor"/></svg>
                </button>
                <div class="user-header-info">
                    <img src="https://i.pravatar.cc/150?u=${chat.username}" class="chat-avatar" alt="Avatar">
                    <div class="user-text">
                        <div class="chat-title" onclick="showUserDetails('${chat.username}')" style="cursor:pointer;">${chat.username}</div>
                        <div class="user-status ${chat.status === 'open' ? 'online' : 'offline'}">${chat.status === 'open' ? 'Online' : 'Geschlossen'}</div>
                    </div>
                </div>
                <button class="icon-btn options-btn" onclick="toggleChatStatus('${chatId}')" title="Status ändern (Offen/Geschlossen)">
                    <svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" fill="currentColor"/></svg>
                </button>
            </div>
            <div class="chat-divider"></div>
            <div class="chat-messages" id="chatMessageContainer">
                ${messages.map(m => {
                    const dateStr = m.date || "Heute"; // Falls kein Datum da ist
                    let dateHeader = "";
                    if (dateStr !== lastDate) {
                        dateHeader = `<div class="chat-date-separator"><span>${dateStr}</span></div>`;
                        lastDate = dateStr;
                    }
                    return `
                        ${dateHeader}
                        <div class="message ${m.sender === 'Support' ? 'support' : 'user'}">
                            ${m.isImage ? `<img src="${m.imageUrl}" style="width:100%; border-radius:8px; margin-bottom:5px; border: 1px solid rgba(255,255,255,0.2);">` : ''}
                            <div class="msg-text">${m.text}</div>
                            <div class="msg-time">${m.time}</div>
                        </div>
                    `;
                }).join('')}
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
    const container = document.getElementById('chatMessageContainer');
    if (container) container.scrollTop = container.scrollHeight;
};

window.sendChatImage = function(chatId) {
    const now = new Date();
    const newMsg = {
        sender: "Support",
        text: "📸 Foto von der Reparatur gesendet.",
        time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: now.toLocaleDateString('de-DE'),
        isImage: true,
        imageUrl: "https://via.placeholder.com/300x200/gray/white?text=FitnessKind+Service+Foto"
    };

    if (!CHAT_MESSAGES[chatId]) CHAT_MESSAGES[chatId] = [];
    CHAT_MESSAGES[chatId].push(newMsg);

    const chat = ALL_CHATS.find(c => c.id === chatId);
    if (chat) {
        chat.messageCount++;
        chat.lastMessage = "📸 Foto gesendet";
    }

    saveData();
    showChatHistory(chatId);
};

window.toggleChatStatus = function(chatId) {
    const chat = ALL_CHATS.find(c => c.id === chatId);
    if (chat) {
        chat.status = chat.status === 'open' ? 'closed' : 'open';
        saveData();
        showChatHistory(chatId);
    }
};

window.sendChatReply = function(chatId) {
    const input = document.getElementById('chatReplyInput');
    if (!input || !input.value.trim()) return;

    const now = new Date();
    const newMsg = {
        sender: "Support",
        text: input.value.trim(),
        time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: now.toLocaleDateString('de-DE')
    };

    if (!CHAT_MESSAGES[chatId]) CHAT_MESSAGES[chatId] = [];
    CHAT_MESSAGES[chatId].push(newMsg);

    const chat = ALL_CHATS.find(c => c.id === chatId);
    if (chat) {
        chat.messageCount++;
        chat.lastMessage = newMsg.text;
    }

    input.value = '';
    saveData();
    showChatHistory(chatId);
};


window.handleMemberInputKey = function(event, username, field, input) {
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
        updateMemberField(username, field, value);
        saveData();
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

window.updateMemberField = function(username, field, value) {
    const user = ALL_MEMBERS.find(m => m.username === username);
    if (!user) return;

    if (field === 'firstName' || field === 'lastName') {
        const parts = user.username.split(' ');
        if (field === 'firstName') parts[0] = value;
        else parts[1] = value;
        user.username = parts.join(' ');
    } else {
        user[field] = value;
    }

    saveData();
    console.log(`Updated ${field} for ${username} to ${value}`);
    if (field === 'firstName' || field === 'lastName') {
        showUserDetails(user.username, 'Daten');
    } else if (field === 'termStatus') {
        showUserDetails(user.username, 'Vertragdetails');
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

if (themeSelect) {
    themeSelect.addEventListener('change', (e) => {
        if (e.target.value === 'dark') document.body.classList.add('dark-mode');
        else document.body.classList.remove('dark-mode');
    });
}

// Auto-Login Check
window.addEventListener('DOMContentLoaded', () => {
    const savedUser = localStorage.getItem('stayLoggedInUser');
    if (savedUser && AUTHORIZED_USERS.includes(savedUser)) {
        usernameInput.value = savedUser;
        if (stayLoggedInToggle) stayLoggedInToggle.checked = true;
        performLogin();
    }
});

// Kamera & Foto Logik
let currentStream = null;
let currentPhotoUser = null;

window.openCameraModal = function(username) {
    const user = ALL_MEMBERS.find(m => m.username === username);
    if (!user) return;

    currentPhotoUser = username;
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

    const dataUrl = canvas.toDataURL('image/png');

    const user = ALL_MEMBERS.find(m => m.username === currentPhotoUser);
    if (user) {
        user.img = dataUrl;
        saveData();
        console.log("Neues Profilbild für " + currentPhotoUser + " gespeichert.");
    }

    stopCamera();
    closeCameraModalFunc();
    showUserDetails(currentPhotoUser);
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
