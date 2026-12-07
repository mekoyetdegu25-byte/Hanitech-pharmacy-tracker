import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, updatePassword, EmailAuthProvider, reauthenticateWithCredential, createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, query, serverTimestamp, doc, updateDoc, increment, where, getDoc, setDoc, deleteDoc, onSnapshot, writeBatch, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyB3bQkI8scEHg36kkxlAalbbCtE4R0Vv8U",
    authDomain: "hanitech-pharmacy-tracker.firebaseapp.com",
    projectId: "hanitech-pharmacy-tracker",
    storageBucket: "hanitech-pharmacy-tracker.firebasestorage.app",
    messagingSenderId: "692991067588",
    appId: "1:692991067588:web:5f0cab885c4aaa64785091"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let allMedicines = [], allCategories = [], allSubcategories = {}, allExpCategories = [], allBranches = [], allCustomers = [], allSales = [], allQuickSales = [], allExpenses = [], allFixed = [], allCreditPayments = [], cart = [];
let currentUserPharmacyId = null, currentUserRole = 'employee', currentUserBranch = 'all', currentBizType = 'retail', allowedBizType = 'retail', lowStockThreshold = 10;
let dailyChartInstance = null, expensePieChartInstance = null;
let currentCategoryFilter = 'all';

let medPage = 1, catPage = 1, expPage = 1, lowPage = 1, invPage = 1, salesHistPage = 1, dailyPage = 1, monthlyPage = 1;
let purchaseHistPage = 1, reorderPage = 1;

let unsubMedicines = null, unsubSales = null, unsubExpenses = null, unsubFixed = null, unsubCredit = null, unsubQuickSales = null;

let codeReader = null;

const normStr = (v) => (v === null || v === undefined ? '' : String(v).trim().toLowerCase());

window.toggleLoginPassword = function() {
    const passInput = document.getElementById('password');
    if (passInput) {
        passInput.type = passInput.type === 'password' ? 'text' : 'password';
    }
};

window.handleNotificationBellClick = function(event) {
    if (event) event.stopPropagation();
    checkSystemAlerts(true);
};

function updateHeaderAlertBadge() {
    const badge = document.getElementById('hdrAlertBadge');
    if (!badge) return;
    const now = new Date();
    const in30Days = new Date();
    in30Days.setDate(now.getDate() + 30);
    let count = 0;
    allMedicines.forEach(m => {
        const isLow = (m.quantity || 0) <= lowStockThreshold;
        let isExpiring = false;
        if (m.expiry && m.expiry !== '-') {
            const expDate = new Date(m.expiry);
            if (!isNaN(expDate) && expDate <= in30Days) isExpiring = true;
        }
        if (isLow || isExpiring) count++;
    });
    badge.innerText = count;
    badge.style.display = count > 0 ? 'inline-flex' : 'none';
}

function updateGreetingByTime() {
    const greetEl = document.getElementById('dashGreetingText');
    if (!greetEl) return;
    const lang = window.currentLang || 'am';
    const hour = new Date().getHours();
    if (lang === 'am') {
        if (hour < 12) greetEl.innerText = 'እንደምን አደሩ!';
        else if (hour < 17) greetEl.innerText = 'እንደምን ዋሉ!';
        else greetEl.innerText = 'እንደምን አመሹ!';
    } else {
        if (hour < 12) greetEl.innerText = 'Good Morning!';
        else if (hour < 17) greetEl.innerText = 'Good Afternoon!';
        else greetEl.innerText = 'Good Evening!';
    }
}

const originalToFixed = Number.prototype.toFixed;
Number.prototype.toFixed = function(digits) {
    let num = Number(this);
    if (isNaN(num)) return originalToFixed.call(this, digits);
    return num.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

setTimeout(() => {
    const splash = document.getElementById('splashScreen');
    if(splash) {
        splash.classList.add('fade-out');
        setTimeout(() => { splash.style.display = 'none'; }, 500);
    }
}, 1500);

window.openMobileSidebar = function() {
    const drawer = document.getElementById('mobileSideDrawer');
    const backdrop = document.getElementById('mobileSidebarBackdrop');
    const titleBtn = document.getElementById('mobileHeaderTitle');
    if (drawer) drawer.classList.add('open');
    if (backdrop) backdrop.classList.add('open');
    if (titleBtn) titleBtn.classList.add('open');
    buildModernMenu();
};

window.closeMobileSidebar = function() {
    const drawer = document.getElementById('mobileSideDrawer');
    const backdrop = document.getElementById('mobileSidebarBackdrop');
    const titleBtn = document.getElementById('mobileHeaderTitle');
    const menu = document.getElementById('mobileSideDrawerBody') || document.getElementById('modernMobileMenu');
    if (drawer) drawer.classList.remove('open');
    if (backdrop) backdrop.classList.remove('open');
    if (titleBtn) titleBtn.classList.remove('open');
    if (menu) menu.classList.remove('open');
};

window.toggleModernMenu = function() {
    const drawer = document.getElementById('mobileSideDrawer');
    if (drawer && drawer.classList.contains('open')) {
        closeMobileSidebar();
    } else {
        openMobileSidebar();
    }
};

function buildModernMenu() {
    const menu = document.getElementById('mobileSideDrawerBody') || document.getElementById('modernMobileMenu');
    if (!menu) return;
    const currentLang = window.currentLang || 'am';

    const menuTranslations = {
        am: { med: "መድኃኒት", sell: "ሽያጭ", exp: "ወጪዎች", inv: "ክምችት", dash: "ዳሽቦርድ", rep: "ሪፖርቶች", settings: "ሴቲንግ", credit: "ክሬዲት", sys: "ሲስተም" },
        en: { med: "Medicine", sell: "Sales", exp: "Expenses", inv: "Inventory", dash: "Dashboard", rep: "Reports", settings: "Settings", credit: "Credit", sys: "System" }
    };
    const t = menuTranslations[currentLang] || menuTranslations['en'];

    const isBasic = window.currentUserPlan === 'basic';
    const creditMenuTitle = isBasic ? `${t.credit} <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span>` : t.credit;

    const trItem = (enTitle) => {
        if (currentLang === 'am' && autoTranslations[enTitle]) return autoTranslations[enTitle];
        return enTitle;
    };

    const menuData = [
        { section: '📊 ' + t.dash + ' & ' + t.rep, items: [
            { id: null, panel: 'panel7', title: trItem('Dashboard'), icon: '📊' },
            { id: 'sub8_1', panel: 'panel8', title: trItem('General Report'), icon: '📄' },
            { id: 'sub8_2', panel: 'panel8', title: trItem('Daily Report'), icon: '📅' },
            { id: 'sub8_3', panel: 'panel8', title: trItem('Monthly Report'), icon: '📆' }
        ]},
        { section: '💊 ' + t.med, items: [
            { id: 'sub1_1', panel: 'panel1', title: trItem('Medicine List'), icon: '📋' },
            { id: 'sub1_2', panel: 'panel1', title: trItem('Add Medicine'), icon: '➕' },
            { id: 'sub1_3', panel: 'panel1', title: trItem('Categories'), icon: '🗂️' }
        ]},
        { section: '🛒 ' + t.sell, items: [
            { id: 'sub2_1', panel: 'panel2', title: trItem('New Sale'), icon: '🛒' },
            { id: 'sub2_2', panel: 'panel2', title: trItem('Quick Sale'), icon: '⚡' },
            { id: 'sub2_3', panel: 'panel2', title: trItem('Sales History'), icon: '📜' }
        ]},
        { section: '💸 ' + t.exp, items: [
            { id: 'sub3_1', panel: 'panel3', title: trItem('Daily Expense'), icon: '💸' },
            { id: 'sub3_2', panel: 'panel3', title: trItem('Fixed Expense'), icon: '🏢' },
            { id: 'sub3_list', panel: 'panel3', title: trItem('Expense List'), icon: '📋' },
            { id: 'sub3_3', panel: 'panel3', title: trItem('Categories'), icon: '🗂️' }
        ]},
        { section: '📦 ' + t.inv, items: [
            { id: 'sub4_1', panel: 'panel4', title: trItem('Inventory List'), icon: '📦' },
            { id: 'sub4_2', panel: 'panel4', title: trItem('Expiry & Low Stock'), icon: '⚠️' },
            { id: 'sub4_3', panel: 'panel4', title: trItem('Stock Adjust'), icon: '🔧' },
            { id: 'sub4_4', panel: 'panel4', title: trItem('Purchase History'), icon: '📥' },
            { id: 'sub4_5', panel: 'panel4', title: trItem('Auto Re-order'), icon: '🛒' }
        ]},
        { section: '⚙️ ' + t.sys, items: [
            { id: null, panel: 'panel10', title: isBasic ? `${trItem('Credit')} <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span>` : creditMenuTitle, icon: '💳' },
            { id: null, panel: 'panel9', title: t.settings, icon: '⚙️' }
        ]}
    ];

    let html = '';
    menuData.forEach(group => {
        html += `<div class="modern-menu-section"><div class="modern-menu-label">${group.section}</div>`;
        group.items.forEach(item => {
            const activePanel = document.querySelector('.panel.active');
            const activeSub = document.querySelector('.panel.active .sub-panel.active');
            let isActive = false;
            if (activePanel && activePanel.id === item.panel) {
                if (item.id === null && !activeSub) isActive = true;
                else if (activeSub && activeSub.id === item.id) isActive = true;
            }

            const cleanTitle = item.title.replace(/<[^>]*>?/gm, '').trim();
            let clickAction = '';
            if (item.panel === 'panel10' && window.currentUserPlan === 'basic') {
                clickAction = `showProPlanModal(event)`;
            } else {
                clickAction = `modernNavClick('${item.panel}', ${item.id ? `'${item.id}'` : 'null'}, '${cleanTitle.replace(/'/g, "\\'")}')`;
            }

            html += `<div class="modern-menu-item ${isActive ? 'active' : ''}" onclick="${clickAction}">
                <div class="icon">${item.icon}</div>
                <div>${item.title}</div>
            </div>`;
        });
        html += `</div>`;
    });
    menu.innerHTML = html;
    const legacyMenu = document.getElementById('modernMobileMenu');
    if (legacyMenu) legacyMenu.classList.remove('open');
}

window.modernNavClick = function(panelId, subPanelId, title) {
    closeMobileSidebar();
    const titleBtn = document.getElementById('mobileHeaderTitle');
    if (titleBtn) titleBtn.classList.remove('open');
    const curTitleEl = document.getElementById('currentMobileTabTitle');
    if (curTitleEl) curTitleEl.innerText = title;
    switchPage(panelId, subPanelId, null);
    document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
    const navItem = document.querySelector(`.mobile-nav-item[data-tab="${panelId}"]`);
    if (navItem) navItem.classList.add('active');
};

window.mobileNavClick = function(panelId, subPanelId, element) {
    const lang = window.currentLang || 'am';
    let title = lang === 'am' ? "ዳሽቦርድ" : "Dashboard";
    if(panelId === 'panel1') title = lang === 'am' ? "መድኃኒት" : "Medicine";
    if(panelId === 'panel2') title = lang === 'am' ? "ሽያጭ" : "Sales";
    if(panelId === 'panel9') title = lang === 'am' ? "ሴቲንግ" : "Settings";
    const curTitleEl = document.getElementById('currentMobileTabTitle');
    if (curTitleEl) curTitleEl.innerText = title;
    switchPage(panelId, subPanelId, null);
    document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
    const navItem = document.querySelector(`.mobile-nav-item[data-tab="${panelId}"]`);
    if (navItem) navItem.classList.add('active');
};

document.addEventListener('click', function(event) {
    const menu = document.getElementById('mobileSideDrawerBody') || document.getElementById('modernMobileMenu');
    const title = document.getElementById('mobileHeaderTitle');
    const menuBtn = document.querySelector('.hdr-menu-btn');
    if (menu && menu.classList.contains('open')) {
        if (!menu.contains(event.target) && (!title || !title.contains(event.target)) && (!menuBtn || !menuBtn.contains(event.target))) {
            menu.classList.remove('open');
            if(title) title.classList.remove('open');
        }
    }
});

window.switchPage = function(panelId, subPanelId, element) {
    if (panelId === 'panel10' && window.currentUserPlan === 'basic') {
        showProPlanModal();
        return;
    }

    document.querySelectorAll('.panel').forEach(p => {
        p.classList.remove('active');
        p.style.display = 'none';
    });
    document.querySelectorAll('.sub-panel').forEach(sp => {
        sp.classList.remove('active');
        sp.style.display = 'none';
    });

    const targetPanel = document.getElementById(panelId);
    if(targetPanel) {
        targetPanel.classList.add('active');
        targetPanel.style.display = 'block';
    }

    if(subPanelId) {
        const targetSubPanel = document.getElementById(subPanelId);
        if(targetSubPanel) {
            targetSubPanel.classList.add('active');
            targetSubPanel.style.display = 'block';
        }
    }

    document.querySelectorAll('.sub-menu label, .menu-header').forEach(el => el.classList.remove('active'));
    if(element) {
        element.classList.add('active');
        const parentMenu = element.closest('.menu-group');
        if(parentMenu) {
            const header = parentMenu.querySelector('.menu-header');
            if(header) header.classList.add('active');
        }
    }

    document.querySelectorAll('.mobile-nav-item').forEach(item => {
        item.classList.toggle('active', item.getAttribute('data-tab') === panelId);
    });

    if (window.innerWidth <= 768) {
        const lang = window.currentLang || 'am';
        let title = lang === 'am' ? "ዳሽቦርድ" : "Dashboard";
        if(panelId === 'panel1') title = lang === 'am' ? "መድኃኒት" : "Medicine";
        if(panelId === 'panel2') title = lang === 'am' ? "ሽያጭ" : "Sales";
        if(panelId === 'panel3') title = lang === 'am' ? "ወጪዎች" : "Expenses";
        if(panelId === 'panel4') title = lang === 'am' ? "ክምችት" : "Inventory";
        if(panelId === 'panel8') title = lang === 'am' ? "ሪፖርቶች" : "Reports";
        if(panelId === 'panel9') title = lang === 'am' ? "ሴቲንግ" : "Settings";
        if(panelId === 'panel10') title = lang === 'am' ? "ክሬዲት" : "Credit";

        if (subPanelId === 'sub1_1') title = lang === 'am' ? "የመድኃኒት ዝርዝር" : "Medicine List";
        if (subPanelId === 'sub1_2') title = lang === 'am' ? "መድኃኒት ጨምር" : "Add Medicine";
        if (subPanelId === 'sub1_3') title = lang === 'am' ? "ምድቦች" : "Categories";
        if (subPanelId === 'sub2_1') title = lang === 'am' ? "አዲስ ሽያጭ" : "New Sale";
        if (subPanelId === 'sub2_2') title = lang === 'am' ? "ፈጣን ሽያጭ" : "Quick Sale";
        if (subPanelId === 'sub2_3') title = lang === 'am' ? "የሽያጭ ታሪክ" : "Sales History";
        if (subPanelId === 'sub3_1') title = lang === 'am' ? "ዕለታዊ ወጪ" : "Daily Expense";
        if (subPanelId === 'sub3_2') title = lang === 'am' ? "ቋሚ ወጪ" : "Fixed Expense";
        if (subPanelId === 'sub3_list') title = lang === 'am' ? "የወጪ ዝርዝር" : "Expense List";
        if (subPanelId === 'sub3_3') title = lang === 'am' ? "የወጪ ምድቦች" : "Expense Categories";
        if (subPanelId === 'sub4_1') title = lang === 'am' ? "የክምችት ዝርዝር" : "Inventory List";
        if (subPanelId === 'sub4_2') title = lang === 'am' ? "ጊዜ ማለፍ እና ክምችት" : "Expiry & Stock";
        if (subPanelId === 'sub4_3') title = lang === 'am' ? "ክምችት አስተካክል" : "Stock Adjust";
        if (subPanelId === 'sub8_1') title = lang === 'am' ? "አጠቃላይ ሪፖርት" : "General Report";
        if (subPanelId === 'sub8_2') title = lang === 'am' ? "ዕለታዊ ሪፖርት" : "Daily Report";
        if (subPanelId === 'sub8_3') title = lang === 'am' ? "ወርሃዊ ሪፖርት" : "Monthly Report";

        const curTitleEl = document.getElementById('currentMobileTabTitle');
        if (curTitleEl) curTitleEl.innerText = title;
    }

    if(panelId === 'panel7') { loadDashboard(); }
    if(panelId === 'panel9') {
        const settingsBody = document.getElementById('bodySettings');
        if(settingsBody) settingsBody.classList.add('open');
        loadSettingsData();
    }
    if(subPanelId === 'sub3_list') { renderAllExpensesList(); }
    if(subPanelId === 'sub2_3') { renderSalesHistory(); }
    if(subPanelId === 'sub4_3') { populateTransferMedSelect(); }
    if(subPanelId === 'sub4_4') { renderPurchaseHistory(); }
    if(subPanelId === 'sub4_5') { renderAutoReorder(); }

    setTimeout(applyUniversalMobileCollapse, 100);
};

window.toggleSection = function(h, b) {
    const header = document.getElementById(h);
    const body = document.getElementById(b);
    if (!header || !body) return;
    if (header.classList.contains('open')) {
        header.classList.remove('open');
        body.classList.remove('open');
    } else {
        header.classList.add('open');
        body.classList.add('open');
    }
};

window.toggleMenu = function(element) {
    const allHeaders = document.querySelectorAll('.menu-header');
    const allSubMenus = document.querySelectorAll('.sub-menu');
    const isCurrentlyOpen = element.classList.contains('open');
    allHeaders.forEach(h => h.classList.remove('open'));
    allSubMenus.forEach(sm => sm.classList.remove('open'));
    if (!isCurrentlyOpen) {
        element.classList.add('open');
        const subMenu = element.nextElementSibling;
        if (subMenu && subMenu.classList.contains('sub-menu')) {
            subMenu.classList.add('open');
        }
    }
};

window.onMedTypeChange = function() {
    const type = document.getElementById('medType').value;
    document.getElementById('medicineOnlyFields').style.display = 'block';
    const optText = type === 'medicine' ? '' : (window.currentLang === 'am' ? '(አማራጭ)' : '(Optional)');
    const lblBatch = document.getElementById('lblBatchOpt');
    const lblExpiry = document.getElementById('lblExpiryOpt');
    const lblSupplier = document.getElementById('lblSupplierOpt');
    if (lblBatch) lblBatch.innerText = optText;
    if (lblExpiry) lblExpiry.innerText = optText;
    if (lblSupplier) lblSupplier.innerText = optText;
};

async function loadUserHeader(user) {
    try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (!userDoc.exists()) {
            alert("⚠️ ይህ አካውንት ከሲስተሙ ተሰርዟል ወይም አልተፈቀደም።");
            signOut(auth);
            return;
        }
        const userData = userDoc.data();
        currentUserPharmacyId = userData.pharmacyId;
        currentUserRole = (userData.role || 'employee').toString().toLowerCase().trim();

        const userViewAll = userData.viewAllBranches === true;
        currentUserBranch = userViewAll ? 'all' : (userData.branch || 'all');

        const userEmail = userData.email || user.email || '';
        document.getElementById('hdrUserEmail').innerText = userEmail || 'Pharmacy Tracker';
        const roleElement = document.getElementById('hdrUserRole');
        if (currentUserRole === 'owner') { roleElement.innerText = '👑 Owner'; roleElement.style.background = 'rgba(255, 209, 0, 0.2)'; roleElement.style.color = '#FFD100'; }
        else if (currentUserRole === 'manager') { roleElement.innerText = '🎯 Manager'; roleElement.style.background = 'rgba(59, 130, 246, 0.15)'; roleElement.style.color = '#93c5fd'; }
        else if (currentUserRole === 'accountant') { roleElement.innerText = '📊 Accountant'; roleElement.style.background = 'rgba(139, 92, 246, 0.15)'; roleElement.style.color = '#c4b5fd'; }
        else { roleElement.innerText = '👤 Employee'; roleElement.style.background = 'rgba(255,255,255,0.12)'; roleElement.style.color = '#ffffff'; }

        if (currentUserPharmacyId) {
            const phDoc = await getDoc(doc(db, 'pharmacies', currentUserPharmacyId));
            if (phDoc.exists()) {
                const phData = phDoc.data();
                const phName = phData.name || 'HaniTech';
                document.getElementById('hdrPharmacyName').innerText = phName;
                const welcomeSub = document.getElementById('dashWelcomeSub');
                if (welcomeSub) welcomeSub.innerText = `Welcome to ${phName} Pharmacy`;
                allowedBizType = phData.bizType || 'retail';
                currentBizType = phData.userBizType || allowedBizType;
                lowStockThreshold = phData.lowStockThreshold || 10;

                if (phData.isSuspended) {
                    document.getElementById('mainApp').classList.remove('show');
                    document.getElementById('loginScreen').classList.remove('hidden');
                    await signOut(auth);
                    return;
                }

                window.currentUserPlan = phData.plan || 'basic';
                const currentPlan = window.currentUserPlan;

                const creditMenu = document.getElementById('menu_credit');
                const creditPanel = document.getElementById('panel10');

                if (creditMenu && creditPanel) {
                    creditMenu.style.setProperty('display', 'block', 'important');
                    creditPanel.style.setProperty('display', 'block', 'important');

                    const creditLabel = creditMenu.querySelector('.menu-header');

                    if (currentPlan === 'basic') {
                        creditPanel.style.setProperty('display', 'none', 'important');
                        creditPanel.classList.remove('active');

                        if(creditLabel) {
                            creditLabel.innerHTML = `<div class="m-left"><i>💳</i> <span data-lang="credit">Credit</span> <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span></div>`;
                            creditLabel.onclick = function(e) {
                                e.preventDefault();
                                e.stopPropagation();
                                showProPlanModal(e);
                            };
                        }
                    } else {
                        if (creditLabel) {
                            creditLabel.innerHTML = `<div class="m-left"><i>💳</i> <span data-lang="credit">Credit</span></div>`;
                            creditLabel.onclick = function(e) { switchPage('panel10', null, creditLabel); };
                        }
                    }
                }

                const stockTransferSection = document.getElementById('stockTransferSection');
                if (stockTransferSection) {
                    if (currentPlan === 'basic') {
                        stockTransferSection.style.display = 'block';
                        stockTransferSection.style.opacity = '0.5';
                        stockTransferSection.style.cursor = 'pointer';
                        stockTransferSection.onclick = function(e) { e.preventDefault(); showProPlanModal(e); };
                        stockTransferSection.querySelectorAll('input, select, button').forEach(el => { el.style.pointerEvents = 'none'; });
                        const titleEl = stockTransferSection.querySelector('h4');
                        if(titleEl && !titleEl.innerHTML.includes('Pro')) { titleEl.innerHTML += ' <span style="font-size:12px; background:#fef3c7; color:#d97706; padding:2px 8px; border-radius:4px;">👑 Pro</span>'; }
                    } else {
                        stockTransferSection.style.display = 'block';
                        stockTransferSection.style.opacity = '1';
                        stockTransferSection.style.cursor = 'default';
                        stockTransferSection.onclick = null;
                        stockTransferSection.querySelectorAll('input, select, button').forEach(el => { el.style.pointerEvents = 'auto'; });
                    }
                }

                const branchInput = document.getElementById('newBranch');
                if (branchInput) {
                    const branchContainer = branchInput.closest('.input-group')?.parentElement;
                    if (branchContainer) {
                        if (currentPlan === 'basic') {
                            branchContainer.style.opacity = '0.5';
                            branchContainer.style.cursor = 'pointer';
                            branchContainer.onclick = function(e) { e.preventDefault(); e.stopPropagation(); showProPlanModal(e); };
                            branchInput.style.pointerEvents = 'none';
                            const addBtn = branchContainer.querySelector('button');
                            if (addBtn) addBtn.style.pointerEvents = 'none';
                            const branchTitle = document.querySelector('#bodyBranchMgr .sec-title');
                            if (branchTitle && !branchTitle.innerHTML.includes('Pro')) { branchTitle.innerHTML += ' <span style="font-size:12px; background:#fef3c7; color:#d97706; padding:2px 8px; border-radius:4px;">👑 Pro</span>'; }
                        } else {
                            branchContainer.style.opacity = '1';
                            branchContainer.style.cursor = 'default';
                            branchContainer.onclick = null;
                            branchInput.style.pointerEvents = 'auto';
                            const addBtn = branchContainer.querySelector('button');
                            if (addBtn) addBtn.style.pointerEvents = 'auto';
                        }
                    }
                }

                const isDark = phData.darkMode === true;
                toggleDarkMode(isDark);
                const darkToggle = document.getElementById('settingDarkMode');
                if (darkToggle) darkToggle.checked = isDark;

                const savedLang = phData.language || window.currentLang || 'am';
                applyLanguage(savedLang);
            }
        }

        if (currentUserBranch !== 'all') {
            const branchSelects = ['sellBranch', 'expBranch', 'quickBranch', 'dailyReportBranch', 'monthlyReportBranch', 'filterBranchInv', 'medBranch', 'dashBranchFilter', 'repBranchFilter', 'filterBranchSalesHistory', 'fixBranch', 'filterBranchAlert', 'adjustBranch', 'filterBranchCredit', 'creditBranchSelect', 'quickBulkBranch', 'listFilterBranch', 'transferFromBranch', 'transferToBranch', 'filterBranchMed'];
            setTimeout(() => {
                branchSelects.forEach(id => {
                    const sel = document.getElementById(id);
                    if (sel) {
                        sel.value = currentUserBranch;
                        sel.disabled = true;
                        sel.style.opacity = '0.7';
                        sel.style.cursor = 'not-allowed';
                    }
                });
            }, 1000);
        }

        await applyPermissionsToUI();
        await loadSupportInfo();
        await loadAllData();
    } catch (err) { console.error('loadUserHeader error:', err); }
}

window.login = async function() {
    const email = document.getElementById('email').value.trim(); const password = document.getElementById('password').value; const errorEl = document.getElementById('loginError'); errorEl.style.display = 'none';
    const loginBtn = document.querySelector('.btn-login');
    if(loginBtn) { loginBtn.innerText = '⏳ በመግባት ላይ...'; loginBtn.disabled = true; }
    try {
        await signInWithEmailAndPassword(auth, email, password);
        if(loginBtn) { loginBtn.innerText = 'Sign In'; loginBtn.disabled = false; }
    } catch (err) {
        errorEl.textContent = '⚠️ Invalid Email or Password'; errorEl.style.display = 'block';
        if(loginBtn) { loginBtn.innerText = 'Sign In'; loginBtn.disabled = false; }
    }
};

window.logout = function() {
    if(unsubMedicines) unsubMedicines(); if(unsubSales) unsubSales(); if(unsubExpenses) unsubExpenses(); if(unsubFixed) unsubFixed(); if(unsubCredit) unsubCredit(); if(unsubQuickSales) unsubQuickSales();
    signOut(auth);
};

window.showToast = function(message, type = 'success') {
    const existing = document.querySelector('.toast-notification');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = `toast-notification ${type === 'error' ? 'error' : ''}`;
    const icon = type === 'error' ? '❌' : '✅';
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 3000);
};

window.showProPlanModal = function(e) {
    if(e) e.preventDefault();
    document.getElementById('proPlanModal').classList.add('open');
};

window.formatMoney = function(num) {
    if (num === null || num === undefined || isNaN(num)) return '0.00';
    return parseFloat(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

window.formatNum = function(num) {
    if (num === null || num === undefined || isNaN(num)) return '0';
    return parseInt(num).toLocaleString('en-US');
};

window.softRefresh = function(event) {
    const btn = (event && event.currentTarget) || (window.event && window.event.currentTarget);
    const svg = btn ? btn.querySelector('svg') : null;
    if (svg) svg.style.animation = 'spin 1s linear infinite';
    loadAllData().then(() => {
        if (svg) svg.style.animation = 'none';
        showToast('✅ ዳታው በተሳካ ሁኔታ ታድሷል!', 'success');
    }).catch(err => {
        if (svg) svg.style.animation = 'none';
        showToast('❌ ዳታውን ማደስ አልተቻለም።', 'error');
    });
};

onAuthStateChanged(auth, async (user) => {
    try {
        const savedDark = localStorage.getItem('hanitech_dark_mode');
        if (savedDark === 'true') toggleDarkMode(true);
    } catch(e) {}
    applyLanguage(window.currentLang || 'am');
    updateGreetingByTime();
    if (user) {
        document.getElementById('loginScreen').classList.add('hidden');
        document.getElementById('mainApp').classList.add('show');
        await loadUserHeader(user);
    }
    else {
        document.getElementById('loginScreen').classList.remove('hidden');
        document.getElementById('mainApp').classList.remove('show');
        currentUserPharmacyId = null; currentUserRole = 'employee'; currentUserBranch = 'all';
        const loginBtn = document.querySelector('.btn-login');
        if (loginBtn) { loginBtn.innerText = 'Sign In'; loginBtn.disabled = false; }
        document.getElementById('email').value = '';
        document.getElementById('password').value = '';
    }
});

async function loadAllData() {
    if (!currentUserPharmacyId) return;
    updateGreetingByTime();
    await Promise.all([ loadCategories(), loadExpCategories(), loadBranches(), loadCustomers() ]);
    const today = new Date().toISOString().split('T')[0];
    const thisMonth = new Date().toISOString().slice(0, 7);

    if(document.getElementById('dashMonthPicker') && !document.getElementById('dashMonthPicker').value) document.getElementById('dashMonthPicker').value = thisMonth;
    if(document.getElementById('sellDate') && !document.getElementById('sellDate').value) document.getElementById('sellDate').value = today;
    if(document.getElementById('quickDate') && !document.getElementById('quickDate').value) document.getElementById('quickDate').value = today;
    if(document.getElementById('expDate') && !document.getElementById('expDate').value) document.getElementById('expDate').value = today;
    if(document.getElementById('creditDate') && !document.getElementById('creditDate').value) document.getElementById('creditDate').value = today;
    if(document.getElementById('fixMonth') && !document.getElementById('fixMonth').value) document.getElementById('fixMonth').value = thisMonth;
    if(document.getElementById('repDateInput') && !document.getElementById('repDateInput').value) document.getElementById('repDateInput').value = today;
    if(document.getElementById('repMonthInput') && !document.getElementById('repMonthInput').value) document.getElementById('repMonthInput').value = thisMonth;
    if(document.getElementById('dailyReportDate') && !document.getElementById('dailyReportDate').value) document.getElementById('dailyReportDate').value = today;
    if(document.getElementById('monthlyReportMonth') && !document.getElementById('monthlyReportMonth').value) document.getElementById('monthlyReportMonth').value = thisMonth;
    if(document.getElementById('quickBulkDate') && !document.getElementById('quickBulkDate').value) document.getElementById('quickBulkDate').value = today;

    renderMedList(); loadInventory(); renderSellProducts(); renderCart(); loadDailyReport(); loadMonthlyReport(); loadDashboard(); toggleReportDatePickers();
    setupRealtimeListeners();
    renderAllExpensesList(); renderSalesHistory();
    populateTransferMedSelect();
    applyLanguage(window.currentLang || 'am');
    setTimeout(() => checkSystemAlerts(false), 2000);
}

window.checkSystemAlerts = function(forceShow = false) {
    updateHeaderAlertBadge();
    if (!allMedicines || allMedicines.length === 0) {
        if (forceShow) {
            const bodyEl = document.getElementById('systemAlertBody');
            if (bodyEl) {
                bodyEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:16px;">No low stock or expiring items right now.</p>';
                document.getElementById('systemAlertModal').classList.add('open');
            }
        }
        return;
    }
    let lowStockAlerts = [];
    let expiryAlerts = [];
    const today = new Date();
    const thresholdDays = 30;
    allMedicines.forEach(m => {
        if (m.quantity <= lowStockThreshold && m.quantity > 0) {
            lowStockAlerts.push(`📦 <b>${m.name}</b> (Batch: ${m.batch || '-'}) - የቀረው ብዛት: <span style="color:#ef4444; font-weight:bold;">${m.quantity}</span>`);
        } else if (m.quantity === 0) {
            lowStockAlerts.push(`🚫 <b>${m.name}</b> (Batch: ${m.batch || '-'}) - <span style="color:#ef4444; font-weight:bold;">ከክምችት አልቋል!</span>`);
        }
        if (m.expiry && m.expiry !== '-') {
            const expDate = new Date(m.expiry);
            const diffDays = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));
            if (diffDays < 0) expiryAlerts.push(`⚠️ <b>${m.name}</b> (Batch: ${m.batch || '-'}) - <span style="color:#ef4444; font-weight:bold;">ጊዜው አልፏል!</span> (${m.expiry})`);
            else if (diffDays <= thresholdDays) expiryAlerts.push(`⏳ <b>${m.name}</b> (Batch: ${m.batch || '-'}) - <span style="color:#f59e0b; font-weight:bold;">${diffDays} ቀናት ብቻ ቀርተዋል</span> (${m.expiry})`);
        }
    });
    let alertHtml = '';
    if (lowStockAlerts.length > 0) {
        alertHtml += `<h4 style="color:#ef4444; margin-bottom:10px; border-bottom:1px solid #fee2e2; padding-bottom:5px;">📉 በክምችት እጥረት ላይ ያሉ (${lowStockAlerts.length})</h4>`;
        alertHtml += `<ul style="font-size:13px; margin-bottom:20px; padding-left:15px; line-height:1.6;">${lowStockAlerts.map(a => `<li>${a}</li>`).join('')}</ul>`;
    }
    if (expiryAlerts.length > 0) {
        alertHtml += `<h4 style="color:#f59e0b; margin-bottom:10px; border-bottom:1px solid #fef3c7; padding-bottom:5px;">📅 ጊዜያቸው ሊያልቅ የቀሩ (${expiryAlerts.length})</h4>`;
        alertHtml += `<ul style="font-size:13px; padding-left:15px; line-height:1.6;">${expiryAlerts.map(a => `<li>${a}</li>`).join('')}</ul>`;
    }
    if (alertHtml !== '' || forceShow) {
        const bodyEl = document.getElementById('systemAlertBody');
        if (bodyEl) {
            bodyEl.innerHTML = alertHtml || '<p style="text-align:center; color:var(--text-muted); padding:16px;">All stock levels and expiry dates are healthy.</p>';
            document.getElementById('systemAlertModal').classList.add('open');
        }
    }
};

function setupRealtimeListeners() {
    if(unsubMedicines) unsubMedicines(); if(unsubSales) unsubSales(); if(unsubExpenses) unsubExpenses(); if(unsubFixed) unsubFixed(); if(unsubCredit) unsubCredit(); if(unsubQuickSales) unsubQuickSales();

    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
    const dateLimit = threeMonthsAgo.toISOString().split('T')[0];
    const isRestricted = (currentUserBranch && currentUserBranch !== 'all');

    let medQuery = isRestricted ? query(collection(db, 'medicines'), where('pharmacyId', '==', currentUserPharmacyId), where('branch', '==', currentUserBranch)) : query(collection(db, 'medicines'), where('pharmacyId', '==', currentUserPharmacyId));
    unsubMedicines = onSnapshot(medQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); temp.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); allMedicines = temp; updateHeaderAlertBadge(); renderMedList(); loadInventory(); renderSellProducts(); loadDashboard(); setTimeout(applyUniversalMobileCollapse, 100); });

    let salesQuery = isRestricted ? query(collection(db, 'sales'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit), where('branch', '==', currentUserBranch)) : query(collection(db, 'sales'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit));
    unsubSales = onSnapshot(salesQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); allSales = temp; calculateStockReport(); loadInventory(); loadDailyReport(); loadMonthlyReport(); loadDashboard(); renderSalesHistory(); renderUnpaidCredits(); setTimeout(applyUniversalMobileCollapse, 100); });

    let quickQuery = isRestricted ? query(collection(db, 'quickSales'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit), where('branch', '==', currentUserBranch)) : query(collection(db, 'quickSales'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit));
    unsubQuickSales = onSnapshot(quickQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); allQuickSales = temp; loadDailyReport(); loadMonthlyReport(); loadDashboard(); renderSalesHistory(); });

    let expQuery = isRestricted ? query(collection(db, 'expenses'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit), where('branch', '==', currentUserBranch)) : query(collection(db, 'expenses'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit));
    unsubExpenses = onSnapshot(expQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); allExpenses = temp; loadDailyReport(); loadMonthlyReport(); loadDashboard(); renderAllExpensesList(); setTimeout(applyUniversalMobileCollapse, 100); });

    let fixQuery = isRestricted ? query(collection(db, 'fixedExpenses'), where('pharmacyId', '==', currentUserPharmacyId), where('month', '>=', dateLimit.slice(0,7)), where('branch', '==', currentUserBranch)) : query(collection(db, 'fixedExpenses'), where('pharmacyId', '==', currentUserPharmacyId), where('month', '>=', dateLimit.slice(0,7)));
    unsubFixed = onSnapshot(fixQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); allFixed = temp; loadMonthlyReport(); loadDashboard(); renderAllExpensesList(); });

    let creditQuery = isRestricted ? query(collection(db, 'creditPayments'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit), where('branch', '==', currentUserBranch)) : query(collection(db, 'creditPayments'), where('pharmacyId', '==', currentUserPharmacyId), where('date', '>=', dateLimit));
    unsubCredit = onSnapshot(creditQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); allCreditPayments = temp; renderUnpaidCredits(); });
}

try {
    const savedLang = localStorage.getItem('hanitech_lang');
    window.currentLang = savedLang || 'am';
} catch(e) { window.currentLang = 'am'; }

const autoTranslations = {
    "Medicine": "መድኃኒት", "Sales": "ሽያጭ", "Expenses": "ወጪዎች", "Inventory": "ክምችት", "Dashboard": "ዳሽቦርድ", "Reports": "ሪፖርቶች", "Settings": "ሴቲንግ", "Credit": "ክሬዲት",
    "Medicine List": "የመድኃኒት ዝርዝር", "Add Medicine": "መድኃኒት ጨምር", "Categories": "ምድቦች",
    "New Sale": "አዲስ ሽያጭ", "Quick Sale": "ፈጣን ሽያጭ", "Sales History": "የሽያጭ ታሪክ",
    "Daily Expense": "ዕለታዊ ወጪ", "Fixed Expense": "ቋሚ ወጪ", "Expense List": "የወጪ ዝርዝር", "All Expenses List": "ሁሉም የወጪ ዝርዝር", "Expense Category": "የወጪ ምድብ",
    "Inventory List": "የክምችት ዝርዝር", "Expiry & Low Stock": "ጊዜ ማለፍ እና ክምችት", "Expiry & Low Stock Alerts": "የማለቂያ ጊዜ እና ዝቅተኛ ክምችት ማንቂያዎች",
    "Stock Adjust": "ክምችት አስተካክል", "Stock Adjust (Qty & Price)": "ክምችት ማስተካከያ (ብዛት እና ዋጋ)",
    "Purchase History": "የግዢ ታሪክ", "Purchase History (Restock)": "የግዢ ታሪክ (ክምችት መሙላት)",
    "Auto Re-order": "ራስ-ሰር ማዘዣ", "Auto Re-order (Purchase Order)": "ራስ-ሰር ማዘዣ (የግዢ ትዕዛዝ)",
    "General Report": "አጠቃላይ ሪፖርት", "Generate Report": "ሪፖርት አዘጋጅ", "Daily Report": "ዕለታዊ ሪፖርት", "Monthly Report": "ወርሃዊ ሪፖርት",
    "Credit Management": "ክሬዲት አስተዳደር", "Unpaid Credits": "ያልተከፈሉ ክሬዲቶች", "Add Credit Payment": "የክሬዲት ክፍያ ጨምር", "Payment History": "የክፍያ ታሪክ",
    "Pharmacy Info": "የፋርማሲ መረጃ", "Employee Management": "የሰራተኞች አስተዳደር", "Security & Password": "ደህንነት እና የይለፍ ቃል",
    "System Preferences": "የሲስተም ምርጫዎች", "Limits & Alerts": "ገደቦች እና ማንቂያዎች", "Notifications": "ማሳወቂያዎች",
    "Employee Permissions": "የሰራተኞች ፈቃዶች", "Recent Activity (Audit Trail)": "የቅርብ ጊዜ እንቅስቃሴዎች (ኦዲት)",
    "Branches": "ቅርንጫፎች", "Customers": "ደንበኞች", "Backup & Restore": "መጠባበቂያ እና መልሶ ማምጣት",
    "Support & Help": "ድጋፍ እና እርዳታ", "Danger Zone": "አደገኛ ክልል",
    "Sign Out": "ውጣ", "Branch": "ቅርንጫፍ", "Type": "ዓይነት", "Category": "ምድብ", "Sub Cat": "ንዑስ ምድብ",
    "Item Name": "የዕቃ ስም", "Batch": "ባች", "Exp Date": "የሚያልቅበት ቀን", "Supplier": "አቅራቢ",
    "Cost": "የግዢ ዋጋ", "Price": "የሽያጭ ዋጋ", "Qty": "ብዛት", "Action": "ተግባር",
    "All Types": "ሁሉም ዓይነቶች", "All Branches": "ሁሉም ቅርንጫፎች", "All Categories": "ሁሉም ምድቦች", "All Sales": "ሁሉም ሽያጮች", "All Suppliers": "ሁሉም አቅራቢዎች",
    "Show": "አሳይ", "entries": "መዝገቦች", "Page": "ገጽ", "Prev": "ቀዳሚ", "Next": "ቀጣይ",
    "Revenue": "ገቢ", "Expense": "ወጪ", "Profit": "ትርፍ", "Net Profit": "ትርፍ", "Transactions": "ግብይቶች",
    "Today's Sales": "የዛሬ ሽያጭ", "Low Stock": "ዝቅተኛ ክምችት", "Sales Overview": "የሽያጭ አጠቃላይ እይታ", "Recent Transactions": "የቅርብ ጊዜ ግብይቶች",
    "This Week": "የዚህ ሳምንት", "30 Days": "30 ቀናት", "See All →": "ሁሉንም ተመልከት →",
    "Save": "አስቀምጥ", "Delete": "አጥፋ", "Edit": "አስተካክል", "Close": "ዝጋ", "Print": "አትም", "Search": "ፈልግ",
    "Total Unpaid Debt": "ጠቅላላ ያልተከፈለ ዕዳ", "Total Inventory Value": "ጠቅላላ የክምችት ዋጋ",
    "Total Purchased Qty": "ጠቅላላ የተገዛ ብዛት", "Total Purchased Value": "ጠቅላላ የተገዛ ዋጋ",
    "Total Sold Qty": "ጠቅላላ የተሸጠ ብዛት", "Remaining Qty": "የቀረ ብዛት",
    "Payment Methods": "የክፍያ ዘዴዎች", "Cash": "ጥሬ ገንዘብ", "Transfer": "ዝውውር", "Credit": "ክሬዲት",
    "Sales Details": "የሽያጭ ዝርዝር", "Single Entry": "ነጠላ መግቢያ", "Bulk Entry (Multiple Sales)": "በጅምላ መግቢያ (ብዙ ሽያጮች)",
    "+ Add Income": "+ ገቢ ጨምር", "+ Add Row": "+ መስመር ጨምር", "Save All Sales": "ሁሉንም ሽያጮች አስቀምጥ",
    "Clear All": "ሁሉንም አጽዳ", "Download as PDF": "እንደ PDF አውርድ", "Print / Preview Report": "ሪፖርት አትም / ቅድመ እይታ",
    "Download as Excel (CSV)": "እንደ Excel (CSV) አውርድ", "Expense Breakdown & Top 10 Products": "የወጪ ክፍፍል እና ምርጥ 10 ምርቶች",
    "Top 10 Selling (Qty)": "ምርጥ 10 በብዛት የተሸጡ", "Top 10 Revenue (ETB)": "ምርጥ 10 ገቢ ያስገኙ",
    "Medicine": "መድኃኒት", "Qty Sold": "የተሸጠ ብዛት", "Revenue": "ገቢ"
};

const reverseTranslations = {};
Object.keys(autoTranslations).forEach(enKey => {
    const amVal = autoTranslations[enKey];
    if (!reverseTranslations[amVal]) reverseTranslations[amVal] = enKey;
});

function translateElementText(el, lang) {
    if (!el) return;
    if (!el.dataset.origHtml) el.dataset.origHtml = el.innerHTML;

    // Extract leading emoji/icon if present
    const rawText = el.dataset.origHtml.replace(/<[^>]*>?/gm, '').trim();
    const matchIcon = rawText.match(/^([^\p{L}\p{N}]+)\s*(.*)$/u);
    const prefix = matchIcon ? matchIcon[1] + ' ' : '';
    const cleanText = matchIcon ? matchIcon[2].trim() : rawText;

    if (!cleanText) return;

    if (lang === 'am') {
        const am = autoTranslations[cleanText];
        if (am) el.innerHTML = `${prefix}${am}`;
    } else {
        const en = reverseTranslations[cleanText] || (autoTranslations[cleanText] ? cleanText : null);
        if (en) el.innerHTML = `${prefix}${en}`;
    }
}

function translatePlaceholdersAndTitles(lang) {
    document.querySelectorAll('input[placeholder], select[title], input[title]').forEach(el => {
        if (el.hasAttribute('placeholder')) {
            if (!el.dataset.origPlaceholder) el.dataset.origPlaceholder = el.getAttribute('placeholder');
            const ph = el.dataset.origPlaceholder;
            if (lang === 'am') {
                if (ph.includes('Search by name or batch')) el.setAttribute('placeholder', '🔍 በስም ወይም በባች ፈልግ...');
                else if (ph.includes('Search Product by name or barcode')) el.setAttribute('placeholder', '🔍 ምርት በስም ወይም በባርኮድ ፈልግ...');
                else if (ph.includes('Search Customer')) el.setAttribute('placeholder', '🔍 ደንበኛ ፈልግ...');
                else if (ph.includes('Search')) el.setAttribute('placeholder', '🔍 ፈልግ...');
                else if (ph.includes('Type to search category')) el.setAttribute('placeholder', 'ምድብ ለመፈለግ ይጻፉ...');
                else if (ph.includes('Type to search subcategory')) el.setAttribute('placeholder', 'ንዑስ ምድብ ለመፈለግ ይጻፉ...');
                else if (ph.includes('Type to search')) el.setAttribute('placeholder', 'ለመፈለግ ይጻፉ...');
                else if (ph.includes('e.g. Paracetamol')) el.setAttribute('placeholder', 'ለምሳሌ ፓራሲታሞል');
                else if (ph.includes('Scan or type barcode')) el.setAttribute('placeholder', 'ባርኮድ ይቃኙ ወይም ያስገቡ...');
                else if (ph.includes('New Expense Category')) el.setAttribute('placeholder', 'አዲስ የወጪ ምድብ');
                else if (ph.includes('New Branch')) el.setAttribute('placeholder', 'አዲስ ቅርንጫፍ');
                else if (ph.includes('New Customer')) el.setAttribute('placeholder', 'አዲስ ደንበኛ');
            } else {
                el.setAttribute('placeholder', ph);
            }
        }
        if (el.hasAttribute('title')) {
            if (!el.dataset.origTitle) el.dataset.origTitle = el.getAttribute('title');
            const tt = el.dataset.origTitle;
            if (lang === 'am') {
                if (tt === 'Select Month') el.setAttribute('title', 'ወር ይምረጡ');
                else if (tt === 'Select Branch') el.setAttribute('title', 'ቅርንጫፍ ይምረጡ');
                else if (tt === 'Start Date') el.setAttribute('title', 'መነሻ ቀን');
                else if (tt === 'End Date') el.setAttribute('title', 'መጨረሻ ቀን');
                else if (tt === 'Filter by Date (Daily)') el.setAttribute('title', 'በቀን አጣራ (ዕለታዊ)');
                else if (tt === 'Filter by Month (Fixed)') el.setAttribute('title', 'በወር አጣራ (ቋሚ)');
                else if (tt === 'System Alerts') el.setAttribute('title', 'የሲስተም ማንቂያዎች');
                else if (tt === 'Refresh Data') el.setAttribute('title', 'ዳታ አድስ');
                else if (tt === 'Menu') el.setAttribute('title', 'ሜኑ');
            } else {
                el.setAttribute('title', tt);
            }
        }
    });
}

function translateSelectOptions(lang) {
    document.querySelectorAll('select option').forEach(opt => {
        if (!opt.dataset.origText) opt.dataset.origText = opt.textContent;
        const raw = opt.dataset.origText.trim();
        const matchIcon = raw.match(/^([^\p{L}\p{N}]+)\s*(.*)$/u);
        const prefix = matchIcon ? matchIcon[1] + ' ' : '';
        const clean = matchIcon ? matchIcon[2].trim() : raw;
        if (lang === 'am' && autoTranslations[clean]) {
            opt.textContent = `${prefix}${autoTranslations[clean]}`;
        } else {
            opt.textContent = opt.dataset.origText;
        }
    });
}

window.previewLanguage = function(lang) { applyLanguage(lang); };

function applyLanguage(lang) {
    window.currentLang = lang || 'am';
    document.documentElement.lang = window.currentLang;
    try { localStorage.setItem('hanitech_lang', window.currentLang); } catch (e) {}

    const menuTranslations = {
        am: { med: "መድኃኒት", sell: "ሽያጭ", exp: "ወጪዎች", inv: "ክምችት", dash: "ዳሽቦርድ", rep: "ሪፖርቶች", settings: "ሴቲንግ", credit: "ክሬዲት" },
        en: { med: "Medicine", sell: "Sales", exp: "Expenses", inv: "Inventory", dash: "Dashboard", rep: "Reports", settings: "Settings", credit: "Credit" }
    };
    const t = menuTranslations[window.currentLang] || menuTranslations['en'];

    document.querySelectorAll('[data-lang="med"]').forEach(el => el.innerText = t.med);
    document.querySelectorAll('[data-lang="sell"]').forEach(el => el.innerText = t.sell);
    document.querySelectorAll('[data-lang="exp"]').forEach(el => el.innerText = t.exp);
    document.querySelectorAll('[data-lang="inv"]').forEach(el => el.innerText = t.inv);
    document.querySelectorAll('[data-lang="dash"]').forEach(el => el.innerText = t.dash);
    document.querySelectorAll('[data-lang="rep"]').forEach(el => el.innerText = t.rep);
    document.querySelectorAll('[data-lang="settings"]').forEach(el => el.innerText = t.settings);
    document.querySelectorAll('[data-lang="credit"]').forEach(el => el.innerText = t.credit);

    document.querySelectorAll('.sub-menu label, .sec-title, .dash-kpi-label, .dash-overview-title span:last-child, .dash-recent-title span:last-child, .dash-see-all-btn, .btn-logout-hdr, .summary-box .label, h4').forEach(el => {
        translateElementText(el, window.currentLang);
    });

    translateSelectOptions(window.currentLang);
    translatePlaceholdersAndTitles(window.currentLang);
    updateGreetingByTime();

    if (dailyChartInstance) loadDashboard();

    if (document.getElementById('mobileSideDrawer')?.classList.contains('open')) {
        buildModernMenu();
    }
}

window.changePassword = async function() {
    const currentPass = document.getElementById('currentPasswordInput').value;
    const newPass = document.getElementById('newPasswordInput').value;
    const confirmPass = document.getElementById('confirmPasswordInput').value;

    if (!currentPass || !newPass || !confirmPass) { alert('⚠️ እባክህ ሁሉንም መስኮች ሙላ።'); return; }
    if (newPass !== confirmPass) { alert('⚠️ አዲሱ የይለፍ ቃል እና ማረጋገጫው አይመሳሰሉም።'); return; }
    if (newPass.length < 6) { alert('⚠️ አዲሱ የይለፍ ቃል ቢያንስ 6 ፊደላት መሆን አለበት።'); return; }

    try {
        const user = auth.currentUser;
        if (!user) return;
        const credential = EmailAuthProvider.credential(user.email, currentPass);
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, newPass);
        alert('✅ የይለፍ ቃልህ በተሳካ ሁኔታ ተቀይሯል!');
        document.getElementById('currentPasswordInput').value = '';
        document.getElementById('newPasswordInput').value = '';
        document.getElementById('confirmPasswordInput').value = '';
        logActivity(`changed account password`);
    } catch (error) {
        console.error(error);
        if(error.code === 'auth/wrong-password') alert('❌ የአሁኑ የይለፍ ቃል ስህተት ነው።');
        else alert('❌ ስህተት ተፈጥሯል: ' + error.message);
    }
};

async function loadSupportInfo() {
    try {
        const supportDoc = await getDoc(doc(db, 'settings', 'support'));
        if (supportDoc.exists()) {
            const data = supportDoc.data();
            const pEl = document.getElementById('supportInfoPhone');
            const eEl = document.getElementById('supportInfoEmail');
            const tEl = document.getElementById('supportInfoTelegram');
            if(pEl) pEl.innerText = data.phone || 'Not set';
            if(eEl) eEl.innerText = data.email || 'Not set';
            if(tEl) tEl.innerText = data.telegram || 'Not set';
        }
    } catch(e) { console.error('Support info error:', e); }
}

window.toggleEmpBranchField = function() {
    const viewAll = document.getElementById('empViewAllBranches').checked;
    document.getElementById('empBranchWrapper').style.display = viewAll ? 'none' : 'block';
};

window.resetEmployeeForm = function() {
    document.getElementById('editEmpId').value = '';
    document.getElementById('empEmail').value = '';
    document.getElementById('empEmail').disabled = false;
    document.getElementById('empPassword').value = '';
    document.getElementById('empPassword').placeholder = 'Min 6 characters';
    document.getElementById('empRole').value = 'employee';
    document.getElementById('empBranch').value = 'all';
    document.getElementById('empViewAllBranches').checked = false;
    toggleEmpBranchField();

    document.getElementById('empFormTitle').innerText = '➕ Add New Employee';
    document.getElementById('btnSaveEmp').innerText = '➕ Create Employee';
    document.getElementById('btnCancelEdit').style.display = 'none';
};

window.saveEmployee = async function() {
    const empId = document.getElementById('editEmpId').value;
    const email = document.getElementById('empEmail').value.trim();
    const password = document.getElementById('empPassword').value;
    const role = document.getElementById('empRole').value;
    const branch = document.getElementById('empBranch').value;
    const viewAllBranches = document.getElementById('empViewAllBranches').checked;

    if (!email) { alert('⚠️ ኢሜል ሙላ።'); return; }
    if (!viewAllBranches && (!branch || branch === 'all')) { alert('⚠️ ቅርንጫፍ መምረጥ አለብህ።'); return; }
    if (!empId && (!password || password.length < 6)) { alert('⚠️ ቢያንስ 6 ፊደላት ያለው ፓስወርድ ያስፈልጋል።'); return; }

    try {
        if (empId) {
            await updateDoc(doc(db, 'users', empId), {
                role: role,
                branch: viewAllBranches ? 'all' : branch,
                viewAllBranches: viewAllBranches
            });
            alert('✅ መረጃው ተሻሽሏል!');
        } else {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            await setDoc(doc(db, 'users', userCredential.user.uid), {
                email: email,
                role: role,
                branch: viewAllBranches ? 'all' : branch,
                viewAllBranches: viewAllBranches,
                pharmacyId: currentUserPharmacyId,
                isTempPassword: false,
                createdAt: serverTimestamp()
            });
            alert(`✅ ሰራተኛው ተፈጥሯል! (${email})`);
        }
        resetEmployeeForm();
        loadEmployeesList();
        logActivity(`saved employee: ${email}`);
    } catch (error) {
        if (error.code === 'auth/email-already-in-use') alert('❌ ይህ ኢሜል አስቀድሞ ተመዝግቧል።');
        else alert('❌ ስህተት: ' + error.message);
    }
};

window.loadEmployeesList = async function() {
    const listEl = document.getElementById('employeeListDisplay');
    if (!listEl) return;
    try {
        const snap = await getDocs(query(collection(db, 'users'), where('pharmacyId', '==', currentUserPharmacyId)));
        let employees = [];
        snap.forEach(doc => {
            const data = doc.data();
            if (data.email !== document.getElementById('hdrUserEmail').innerText) employees.push({ id: doc.id, ...data });
        });

        if (employees.length === 0) {
            listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">ምንም ሰራተኛ አልተፈጠረም።</p>';
            return;
        }

        let html = `<table class="data-table"><thead><tr><th>Email</th><th>Role</th><th>Access</th><th>Action</th></tr></thead><tbody>`;
        employees.forEach(emp => {
            const accessText = emp.viewAllBranches ? '<span style="color:#3b82f6; font-weight:bold;">🌍 All Branches</span>' : `<span style="color:#d97706; font-weight:bold;">🏢 ${emp.branch || '-'}</span>`;
            html += `<tr>
                <td><strong>${emp.email}</strong></td>
                <td><span style="text-transform: capitalize; font-size:12px; padding:2px 6px; background:var(--border); border-radius:4px;">${emp.role}</span></td>
                <td>${accessText}</td>
                <td>
                    <button class="action-btn btn-edit" onclick="editEmployee('${emp.id}')">✏️ Edit</button>
                    <button class="action-btn btn-delete" onclick="deleteEmployeeData('${emp.id}', '${emp.email}')">🗑️ Delete</button>
                </td>
            </tr>`;
        });
        html += `</tbody></table>`;
        listEl.innerHTML = html;
    } catch (e) { listEl.innerHTML = '<p style="color:red;">Error loading employees.</p>'; }
};

window.editEmployee = async function(userId) {
    try {
        const docSnap = await getDoc(doc(db, 'users', userId));
        if (!docSnap.exists()) return;
        const data = docSnap.data();

        document.getElementById('editEmpId').value = userId;
        document.getElementById('empEmail').value = data.email;
        document.getElementById('empEmail').disabled = true;
        document.getElementById('empPassword').value = '';
        document.getElementById('empPassword').placeholder = '(Leave blank to keep current)';
        document.getElementById('empRole').value = data.role || 'employee';
        document.getElementById('empBranch').value = data.branch === 'all' ? 'all' : data.branch;
        document.getElementById('empViewAllBranches').checked = data.viewAllBranches === true;

        toggleEmpBranchField();
        document.getElementById('empFormTitle').innerText = '✏️ Edit Employee';
        document.getElementById('btnSaveEmp').innerText = '💾 Save Changes';
        document.getElementById('btnCancelEdit').style.display = 'block';
        document.getElementById('empFormTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch(e) { alert('Error: ' + e.message); }
};

window.deleteEmployeeData = async function(userId, email) {
    if (!confirm(`⚠️ እርግጠኛ ነህ? የ ${email} መረጃ ከዳታቤዝ ይሰረዛል።`)) return;
    try {
        await deleteDoc(doc(db, 'users', userId));
        alert('✅ የሰራተኛው መረጃ ተሰርዟል።');
        loadEmployeesList();
    } catch(e) { alert('Error: ' + e.message); }
};

window.toggleDarkMode = function(isDark) {
    const enabled = Boolean(isDark);
    document.body.classList.toggle('dark-mode', enabled);
    try { localStorage.setItem('hanitech_dark_mode', String(enabled)); } catch(e) {}
    const toggleEl = document.getElementById('settingDarkMode');
    if (toggleEl && toggleEl.checked !== enabled) toggleEl.checked = enabled;
    if (dailyChartInstance || expensePieChartInstance) loadDashboard();
};

async function loadSettingsData() {
    if (!currentUserPharmacyId) return;
    try {
        const phDoc = await getDoc(doc(db, 'pharmacies', currentUserPharmacyId));
        if (phDoc.exists()) {
            const data = phDoc.data();
            document.getElementById('settingPhName').value = data.name || '';
            document.getElementById('settingPhPhone').value = data.phone || '';
            document.getElementById('settingCurrency').value = data.currency || 'ETB';
            const activeLang = data.language || window.currentLang || 'am';
            document.getElementById('settingLanguage').value = activeLang;
            const isDark = data.darkMode === true;
            document.getElementById('settingDarkMode').checked = isDark;
            document.getElementById('settingStockLimit').value = data.lowStockThreshold || 10;
            document.getElementById('settingExpiryLimit').value = data.expiryAlertThreshold || 30;
            applyLanguage(activeLang);
            toggleDarkMode(isDark);
        }
        const notifDoc = await getDoc(doc(db, 'pharmacies', currentUserPharmacyId, 'settings', 'notifications'));
        if (notifDoc.exists()) {
            const nd = notifDoc.data();
            document.getElementById('notifLowStock').checked = nd.lowStock !== false;
            document.getElementById('notifExpiry').checked = nd.expiry !== false;
            document.getElementById('notifCredit').checked = nd.credit === true;
        }
        const permDoc = await getDoc(doc(db, 'pharmacies', currentUserPharmacyId, 'settings', 'permissions'));
        if (permDoc.exists()) {
            renderPermissionsUI(permDoc.data());
        } else {
            renderPermissionsUI({
                manager: { med: true, sell: true, exp: true, inv: true, dash: true, rep: true, credit: true, settings: true },
                accountant: { med: false, sell: true, exp: true, inv: false, dash: true, rep: true, credit: true, settings: false },
                employee: { med: true, sell: true, exp: false, inv: false, dash: true, rep: false, credit: false, settings: false }
            });
        }
        loadAuditTrail();
        loadEmployeesList();
    } catch (e) { console.error("Error loading settings:", e); }
}

async function logActivity(actionText) {
    try {
        const userEmail = document.getElementById('hdrUserEmail').innerText;
        const userName = userEmail.split('@')[0];
        await addDoc(collection(db, 'pharmacies', currentUserPharmacyId, 'activities'), {
            user: userName, action: actionText, timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId
        });
        loadAuditTrail();
    } catch (e) { console.error("Audit log failed:", e); }
}

window.clearAuditDisplay = function() {
    if (!confirm('⚠️ በስክሪኑ ላይ ያለውን የእንቅስቃሴ መዝገብ ማጽዳት ትፈልጋለህ? (ዳታው በዳታቤዝ ውስጥ አይጠፋም)')) return;
    const listEl = document.getElementById('auditTrailList');
    if (listEl) listEl.innerHTML = '<p style="font-size:13px; color:var(--text-muted); text-align: center; padding: 20px;">✨ Activity display cleared.</p>';
};

window.savePharmacyInfo = async function() {
    const name = document.getElementById('settingPhName').value;
    const phone = document.getElementById('settingPhPhone').value;
    try {
        await updateDoc(doc(db, 'pharmacies', currentUserPharmacyId), { name: name, phone: phone });
        document.getElementById('hdrPharmacyName').innerText = name;
        const welcomeSub = document.getElementById('dashWelcomeSub');
        if (welcomeSub) welcomeSub.innerText = `Welcome to ${name} Pharmacy`;
        logActivity(`updated pharmacy info (Name: ${name})`);
        alert('✅ Pharmacy Info Saved!');
    } catch (e) { alert('Error: ' + e.message); }
}

window.saveSystemPrefs = async function() {
    const currency = document.getElementById('settingCurrency').value;
    const language = document.getElementById('settingLanguage').value;
    const darkMode = Boolean(document.getElementById('settingDarkMode')?.checked);
    try {
        await updateDoc(doc(db, 'pharmacies', currentUserPharmacyId), { currency, language, darkMode });
        logActivity(`updated system preferences`);
        applyLanguage(language);
        toggleDarkMode(darkMode);
        alert('✅ Preferences Saved!');
    } catch (e) { alert('Error: ' + e.message); }
}

window.saveLimits = async function() {
    const stock = parseInt(document.getElementById('settingStockLimit').value);
    const expiry = parseInt(document.getElementById('settingExpiryLimit').value);
    try {
        await updateDoc(doc(db, 'pharmacies', currentUserPharmacyId), { lowStockThreshold: stock, expiryAlertThreshold: expiry });
        lowStockThreshold = stock;
        logActivity(`updated limits`);
        loadDashboard();
        alert('✅ Limits Saved!');
    } catch (e) { alert('Error: ' + e.message); }
}

window.saveNotifications = async function() {
    const lowStock = document.getElementById('notifLowStock').checked;
    const expiry = document.getElementById('notifExpiry').checked;
    const credit = document.getElementById('notifCredit').checked;
    try {
        await setDoc(doc(db, 'pharmacies', currentUserPharmacyId, 'settings', 'notifications'), { lowStock, expiry, credit }, { merge: true });
        logActivity(`updated notification settings`);
        alert('✅ Notifications Saved!');
    } catch (e) { alert('Error: ' + e.message); }
}

function renderPermissionsUI(perms) {
    const grid = document.getElementById('permissionGrid');
    if(!grid) return;
    const tabs = [
        { id: 'med', icon: '💊', label: 'Medicine' }, { id: 'sell', icon: '🛒', label: 'Sales' },
        { id: 'exp', icon: '💸', label: 'Expenses' }, { id: 'inv', icon: '📦', label: 'Inventory' },
        { id: 'dash', icon: '📊', label: 'Dashboard' }, { id: 'rep', icon: '📄', label: 'Reports' },
        { id: 'credit', icon: '💳', label: 'Credit' }, { id: 'settings', icon: '⚙️', label: 'Settings' }
    ];
    const roles = [
        { id: 'manager', icon: '🎯', name: 'Manager' },
        { id: 'accountant', icon: '📊', name: 'Accountant' },
        { id: 'employee', icon: '👤', name: 'Employee' }
    ];
    let html = '';
    roles.forEach(role => {
        html += `<div class="role-card"><div class="role-header"><span>${role.icon}</span><h4>${role.name}</h4></div>`;
        tabs.forEach(tab => {
            const checked = perms[role.id] && perms[role.id][tab.id] ? 'checked' : '';
            html += `<div class="perm-row"><span>${tab.icon} ${tab.label}</span><label class="toggle-switch"><input type="checkbox" id="perm_${role.id}_${tab.id}" ${checked}><span class="slider"></span></label></div>`;
        });
        html += `</div>`;
    });
    grid.innerHTML = html;
}

window.savePermissions = async function() {
    const roles = ['manager', 'accountant', 'employee'];
    const tabs = ['med', 'sell', 'exp', 'inv', 'dash', 'rep', 'credit', 'settings'];
    let newData = {};
    roles.forEach(role => {
        newData[role] = {};
        tabs.forEach(tab => { newData[role][tab] = document.getElementById(`perm_${role}_${tab}`).checked; });
    });
    try {
        await setDoc(doc(db, 'pharmacies', currentUserPharmacyId, 'settings', 'permissions'), newData);
        logActivity(`updated employee permissions`);
        alert('✅ Permissions Updated!');
    } catch (e) { alert('Error: ' + e.message); }
}

async function loadAuditTrail() {
    const listEl = document.getElementById('auditTrailList');
    if (!listEl) return;
    try {
        const q = query(collection(db, 'pharmacies', currentUserPharmacyId, 'activities'), orderBy('timestamp', 'desc'), limit(10));
        const snap = await getDocs(q);
        if (snap.empty) { listEl.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">No recent activity found.</p>'; return; }
        let html = '';
        snap.forEach(doc => {
            const data = doc.data();
            const date = data.timestamp ? data.timestamp.toDate().toLocaleString() : 'Just now';
            const initials = data.user.substring(0, 2).toUpperCase();
            html += `<div class="audit-item"><div class="audit-avatar">${initials}</div><div class="audit-content"><div class="audit-text"><strong>${data.user}</strong> ${data.action}.</div><div class="audit-time">${date}</div></div></div>`;
        });
        listEl.innerHTML = html;
    } catch (e) { listEl.innerHTML = '<p style="color:red; font-size:12px;">Error loading activity.</p>'; }
}

async function applyPermissionsToUI() {
    if (!currentUserPharmacyId) return;
    if (currentUserRole === 'owner') return;
    try {
        const permDoc = await getDoc(doc(db, 'pharmacies', currentUserPharmacyId, 'settings', 'permissions'));
        if (!permDoc.exists()) return;
        const perms = permDoc.data();
        const myPerms = perms[currentUserRole];
        if (!myPerms) return;
        if (!myPerms.med) { document.getElementById('panel1').style.display = 'none'; document.getElementById('menu_med').style.display = 'none'; }
        if (!myPerms.sell) { document.getElementById('panel2').style.display = 'none'; document.getElementById('menu_sell').style.display = 'none'; }
        if (!myPerms.exp) { document.getElementById('panel3').style.display = 'none'; document.getElementById('menu_exp').style.display = 'none'; }
        if (!myPerms.inv) { document.getElementById('panel4').style.display = 'none'; document.getElementById('menu_inv').style.display = 'none'; }
        if (!myPerms.dash) { document.getElementById('panel7').style.display = 'none'; document.getElementById('menu_dash').style.display = 'none'; }
        if (!myPerms.rep) { document.getElementById('panel8').style.display = 'none'; document.getElementById('menu_rep').style.display = 'none'; }
        if (!myPerms.credit) {
            document.getElementById('panel10').style.display = 'none';
            if (window.currentUserPlan !== 'basic') {
                document.getElementById('menu_credit').style.display = 'none';
            }
        }
        if (!myPerms.settings) { document.getElementById('panel9').style.display = 'none'; document.getElementById('menu_settings').style.display = 'none'; }
    } catch (e) { console.error("Error applying permissions:", e); }
}

window.backupData = function() {
    try {
        const data = { medicines: allMedicines, categories: allCategories, branches: allBranches, customers: allCustomers, sales: allSales, quickSales: allQuickSales, expenses: allExpenses, fixedExpenses: allFixed, exportDate: new Date().toISOString() };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `hanitech_backup_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
        logActivity("downloaded system backup");
    } catch (e) { alert("Error downloading backup: " + e.message); }
};

window.restoreData = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (!confirm('⚠️ ይህ ዳታውን ወደነበረበት ይመልሳል። እርግጠኛ ነህ?')) return;
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = JSON.parse(e.target.result);
            if (!data.medicines) { alert('⚠️ ፋይሉ ትክክለኛ የመድኃኒት መረጃ አልያዘም።'); return; }
            let count = 0;
            for (const m of data.medicines) {
                const { id, ...mData } = m; mData.pharmacyId = currentUserPharmacyId;
                await addDoc(collection(db, 'medicines'), mData); count++;
            }
            alert(`✅ ${count} መድኃኒቶች በተሳካ ሁኔታ ተመልሰዋል!`);
            logActivity(`restored ${count} medicines from backup`);
            loadAllData();
        } catch (err) { alert('❌ ስህተት: ' + err.message); }
    };
    reader.readAsText(file);
};

window.resetAllData = async function() {
    if (!confirm('⚠️⚠️ ማስጠንቀቂያ: ይህ ሁሉንም መድኃኒቶች፣ ሽያጮች እና ወጪዎች ለዘላለም ያጠፋል። እርግጠኛ ነህ?')) return;
    const code = prompt('ለማረጋገጥ "DELETE" ብለው ይጻፉ:');
    if (code !== 'DELETE') { alert('ተሰርዟል።'); return; }
    try {
        const cols = ['medicines', 'sales', 'expenses', 'fixedExpenses', 'quickSales', 'creditPayments'];
        for (const colName of cols) {
            const snap = await getDocs(query(collection(db, colName), where('pharmacyId', '==', currentUserPharmacyId)));
            for (const d of snap.docs) { await deleteDoc(doc(db, colName, d.id)); }
        }
        alert('✅ ሁሉም ዳታ ተሰርዟል።');
        logActivity("reset all system data");
        loadAllData();
    } catch (e) { alert('Error: ' + e.message); }
};

async function loadCategories() {
    try {
        allCategories = []; allSubcategories = {};
        const snap = await getDocs(query(collection(db, 'categories'), where('pharmacyId', '==', currentUserPharmacyId)));
        const list = document.getElementById('categoryList'); if(list) list.innerHTML = '';
        snap.forEach(doc => {
            const d = doc.data();
            allCategories.push({ id: doc.id, ...d });
            allSubcategories[d.name] = d.subcategories || [];
            if(list) list.innerHTML += `<option value="${d.name}">`;
        });
        renderCategoryList();
    } catch (e) { console.error(e); }
}

window.loadSubcategoriesForSelectedCategory = function() {
    const cat = document.getElementById('medCategory').value;
    const list = document.getElementById('subCategoryList'); if(!list) return;
    list.innerHTML = '';
    (allSubcategories[cat] || []).forEach(sub => list.innerHTML += `<option value="${sub}">`);
};

window.addCategoryWithSub = async function() {
    const cName = document.getElementById('newCat').value.trim();
    const sName = document.getElementById('newSubCatDirect').value.trim();
    if (!cName) { alert('⚠️ ምድብ ስም ሙላ።'); return; }
    try {
        const existing = allCategories.find(c => normStr(c.name) === normStr(cName));
        if (existing) {
            let subs = existing.subcategories || [];
            if (sName && !subs.includes(sName)) {
                subs.push(sName);
                await updateDoc(doc(db, 'categories', existing.id), { subcategories: subs });
                alert(`✅ ንዑስ ምድብ '${sName}' ወደ '${existing.name}' ተጨምሯል።`);
            } else { alert('⚠️ ይህ ምድብ አስቀድሞ አለ።'); }
        } else {
            await addDoc(collection(db, 'categories'), { name: cName, subcategories: sName ? [sName] : [], pharmacyId: currentUserPharmacyId });
            alert(`✅ ምድብ '${cName}' ተፈጥሯል።`);
        }
        document.getElementById('newCat').value = ''; document.getElementById('newSubCatDirect').value = '';
        logActivity(`added category ${cName}`);
        await loadCategories();
    } catch (e) { alert('Error: ' + e.message); }
};

function renderCategoryList() {
    const tbody = document.getElementById('catTableBody'); if(!tbody) return;
    tbody.innerHTML = '';
    const rppEl = document.getElementById('catRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(allCategories.length / rpp) || 1;
    if (catPage > totalPages) catPage = totalPages;
    const start = (catPage - 1) * rpp;
    const paged = allCategories.slice(start, start + rpp);
    paged.forEach(c => {
        const subHtml = (c.subcategories || []).map(s => `<span style="background:var(--bg); padding:2px 6px; border-radius:4px; font-size:11px; margin-right:4px; display:inline-block; margin-bottom:2px; border:1px solid var(--border);">${s}</span>`).join('');
        tbody.innerHTML += `<tr><td><strong>${c.name}</strong></td><td>${subHtml || '<span style="color:var(--text-muted); font-size:11px;">None</span>'}</td><td><button class="action-btn btn-delete" onclick="deleteCategory('${c.id}')">🗑️ Delete</button></td></tr>`;
    });
    const pageInfo = document.getElementById('catPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${catPage} of ${totalPages} (${allCategories.length} items)`;
    const btnPrev = document.getElementById('btnPrevCat');
    const btnNext = document.getElementById('btnNextCat');
    if (btnPrev) btnPrev.disabled = catPage === 1;
    if (btnNext) btnNext.disabled = catPage === totalPages;
}

window.changeCatPage = function(dir) { catPage += dir; renderCategoryList(); };
window.deleteCategory = async function(id) { if (!confirm('⚠️ ይህን ምድብ ማጥፋት ትፈልጋለህ?')) return; await deleteDoc(doc(db, 'categories', id)); await loadCategories(); };

async function loadExpCategories() {
    try {
        allExpCategories = [];
        const snap = await getDocs(query(collection(db, 'expenseCategories'), where('pharmacyId', '==', currentUserPharmacyId)));
        const sel1 = document.getElementById('expCat');
        const sel2 = document.getElementById('fixCat');
        const filterCat = document.getElementById('listFilterCategory');
        const curFilterCat = filterCat ? filterCat.value : 'all';

        if(sel1) sel1.innerHTML = '';
        if(sel2) sel2.innerHTML = '';
        if(filterCat) filterCat.innerHTML = '<option value="all">All Categories</option>';

        snap.forEach(doc => {
            const d = doc.data();
            allExpCategories.push({ id: doc.id, ...d });
            if(sel1) sel1.innerHTML += `<option value="${d.name}">${d.name}</option>`;
            if(sel2) sel2.innerHTML += `<option value="${d.name}">${d.name}</option>`;
            if(filterCat) filterCat.innerHTML += `<option value="${d.name}">${d.name}</option>`;
        });
        if (filterCat && curFilterCat) filterCat.value = curFilterCat;
        renderExpCategories();
    } catch (e) { console.error(e); }
}

function renderExpCategories() {
    const disp = document.getElementById('expCatListDisplay'); if(!disp) return;
    disp.innerHTML = '';
    allExpCategories.forEach(c => {
        disp.innerHTML += `<div style="display:inline-flex; align-items:center; gap:6px; background:var(--card-bg); padding:6px 12px; border-radius:20px; margin:4px; border:1px solid var(--border); font-size:13px;"><span>${c.name}</span><button style="border:none; background:none; color:#ef4444; cursor:pointer; font-weight:bold;" onclick="deleteExpCategory('${c.id}')">×</button></div>`;
    });
}

window.addExpCategory = async function() {
    const name = document.getElementById('newExpCat').value.trim(); if (!name) return;
    await addDoc(collection(db, 'expenseCategories'), { name, pharmacyId: currentUserPharmacyId });
    document.getElementById('newExpCat').value = '';
    logActivity(`added expense category ${name}`);
    await loadExpCategories();
};

window.deleteExpCategory = async function(id) { if (!confirm('⚠️ ማጥፋት ትፈልጋለህ?')) return; await deleteDoc(doc(db, 'expenseCategories', id)); await loadExpCategories(); };

async function loadBranches() {
    try {
        allBranches = [];
        const snap = await getDocs(query(collection(db, 'branches'), where('pharmacyId', '==', currentUserPharmacyId)));

        const prevVals = {};
        const selectIds = [
            'medBranch', 'sellBranch', 'expBranch', 'quickBranch', 'dailyReportBranch',
            'monthlyReportBranch', 'filterBranchInv', 'dashBranchFilter', 'repBranchFilter',
            'filterBranchSalesHistory', 'fixBranch', 'filterBranchAlert', 'adjustBranch',
            'filterBranchCredit', 'creditBranchSelect', 'quickBulkBranch', 'listFilterBranch',
            'transferFromBranch', 'transferToBranch', 'empBranch', 'filterBranchMed'
        ];
        selectIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) prevVals[id] = el.value;
        });

        selectIds.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            if (['medBranch', 'sellBranch', 'expBranch', 'quickBranch', 'fixBranch', 'adjustBranch', 'creditBranchSelect', 'quickBulkBranch', 'transferFromBranch', 'transferToBranch'].includes(id)) {
                el.innerHTML = '';
            } else if (id === 'empBranch') {
                el.innerHTML = '<option value="all">-- Select Branch --</option>';
            } else {
                el.innerHTML = '<option value="all">All Branches</option>';
            }
        });

        snap.forEach(doc => {
            const d = doc.data();
            allBranches.push({ id: doc.id, ...d });
            selectIds.forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.innerHTML += `<option value="${d.name}">${d.name}</option>`;
                }
            });
        });

        if (allBranches.length === 0) {
            ['medBranch', 'sellBranch', 'expBranch', 'quickBranch', 'fixBranch', 'adjustBranch', 'creditBranchSelect', 'quickBulkBranch', 'transferFromBranch', 'transferToBranch'].forEach(id => {
                const el = document.getElementById(id);
                if(el) el.innerHTML += `<option value="Main Branch">Main Branch</option>`;
            });
        }

        selectIds.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            const targetVal = (currentUserBranch && currentUserBranch !== 'all' && id !== 'empBranch')
                ? currentUserBranch
                : (prevVals[id] || null);
            if (targetVal && Array.from(el.options).some(opt => opt.value === targetVal)) {
                el.value = targetVal;
            }
        });

        renderBranches();
        translateSelectOptions(window.currentLang || 'am');
    } catch (e) { console.error(e); }
}

function renderBranches() {
    const disp = document.getElementById('branchListDisplay'); if(!disp) return;
    disp.innerHTML = '';
    allBranches.forEach(b => {
        disp.innerHTML += `<div style="display:inline-flex; align-items:center; gap:6px; background:var(--card-bg); padding:6px 12px; border-radius:20px; margin:4px; border:1px solid var(--border); font-size:13px;"><span>${b.name}</span><button style="border:none; background:none; color:#ef4444; cursor:pointer; font-weight:bold;" onclick="deleteBranch('${b.id}')">×</button></div>`;
    });
}

window.addBranch = async function() {
    if (window.currentUserPlan === 'basic') { showProPlanModal(); return; }
    const name = document.getElementById('newBranch').value.trim(); if (!name) return;
    await addDoc(collection(db, 'branches'), { name, pharmacyId: currentUserPharmacyId });
    document.getElementById('newBranch').value = '';
    logActivity(`added branch ${name}`);
    await loadBranches();
};

window.deleteBranch = async function(id) { if (!confirm('⚠️ ማጥፋት ትፈልጋለህ?')) return; await deleteDoc(doc(db, 'branches', id)); await loadBranches(); };

async function loadCustomers() {
    try {
        allCustomers = [];
        const snap = await getDocs(query(collection(db, 'customers'), where('pharmacyId', '==', currentUserPharmacyId)));
        const sel = document.getElementById('creditCustomerSelect');
        const datalist = document.getElementById('saleCustomerList');
        if(sel) sel.innerHTML = '<option value="">-- Select Customer --</option>';
        if(datalist) datalist.innerHTML = '';
        snap.forEach(doc => {
            const d = doc.data();
            allCustomers.push({ id: doc.id, ...d });
            if(sel) sel.innerHTML += `<option value="${d.name}">${d.name}</option>`;
            if(datalist) datalist.innerHTML += `<option value="${d.name}">`;
        });
        renderCustomers();
    } catch (e) { console.error(e); }
}

function renderCustomers() {
    const disp = document.getElementById('customerListDisplay'); if(!disp) return;
    disp.innerHTML = '';
    allCustomers.forEach(c => {
        disp.innerHTML += `<div style="display:inline-flex; align-items:center; gap:6px; background:var(--card-bg); padding:6px 12px; border-radius:20px; margin:4px; border:1px solid var(--border); font-size:13px;"><span>${c.name}</span><button style="border:none; background:none; color:#ef4444; cursor:pointer; font-weight:bold;" onclick="deleteCustomer('${c.id}')">×</button></div>`;
    });
}

window.addCustomer = async function() {
    const name = document.getElementById('newCustomer').value.trim(); if (!name) return;
    await addDoc(collection(db, 'customers'), { name, pharmacyId: currentUserPharmacyId });
    document.getElementById('newCustomer').value = '';
    logActivity(`added customer ${name}`);
    await loadCustomers();
};

window.deleteCustomer = async function(id) { if (!confirm('⚠️ ማጥፋት ትፈልጋለህ?')) return; await deleteDoc(doc(db, 'customers', id)); await loadCustomers(); };

window.addMedicine = async function() {
    const type = document.getElementById('medType').value;
    const branch = document.getElementById('medBranch').value;
    const category = document.getElementById('medCategory').value.trim();
    const subcategory = document.getElementById('medSubcategory').value.trim() || '-';
    const name = document.getElementById('medName').value.trim();
    const barcode = document.getElementById('medBarcode').value.trim();
    const batchRaw = document.getElementById('medBatch').value.trim();
    const expiryRaw = document.getElementById('medExpiry').value;
    const supplierRaw = document.getElementById('medSupplier').value.trim();

    if (!name || !category) { alert('⚠️ ዕቃ ስም እና ምድብ ሙላ።'); return; }
    if (type === 'medicine') {
        if (!batchRaw || !expiryRaw || !supplierRaw) { alert('⚠️ ለመድኃኒት Batch፣ Expiry Date እና Supplier መሞላት አለባቸው።'); return; }
    }
    const batch = batchRaw || '-';
    const expiry = expiryRaw || '-';
    const supplier = supplierRaw || '-';

    const cost = parseFloat(document.getElementById('medCost').value) || 0;
    const price = parseFloat(document.getElementById('medPrice').value) || 0;
    const qty = parseInt(document.getElementById('medQty').value) || 0;

    try {
        const existingMed = allMedicines.find(m =>
            normStr(m.name) === normStr(name) &&
            normStr(m.batch) === normStr(batch) &&
            normStr(m.branch) === normStr(branch) &&
            normStr(m.type || 'medicine') === normStr(type)
        );
        if (existingMed) {
            const newQty = (existingMed.quantity || 0) + qty;
            await updateDoc(doc(db, 'medicines', existingMed.id), {
                quantity: newQty,
                cost: cost || existingMed.cost,
                price: price || existingMed.price,
                barcode: barcode || existingMed.barcode || ''
            });
            alert(`✅ '${name}' (Batch: ${batch}) ክምችት ላይ ተደምሯል! አዲስ ብዛት: ${newQty}`);
        } else {
            await addDoc(collection(db, 'medicines'), {
                type, branch, category, subcategory, name, barcode, batch, expiry, supplier, cost, price, quantity: qty, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp()
            });
            alert(`✅ '${name}' ተመዝግቧል!`);
        }
        await addDoc(collection(db, 'purchases'), {
            type, branch, category, subcategory, name, batch, expiry, supplier, cost, price, quantity: qty, pharmacyId: currentUserPharmacyId, date: new Date().toISOString().split('T')[0], createdAt: serverTimestamp()
        });
        logActivity(`added/restocked ${qty}x ${name}`);
        document.getElementById('medName').value = ''; document.getElementById('medBarcode').value = '';
        document.getElementById('medBatch').value = ''; document.getElementById('medExpiry').value = ''; document.getElementById('medSupplier').value = '';
        document.getElementById('medCost').value = ''; document.getElementById('medPrice').value = ''; document.getElementById('medQty').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

window.importCSV = function() {
    const fileInput = document.getElementById('csvFileInput');
    const file = fileInput.files[0]; if (!file) { alert('⚠️ CSV ፋይል ምረጥ።'); return; }
    const reader = new FileReader();
    reader.onload = async function(e) {
        const lines = e.target.result.split('\n'); let count = 0;
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
            if (cols.length >= 11 && cols[4]) {
                await addDoc(collection(db, 'medicines'), {
                    branch: cols[0] || 'Main Branch', type: normStr(cols[1]) || 'medicine', category: cols[2] || 'General',
                    subcategory: cols[3] || '-', name: cols[4], batch: cols[5] || '-', expiry: cols[6] || '-',
                    supplier: cols[7] || '-', cost: parseFloat(cols[8]) || 0, price: parseFloat(cols[9]) || 0,
                    quantity: parseInt(cols[10]) || 0, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp()
                });
                count++;
            }
        }
        alert(`✅ ${count} መድኃኒቶች በCSV ተጭነዋል።`);
        logActivity(`imported ${count} medicines via CSV`);
        fileInput.value = '';
    };
    reader.readAsText(file);
};

function renderMedList() {
    const tbody = document.getElementById('medTableBody'); if(!tbody) return;
    tbody.innerHTML = '';
    const q = normStr(document.getElementById('searchMedList')?.value);
    const filterType = normStr(document.getElementById('filterTypeMed')?.value || 'all');
    const filterBranch = normStr(document.getElementById('filterBranchMed')?.value || 'all');

    let filtered = allMedicines.filter(m =>
        (normStr(m.name).includes(q) || normStr(m.batch).includes(q) || normStr(m.barcode).includes(q)) &&
        (filterType === 'all' || normStr(m.type || 'medicine') === filterType) &&
        (filterBranch === 'all' || normStr(m.branch) === filterBranch)
    );

    const rppEl = document.getElementById('medRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(filtered.length / rpp) || 1;
    if (medPage > totalPages) medPage = totalPages;
    const start = (medPage - 1) * rpp;
    const paged = filtered.slice(start, start + rpp);

    paged.forEach(m => {
        const expStatus = (m.expiry && m.expiry !== '-') ? m.expiry : '-';
        tbody.innerHTML += `<tr>
            <td>${m.branch || '-'}</td>
            <td><span style="text-transform:capitalize; font-size:11px; padding:2px 6px; background:var(--bg); border:1px solid var(--border); border-radius:4px;">${(m.type || 'medicine').replace(/_/g, ' ')}</span></td>
            <td>${m.category || '-'}</td>
            <td>${m.subcategory || '-'}</td>
            <td><strong>${m.name}</strong></td>
            <td>${m.batch || '-'}</td>
            <td>${expStatus}</td>
            <td>${m.supplier || '-'}</td>
            <td>${formatMoney(m.cost)}</td>
            <td><strong>${formatMoney(m.price)}</strong></td>
            <td><span style="font-weight:bold; color:${m.quantity <= lowStockThreshold ? '#ef4444' : '#10b981'};">${formatNum(m.quantity)}</span></td>
            <td>
                <button class="action-btn btn-edit" onclick="quickEditMed('${m.id}')">✏️</button>
                <button class="action-btn btn-delete" onclick="deleteMed('${m.id}')">🗑️</button>
            </td>
        </tr>`;
    });

    const pageInfo = document.getElementById('medPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${medPage} of ${totalPages} (${filtered.length} items)`;
    const btnPrev = document.getElementById('btnPrevMed');
    const btnNext = document.getElementById('btnNextMed');
    if (btnPrev) btnPrev.disabled = medPage === 1;
    if (btnNext) btnNext.disabled = medPage === totalPages;
}

window.changeMedPage = function(dir) { medPage += dir; renderMedList(); };

window.deleteMed = async function(id) {
    if (!confirm('⚠️ ይህን መድኃኒት ማጥፋት ትፈልጋለህ?')) return;
    await deleteDoc(doc(db, 'medicines', id));
    logActivity(`deleted a medicine`);
};

window.quickEditMed = async function(id) {
    const med = allMedicines.find(m => m.id === id);
    if (!med) return;
    const newPrice = prompt(`አዲስ የሽያጭ ዋጋ ለ ${med.name} (አሁን: ${med.price}):`, med.price);
    if (newPrice === null) return;
    const newQty = prompt(`አዲስ ብዛት ለ ${med.name} (አሁን: ${med.quantity}):`, med.quantity);
    if (newQty === null) return;
    try {
        await updateDoc(doc(db, 'medicines', id), {
            price: parseFloat(newPrice) || med.price,
            quantity: parseInt(newQty) || med.quantity
        });
        logActivity(`updated price/qty for ${med.name}`);
        alert('✅ ተሻሽሏል!');
    } catch (e) { alert('Error: ' + e.message); }
};

function calculateStockReport() {
    let totalPurQty = 0, totalPurVal = 0, totalSoldQty = 0, totalRemQty = 0, totalInvVal = 0;
    allMedicines.forEach(m => {
        totalPurQty += (m.quantity || 0);
        totalPurVal += (m.quantity || 0) * (m.cost || 0);
        totalRemQty += (m.quantity || 0);
        totalInvVal += (m.quantity || 0) * (m.cost || 0);
    });
    allSales.forEach(s => {
        if (s.items && Array.isArray(s.items)) {
            s.items.forEach(item => { totalSoldQty += (item.qty || 0); });
        }
    });
    const elPurQty = document.getElementById('totalPurchasedQty'); if(elPurQty) elPurQty.innerText = formatNum(totalPurQty);
    const elPurVal = document.getElementById('totalPurchasedValue'); if(elPurVal) elPurVal.innerText = formatMoney(totalPurVal);
    const elSoldQty = document.getElementById('totalSoldQty'); if(elSoldQty) elSoldQty.innerText = formatNum(totalSoldQty);
    const elRemQty = document.getElementById('totalRemainingQty'); if(elRemQty) elRemQty.innerText = formatNum(totalRemQty);
    const elInvVal = document.getElementById('invTotalValue'); if(elInvVal) elInvVal.innerText = formatMoney(totalInvVal);
}

function loadInventory() {
    const listEl = document.getElementById('inventoryList'); if(!listEl) return;
    const filterCatEl = document.getElementById('filterCategoryInv');
    if (filterCatEl && allCategories.length > 0) {
        const curCat = filterCatEl.value;
        filterCatEl.innerHTML = '<option value="all">All Categories</option>';
        allCategories.forEach(c => { filterCatEl.innerHTML += `<option value="${c.name}">${c.name}</option>`; });
        if (curCat && Array.from(filterCatEl.options).some(o => o.value === curCat)) filterCatEl.value = curCat;
    }

    const q = normStr(document.getElementById('searchInventory')?.value);
    const filterType = normStr(document.getElementById('filterTypeInv')?.value || 'all');
    const filterCategory = normStr(document.getElementById('filterCategoryInv')?.value || 'all');
    const filterBranch = normStr(document.getElementById('filterBranchInv')?.value || 'all');

    let filtered = allMedicines.filter(m =>
        (normStr(m.name).includes(q) || normStr(m.batch).includes(q) || normStr(m.barcode).includes(q)) &&
        (filterType === 'all' || normStr(m.type || 'medicine') === filterType) &&
        (filterCategory === 'all' || normStr(m.category) === filterCategory) &&
        (filterBranch === 'all' || normStr(m.branch) === filterBranch)
    );

    const rppEl = document.getElementById('invRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(filtered.length / rpp) || 1;
    if (invPage > totalPages) invPage = totalPages;
    const start = (invPage - 1) * rpp;
    const paged = filtered.slice(start, start + rpp);

    let html = `<table class="data-table"><thead><tr><th>Branch</th><th>Item Name</th><th>Batch</th><th>Category</th><th>Cost</th><th>Price</th><th>Qty</th><th>Total Cost Val</th></tr></thead><tbody>`;
    paged.forEach(m => {
        const totalCostVal = (m.quantity || 0) * (m.cost || 0);
        html += `<tr><td>${m.branch || '-'}</td><td><strong>${m.name}</strong></td><td>${m.batch || '-'}</td><td>${m.category || '-'}</td><td>${formatMoney(m.cost)}</td><td>${formatMoney(m.price)}</td><td><span style="font-weight:bold; color:${m.quantity <= lowStockThreshold ? '#ef4444' : '#10b981'};">${formatNum(m.quantity)}</span></td><td>${formatMoney(totalCostVal)}</td></tr>`;
    });
    html += `</tbody></table>`;
    listEl.innerHTML = html;

    const pageInfo = document.getElementById('invPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${invPage} of ${totalPages} (${filtered.length} items)`;
    const btnPrev = document.getElementById('btnPrevInv');
    const btnNext = document.getElementById('btnNextInv');
    if (btnPrev) btnPrev.disabled = invPage === 1;
    if (btnNext) btnNext.disabled = invPage === totalPages;

    // Expiry & Low stock alerts
    const expEl = document.getElementById('expiryListDisplay');
    const lowEl = document.getElementById('lowStockListDisplay');
    if (expEl && lowEl) {
        const qAlert = normStr(document.getElementById('searchExpiry')?.value);
        const branchAlert = normStr(document.getElementById('filterBranchAlert')?.value || 'all');
        const today = new Date();
        const in30Days = new Date();
        in30Days.setDate(today.getDate() + 30);

        const alertMeds = allMedicines.filter(m =>
            (normStr(m.name).includes(qAlert) || normStr(m.batch).includes(qAlert)) &&
            (branchAlert === 'all' || normStr(m.branch) === branchAlert)
        );

        const expList = alertMeds.filter(m => {
            if (!m.expiry || m.expiry === '-') return false;
            const d = new Date(m.expiry);
            return !isNaN(d) && d <= in30Days;
        });

        const lowList = alertMeds.filter(m => (m.quantity || 0) <= lowStockThreshold);

        const eTotalPages = Math.ceil(expList.length / 5) || 1;
        if (expPage > eTotalPages) expPage = eTotalPages;
        const ePaged = expList.slice((expPage - 1) * 5, expPage * 5);
        expEl.innerHTML = ePaged.length
            ? ePaged.map(m => `<div style="padding:10px; border:1px solid var(--border); border-radius:8px; margin-bottom:8px; background:var(--bg);"><b>${m.name}</b> (${m.batch || '-'})<br><small style="color:#f59e0b; font-weight:bold;">Exp: ${m.expiry} | Branch: ${m.branch || '-'}</small></div>`).join('')
            : '<p style="font-size:12px; color:var(--text-muted);">No expiring items found.</p>';

        const expInfo = document.getElementById('expPageInfo');
        if (expInfo) expInfo.innerText = `Page ${expPage} of ${eTotalPages}`;
        if (document.getElementById('btnPrevExp')) document.getElementById('btnPrevExp').disabled = expPage === 1;
        if (document.getElementById('btnNextExp')) document.getElementById('btnNextExp').disabled = expPage === eTotalPages;

        const lTotalPages = Math.ceil(lowList.length / 5) || 1;
        if (lowPage > lTotalPages) lowPage = lTotalPages;
        const lPaged = lowList.slice((lowPage - 1) * 5, lowPage * 5);
        lowEl.innerHTML = lPaged.length
            ? lPaged.map(m => `<div style="padding:10px; border:1px solid var(--border); border-radius:8px; margin-bottom:8px; background:var(--bg);"><b>${m.name}</b> (${m.batch || '-'})<br><small style="color:#ef4444; font-weight:bold;">Qty: ${m.quantity} | Branch: ${m.branch || '-'}</small></div>`).join('')
            : '<p style="font-size:12px; color:var(--text-muted);">No low stock items found.</p>';

        const lowInfo = document.getElementById('lowPageInfo');
        if (lowInfo) lowInfo.innerText = `Page ${lowPage} of ${lTotalPages}`;
        if (document.getElementById('btnPrevLow')) document.getElementById('btnPrevLow').disabled = lowPage === 1;
        if (document.getElementById('btnNextLow')) document.getElementById('btnNextLow').disabled = lowPage === lTotalPages;
    }

    calculateStockReport();
    populateAdjustMedSelect();
}

window.changeInvPage = function(dir) { invPage += dir; loadInventory(); };
window.changeExpPage = function(dir) { expPage += dir; loadInventory(); };
window.changeLowPage = function(dir) { lowPage += dir; loadInventory(); };

window.populateAdjustMedSelect = function() {
    const sel = document.getElementById('adjustMedId'); if(!sel) return;
    const branch = normStr(document.getElementById('adjustBranch')?.value);
    const search = normStr(document.getElementById('adjustSearchInput')?.value);
    sel.innerHTML = '';
    allMedicines.forEach(m => {
        if ((!branch || branch === 'all' || normStr(m.branch) === branch) && (!search || normStr(m.name).includes(search) || normStr(m.batch).includes(search))) {
            sel.innerHTML += `<option value="${m.id}">${m.name} (Batch: ${m.batch}) [Qty: ${m.quantity}, Price: ${m.price}]</option>`;
        }
    });
};

window.adjustStock = async function() {
    const medId = document.getElementById('adjustMedId').value;
    const newQtyInput = document.getElementById('adjustQty').value;
    const newPriceInput = document.getElementById('adjustPrice').value;
    const reason = document.getElementById('adjustReason').value.trim();

    if (!medId) { alert('⚠️ እቃ ምረጥ።'); return; }
    if (!newQtyInput && !newPriceInput) { alert('⚠️ አዲስ ብዛት ወይም አዲስ ዋጋ አስገባ።'); return; }

    try {
        const med = allMedicines.find(m => m.id === medId);
        if (!med) return;

        let updateData = {};
        if (newQtyInput) {
            const qty = parseInt(newQtyInput);
            if (isNaN(qty) || qty < 0) { alert('⚠️ ብዛት ትክክለኛ መሆን አለበት።'); return; }
            updateData.quantity = qty;
        }
        if (newPriceInput) {
            const price = parseFloat(newPriceInput);
            if (isNaN(price) || price < 0) { alert('⚠️ ዋጋ ትክክለኛ መሆን አለበት።'); return; }
            updateData.price = price;
        }

        await updateDoc(doc(db, 'medicines', medId), updateData);
        logActivity(`adjusted ${med.name}: ${JSON.stringify(updateData)} (${reason})`);
        alert('✅ ክምችት/ዋጋ በተሳካ ሁኔታ ተስተካክሏል!');
        document.getElementById('adjustQty').value = '';
        document.getElementById('adjustPrice').value = '';
        document.getElementById('adjustReason').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

window.populateTransferMedSelect = function() {
    const sel = document.getElementById('transferMedId'); if(!sel) return;
    const fromBranch = normStr(document.getElementById('transferFromBranch')?.value);
    const search = normStr(document.getElementById('transferSearchInput')?.value);
    sel.innerHTML = '';
    allMedicines.forEach(m => {
        if ((m.quantity || 0) > 0 && (!fromBranch || normStr(m.branch) === fromBranch) && (!search || normStr(m.name).includes(search) || normStr(m.batch).includes(search))) {
            sel.innerHTML += `<option value="${m.id}">${m.name} (Batch: ${m.batch}) [Qty: ${m.quantity}]</option>`;
        }
    });
};

window.transferStock = async function() {
    if (window.currentUserPlan === 'basic') { showProPlanModal(); return; }
    const fromBranch = document.getElementById('transferFromBranch').value;
    const toBranch = document.getElementById('transferToBranch').value;
    const medId = document.getElementById('transferMedId').value;
    const qty = parseInt(document.getElementById('transferQty').value);

    if (!fromBranch || !toBranch || fromBranch === toBranch) { alert('⚠️ ከየትኛው ቅርንጫፍ ወደ የትኛው ቅርንጫፍ እንደሚዛወር በትክክል ምረጥ።'); return; }
    if (!medId || !qty || qty <= 0) { alert('⚠️ እቃ እና ትክክለኛ ብዛት አስገባ።'); return; }

    try {
        const med = allMedicines.find(m => m.id === medId);
        if (!med || med.quantity < qty) { alert('⚠️ በቂ ክምችት የለም።'); return; }

        await updateDoc(doc(db, 'medicines', medId), { quantity: increment(-qty) });

        const targetQuery = query(collection(db, 'medicines'), where('pharmacyId', '==', currentUserPharmacyId), where('branch', '==', toBranch), where('name', '==', med.name), where('batch', '==', med.batch));
        const targetSnap = await getDocs(targetQuery);

        if (!targetSnap.empty) {
            await updateDoc(doc(db, 'medicines', targetSnap.docs[0].id), { quantity: increment(qty) });
        } else {
            await addDoc(collection(db, 'medicines'), {
                type: med.type || 'medicine', branch: toBranch, category: med.category, subcategory: med.subcategory || '-',
                name: med.name, barcode: med.barcode || '', batch: med.batch, expiry: med.expiry, supplier: med.supplier,
                cost: med.cost, price: med.price, quantity: qty, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp()
            });
        }
        logActivity(`transferred ${qty}x ${med.name} from ${fromBranch} to ${toBranch}`);
        alert('✅ ክምችት በተሳካ ሁኔታ ተዛውሯል!');
        document.getElementById('transferQty').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

window.renderPurchaseHistory = async function() {
    const listEl = document.getElementById('purchaseHistoryList'); if(!listEl) return;
    listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">⏳ Loading purchase history...</p>';
    try {
        const q = query(collection(db, 'purchases'), where('pharmacyId', '==', currentUserPharmacyId));
        const snap = await getDocs(q);
        let purchases = [];
        snap.forEach(doc => purchases.push({ id: doc.id, ...doc.data() }));
        purchases.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

        const search = normStr(document.getElementById('searchPurchaseHist')?.value);
        if (search) {
            purchases = purchases.filter(p => normStr(p.name).includes(search) || normStr(p.batch).includes(search) || normStr(p.supplier).includes(search));
        }

        const rppEl = document.getElementById('purchaseHistRowsPerPage');
        const rpp = rppEl ? parseInt(rppEl.value) : 10;
        const totalPages = Math.ceil(purchases.length / rpp) || 1;
        if (purchaseHistPage > totalPages) purchaseHistPage = totalPages;
        const start = (purchaseHistPage - 1) * rpp;
        const paged = purchases.slice(start, start + rpp);

        if (paged.length === 0) {
            listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">ምንም የግዢ መዝገብ አልተገኘም።</p>';
            return;
        }

        let html = `<table class="data-table"><thead><tr><th>Date</th><th>Branch</th><th>Item Name</th><th>Batch</th><th>Supplier</th><th>Qty</th><th>Cost</th><th>Total</th></tr></thead><tbody>`;
        paged.forEach(p => {
            html += `<tr><td>${p.date || '-'}</td><td>${p.branch || '-'}</td><td><strong>${p.name}</strong></td><td>${p.batch || '-'}</td><td>${p.supplier || '-'}</td><td>${formatNum(p.quantity)}</td><td>${formatMoney(p.cost)}</td><td><strong>${formatMoney((p.quantity || 0) * (p.cost || 0))}</strong></td></tr>`;
        });
        html += `</tbody></table>`;
        listEl.innerHTML = html;

        const pageInfo = document.getElementById('purchaseHistPageInfo');
        if (pageInfo) pageInfo.innerText = `Page ${purchaseHistPage} of ${totalPages} (${purchases.length} items)`;
        if (document.getElementById('btnPrevPurchaseHist')) document.getElementById('btnPrevPurchaseHist').disabled = purchaseHistPage === 1;
        if (document.getElementById('btnNextPurchaseHist')) document.getElementById('btnNextPurchaseHist').disabled = purchaseHistPage === totalPages;
    } catch (e) { console.error(e); listEl.innerHTML = '<p style="color:red;">Error loading purchases.</p>'; }
};

window.changePurchaseHistPage = function(dir) { purchaseHistPage += dir; renderPurchaseHistory(); };

window.renderAutoReorder = function() {
    const tbody = document.getElementById('reorderTableBody');
    const supFilter = document.getElementById('reorderSupplierFilter');
    if (!tbody || !supFilter) return;

    const lowMeds = allMedicines.filter(m => (m.quantity || 0) <= lowStockThreshold);

    const suppliers = [...new Set(lowMeds.map(m => m.supplier).filter(s => s && s !== '-'))];
    const currentSup = supFilter.value || 'all';
    supFilter.innerHTML = '<option value="all">🏭 All Suppliers</option>';
    suppliers.forEach(s => { supFilter.innerHTML += `<option value="${s}">${s}</option>`; });
    supFilter.value = currentSup;

    let filtered = lowMeds;
    if (currentSup !== 'all') {
        filtered = lowMeds.filter(m => normStr(m.supplier) === normStr(currentSup));
    }

    const rppEl = document.getElementById('reorderRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(filtered.length / rpp) || 1;
    if (reorderPage > totalPages) reorderPage = totalPages;
    const start = (reorderPage - 1) * rpp;
    const paged = filtered.slice(start, start + rpp);

    if (paged.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:var(--text-muted);">✅ ክምችታቸው አናሳ የሆኑ መድኃኒቶች የሉም።</td></tr>`;
        return;
    }

    let html = '';
    paged.forEach(m => {
        const orderQty = Math.max((lowStockThreshold * 2) - (m.quantity || 0), 10);
        html += `<tr>
            <td><strong>${m.name}</strong></td>
            <td>${m.batch || '-'}</td>
            <td>${m.supplier || '-'}</td>
            <td><span style="color:#ef4444; font-weight:bold;">${formatNum(m.quantity)}</span></td>
            <td><input type="number" class="po-order-qty" data-name="${m.name}" data-batch="${m.batch || '-'}" data-supplier="${m.supplier || '-'}" value="${orderQty}" style="width:80px; padding:6px;"></td>
        </tr>`;
    });
    tbody.innerHTML = html;

    const pageInfo = document.getElementById('reorderPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${reorderPage} of ${totalPages} (${filtered.length} items)`;
    if (document.getElementById('btnPrevReorder')) document.getElementById('btnPrevReorder').disabled = reorderPage === 1;
    if (document.getElementById('btnNextReorder')) document.getElementById('btnNextReorder').disabled = reorderPage === totalPages;
    translateSelectOptions(window.currentLang || 'am');
};

window.changeReorderPage = function(dir) { reorderPage += dir; renderAutoReorder(); };

window.downloadPurchaseOrderPDF = function() {
    const phName = document.getElementById('hdrPharmacyName')?.innerText || 'HaniTech Pharmacy';
    const dateStr = new Date().toISOString().split('T')[0];
    const inputs = document.querySelectorAll('.po-order-qty');

    let rowsHtml = '';
    inputs.forEach(inp => {
        const name = inp.dataset.name;
        const batch = inp.dataset.batch;
        const sup = inp.dataset.supplier;
        const qty = inp.value;
        rowsHtml += `<tr><td>${name}</td><td>${batch}</td><td>${sup}</td><td><b>${qty}</b></td></tr>`;
    });

    if (!rowsHtml) { alert('⚠️ ምንም ትዕዛዝ አልተመዘገበም።'); return; }

    const htmlContent = `<html><head><style>body{font-family:sans-serif; padding:20px; color:#111;} h2{margin-bottom:5px;} table{width:100%; border-collapse:collapse; margin-top:20px;} th,td{border:1px solid #ccc; padding:8px; text-align:left; font-size:12px;} th{background:#f4f4f4;}</style></head><body><h2>PURCHASE ORDER (PO)</h2><p><strong>Pharmacy:</strong> ${phName} | <strong>Date:</strong> ${dateStr}</p><table><thead><tr><th>Item Name</th><th>Batch</th><th>Supplier</th><th>Order Qty</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);

    const modal = document.getElementById('pdfDownloadModal');
    const iframe = document.getElementById('pdfIframe');
    const dlLink = document.getElementById('pdfDownloadLink');

    iframe.src = url;
    dlLink.href = url;
    dlLink.download = `PO_${phName.replace(/\s+/g,'_')}_${dateStr}.html`;
    modal.classList.add('open');
};

window.startScanner = function() {
    const modal = document.getElementById('barcodeModal');
    modal.classList.add('open');
    const container = document.getElementById('scannerContainer');
    container.innerHTML = '<video id="scannerVideo" style="width:100%; height:250px; object-fit:cover;"></video>';

    try {
        if (!codeReader) codeReader = new ZXing.BrowserMultiFormatReader();
        codeReader.decodeFromVideoDevice(undefined, 'scannerVideo', (result, err) => {
            if (result) {
                const scannedCode = result.getText();
                document.getElementById('searchSellInput').value = scannedCode;
                posPage = 1;
                renderSellProducts();
                stopScanner();
                modal.classList.remove('open');
                showToast(`✅ Barcode Scanned: ${scannedCode}`);
            }
        });
    } catch (e) { console.error(e); container.innerHTML = '<p style="color:#fff; padding:20px;">Camera error or not supported.</p>'; }
};

window.stopScanner = function() { if (codeReader) { codeReader.reset(); } };

function renderSellProducts() {
    const grid = document.getElementById('sellProductList'); if(!grid) return;
    const catBar = document.getElementById('categoryFilters');
    const branch = normStr(document.getElementById('sellBranch')?.value);
    const search = normStr(document.getElementById('searchSellInput')?.value);

    const branchMeds = allMedicines.filter(m => (m.quantity || 0) > 0 && (!branch || normStr(m.branch) === branch));
    const cats = ['all', ...new Set(branchMeds.map(m => m.category).filter(c => c))];

    if (catBar) {
        catBar.innerHTML = '';
        cats.forEach(c => {
            const activeClass = currentCategoryFilter === c ? 'background:#FFD100; color:#111827; font-weight:700;' : 'background:var(--card-bg); color:var(--text-main); border:1px solid var(--border);';
            const label = c === 'all' ? (window.currentLang === 'am' ? 'ሁሉም' : 'All') : c;
            catBar.innerHTML += `<button onclick="filterSellByCat('${c.replace(/'/g, "\\'")}')" style="padding:6px 14px; border-radius:20px; border:none; cursor:pointer; font-size:12px; white-space:nowrap; ${activeClass}">${label}</button>`;
        });
    }

    let filtered = branchMeds;
    if (currentCategoryFilter !== 'all') filtered = filtered.filter(m => normStr(m.category) === normStr(currentCategoryFilter));
    if (search) filtered = filtered.filter(m => normStr(m.name).includes(search) || normStr(m.barcode).includes(search) || normStr(m.batch).includes(search));

    const rpp = 12;
    const totalPages = Math.ceil(filtered.length / rpp) || 1;
    if (window.posPage > totalPages) window.posPage = totalPages;
    const start = ((window.posPage || 1) - 1) * rpp;
    const paged = filtered.slice(start, start + rpp);

    grid.innerHTML = '';
    if (paged.length === 0) { grid.innerHTML = '<p style="text-align:center; color:var(--text-muted); grid-column:1/-1; padding:40px;">ምንም ምርት አልተገኘም።</p>'; return; }

    paged.forEach(m => {
        grid.innerHTML += `<div class="product-card" onclick="addToCart('${m.id}')"><div><div class="p-name">${m.name}</div><div class="p-meta">Batch: ${m.batch || '-'} | Qty: <b>${m.quantity}</b></div></div><div class="p-price">${formatMoney(m.price)} ETB</div></div>`;
    });

    document.getElementById('posPageInfo').innerText = `Page ${window.posPage || 1} of ${totalPages}`;
    document.getElementById('btnPrevPos').disabled = (window.posPage || 1) === 1;
    document.getElementById('btnNextPos').disabled = (window.posPage || 1) === totalPages;
}

window.changePosPage = function(dir) { window.posPage = (window.posPage || 1) + dir; renderSellProducts(); };
window.filterSellByCat = function(c) { currentCategoryFilter = c; window.posPage = 1; renderSellProducts(); };

window.addToCart = function(medId) {
    const med = allMedicines.find(m => m.id === medId);
    if (!med || med.quantity <= 0) return;

    const existing = cart.find(i => i.medId === medId);
    if (existing) {
        if (existing.qty >= med.quantity) { alert('⚠️ በቂ ክምችት የለም።'); return; }
        existing.qty++;
    } else {
        cart.push({ medId: med.id, name: med.name, price: med.price, qty: 1, maxQty: med.quantity });
    }
    renderCart();
};

window.changeCartQty = function(idx, delta) {
    const item = cart[idx];
    if (!item) return;
    const newQty = item.qty + delta;
    if (newQty <= 0) { cart.splice(idx, 1); }
    else if (newQty > item.maxQty) { alert('⚠️ በቂ ክምችት የለም።'); return; }
    else { item.qty = newQty; }
    renderCart();
};

window.removeCartItem = function(idx) { cart.splice(idx, 1); renderCart(); };
window.clearCart = function() { cart = []; renderCart(); };

function renderCart() {
    const list = document.getElementById('cartList');
    const totalEl = document.getElementById('cartTotal');
    if(!list || !totalEl) return;

    list.innerHTML = '';
    let total = 0;

    if (cart.length === 0) {
        list.innerHTML = '<p style="text-align:center; color:var(--text-muted); margin-top:40px; font-size:13px;">🛒 ጋሪው ባዶ ነው።</p>';
    } else {
        cart.forEach((item, idx) => {
            const sub = item.price * item.qty;
            total += sub;
            list.innerHTML += `<div class="cart-item"><div class="ci-info"><div class="ci-name">${item.name}</div><div class="ci-price">${formatMoney(item.price)} x ${item.qty}</div></div><div class="ci-qty"><button onclick="changeCartQty(${idx}, -1)">-</button><span>${item.qty}</span><button onclick="changeCartQty(${idx}, 1)">+</button></div><div class="ci-total">${formatMoney(sub)}</div><span class="ci-del" onclick="removeCartItem(${idx})">×</span></div>`;
        });
    }
    totalEl.innerText = `${formatMoney(total)} ETB`;
}

window.toggleCreditFields = function() {
    const method = document.getElementById('sellPaymentMethod').value;
    document.getElementById('creditFields').style.display = method === 'credit' ? 'block' : 'none';
};

window.completeSale = async function(event) {
    if (cart.length === 0) { alert('⚠️ ጋሪው ባዶ ነው።'); return; }
    const btn = event.currentTarget;
    btn.disabled = true;
    btn.innerText = '⏳ በማስቀመጥ ላይ...';

    try {
        const date = document.getElementById('sellDate').value || new Date().toISOString().split('T')[0];
        const branch = document.getElementById('sellBranch').value;
        const method = document.getElementById('sellPaymentMethod').value;
        const receipt = document.getElementById('sellReceipt').value.trim();

        let totalAmount = 0;
        let totalCost = 0;
        const itemsForDb = cart.map(item => {
            const mObj = allMedicines.find(m => m.id === item.medId);
            const costPrice = mObj ? (mObj.cost || 0) : 0;
            totalAmount += item.price * item.qty;
            totalCost += costPrice * item.qty;
            return { medId: item.medId, name: item.name, qty: item.qty, price: item.price, cost: costPrice, type: mObj ? mObj.type : 'medicine' };
        });

        let creditCustomer = null, paidAmount = totalAmount;
        if (method === 'credit') {
            creditCustomer = document.getElementById('sellCreditCustomer').value.trim();
            if (!creditCustomer) { alert('⚠️ የተበዳሪውን ስም አስገባ።'); btn.disabled = false; btn.innerText = '💸 Complete Sale'; return; }
            paidAmount = parseFloat(document.getElementById('sellCreditPaid').value) || 0;

            const existingCust = allCustomers.find(c => normStr(c.name) === normStr(creditCustomer));
            if (!existingCust) {
                await addDoc(collection(db, 'customers'), { name: creditCustomer, pharmacyId: currentUserPharmacyId });
                await loadCustomers();
            }
        }

        const saleRef = await addDoc(collection(db, 'sales'), {
            type: 'detail', date, branch, paymentMethod: method, receipt, items: itemsForDb,
            totalAmount, totalCost, paidAmount, creditCustomer,
            pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp(), userEmail: document.getElementById('hdrUserEmail').innerText
        });

        const batch = writeBatch(db);
        for (const item of cart) {
            const medRef = doc(db, 'medicines', item.medId);
            batch.update(medRef, { quantity: increment(-item.qty) });
        }
        await batch.commit();

        logActivity(`completed detail sale of ${formatMoney(totalAmount)} ETB`);
        openReceiptModal(saleRef.id, itemsForDb, totalAmount, date, branch, method, receipt, creditCustomer, paidAmount);

        clearCart();
        document.getElementById('sellCreditCustomer').value = '';
        document.getElementById('sellCreditPaid').value = '';
        document.getElementById('sellReceipt').value = '';
    } catch (e) { alert('Error: ' + e.message); }
    finally { btn.disabled = false; btn.innerText = '💸 Complete Sale'; }
};

function openReceiptModal(saleId, items, totalAmount, date, branch, method, receipt, creditCustomer, paidAmount) {
    const phName = document.getElementById('hdrPharmacyName')?.innerText || 'HaniTech Pharmacy';
    let itemsHtml = items.map(i => `<tr><td>${i.name}</td><td>${i.qty}</td><td>${formatMoney(i.price)}</td><td>${formatMoney(i.qty * i.price)}</td></tr>`).join('');
    let creditHtml = method === 'credit' ? `<p><b>Customer:</b> ${creditCustomer}<br><b>Paid:</b> ${formatMoney(paidAmount)}<br><b>Balance:</b> <span style="color:red;">${formatMoney(totalAmount - paidAmount)}</span></p>` : '';

    document.getElementById('printableReceipt').innerHTML = `
        <div style="text-align:center; border-bottom:1px dashed #000; padding-bottom:10px; margin-bottom:10px;">
            <h2 style="margin:0; font-size:18px;">${phName}</h2>
            <p style="margin:2px 0; font-size:11px;">Date: ${date} | Branch: ${branch}</p>
            <p style="margin:2px 0; font-size:11px;">Payment: ${method.toUpperCase()} | Receipt: ${receipt || saleId.slice(0,8)}</p>
        </div>
        <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:10px;">
            <thead><tr style="border-bottom:1px solid #000;"><th style="text-align:left;">Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
            <tbody>${itemsHtml}</tbody>
        </table>
        <div style="border-top:1px dashed #000; padding-top:10px; text-align:right; font-size:14px;">
            <strong>Total: ${formatMoney(totalAmount)} ETB</strong>
        </div>
        ${creditHtml}
    `;
    document.getElementById('receiptModal').classList.add('open');
}

window.addQuickSale = async function() {
    const type = document.getElementById('quickType').value;
    const branch = document.getElementById('quickBranch').value;
    const date = document.getElementById('quickDate').value || new Date().toISOString().split('T')[0];
    const amount = parseFloat(document.getElementById('quickAmount').value);

    if (!amount || amount <= 0) { alert('⚠️ ገንዘብ አስገባ።'); return; }
    try {
        await addDoc(collection(db, 'quickSales'), { type, branch, date, totalAmount: amount, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp() });
        logActivity(`added quick sale of ${formatMoney(amount)} ETB`);
        alert('✅ ፈጣን ሽያጭ ተመዝግቧል!');
        document.getElementById('quickAmount').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

window.addBulkRow = function() {
    const list = document.getElementById('bulkEntryRows');
    const rowId = Date.now();
    const row = document.createElement('div');
    row.style = 'display:grid; grid-template-columns:2fr 1fr 1fr auto; gap:8px; margin-bottom:8px; align-items:center;';
    row.id = `bulkRow_${rowId}`;
    row.innerHTML = `
        <input list="bulkMedList" placeholder="Item Name..." class="b-name" style="padding:8px;">
        <input type="number" placeholder="Qty" class="b-qty" style="padding:8px;">
        <input type="number" placeholder="Price" class="b-price" style="padding:8px;">
        <button onclick="document.getElementById('bulkRow_${rowId}').remove()" style="background:#ef4444; color:#fff; border:none; border-radius:6px; padding:8px; cursor:pointer;">×</button>
    `;
    list.appendChild(row);
    populateBulkDatalist();
};

function populateBulkDatalist() {
    const dl = document.getElementById('bulkMedList'); if(!dl) return;
    dl.innerHTML = '';
    allMedicines.forEach(m => { dl.innerHTML += `<option value="${m.name}">`; });
}

window.saveBulkSales = async function() {
    const branch = document.getElementById('quickBulkBranch').value;
    const date = document.getElementById('quickBulkDate').value || new Date().toISOString().split('T')[0];
    const rows = document.querySelectorAll('#bulkEntryRows > div');
    if (rows.length === 0) return;

    try {
        let totalSum = 0;
        let itemsArr = [];
        rows.forEach(r => {
            const name = r.querySelector('.b-name').value.trim();
            const qty = parseInt(r.querySelector('.b-qty').value) || 0;
            const price = parseFloat(r.querySelector('.b-price').value) || 0;
            if (name && qty > 0 && price > 0) {
                itemsArr.push({ name, qty, price });
                totalSum += qty * price;
            }
        });
        if (totalSum === 0) { alert('⚠️ እባክህ ትክክለኛ መረጃ ሙላ።'); return; }

        await addDoc(collection(db, 'quickSales'), { type: 'bulk', branch, date, items: itemsArr, totalAmount: totalSum, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp() });
        logActivity(`saved bulk sales totaling ${formatMoney(totalSum)} ETB`);
        alert(`✅ በጅምላ ሽያጭ ${formatMoney(totalSum)} ETB ተመዝግቧል!`);
        document.getElementById('bulkEntryRows').innerHTML = '';
    } catch (e) { alert('Error: ' + e.message); }
};

function renderSalesHistory() {
    const listEl = document.getElementById('salesHistoryList'); if(!listEl) return;
    const filterType = document.getElementById('filterSalesHistory')?.value || 'all';
    const filterBranch = normStr(document.getElementById('filterBranchSalesHistory')?.value || 'all');
    const startDate = document.getElementById('filterStartDate')?.value;
    const endDate = document.getElementById('filterEndDate')?.value;

    let combined = [];
    if (filterType === 'all' || filterType === 'detail') {
        allSales.forEach(s => combined.push({ ...s, recordType: 'detail' }));
    }
    if (filterType === 'all' || filterType === 'quick') {
        allQuickSales.forEach(q => combined.push({ ...q, recordType: 'quick' }));
    }

    combined = combined.filter(item => {
        if (filterBranch !== 'all' && normStr(item.branch) !== filterBranch) return false;
        if (startDate && item.date < startDate) return false;
        if (endDate && item.date > endDate) return false;
        return true;
    });

    combined.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    const rppEl = document.getElementById('salesHistRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(combined.length / rpp) || 1;
    if (salesHistPage > totalPages) salesHistPage = totalPages;
    const start = (salesHistPage - 1) * rpp;
    const paged = combined.slice(start, start + rpp);

    let html = `<table class="data-table"><thead><tr><th>Date</th><th>Branch</th><th>Type</th><th>Details</th><th>Payment</th><th>Total</th><th>Action</th></tr></thead><tbody>`;
    if (paged.length === 0) {
        html += `<tr><td colspan="7" style="text-align:center; padding:20px; color:var(--text-muted);">ምንም የሽያጭ ታሪክ አልተገኘም።</td></tr>`;
    } else {
        paged.forEach(item => {
            const isDetail = item.recordType === 'detail';
            const typeBadge = isDetail ? '<span style="background:rgba(255, 209, 0, 0.25); color:#111827; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:bold;">🛒 Detail</span>' : '<span style="background:rgba(59, 130, 246, 0.15); color:#3b82f6; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:bold;">⚡ Quick</span>';
            let detailsStr = isDetail ? (item.items || []).map(i => `${i.name} (${i.qty})`).join(', ') : (item.items ? item.items.map(i => `${i.name} (${i.qty})`).join(', ') : (item.type || 'Quick Sale'));
            if (detailsStr.length > 50) detailsStr = detailsStr.substring(0, 50) + '...';

            html += `<tr>
                <td>${item.date}</td>
                <td>${item.branch || '-'}</td>
                <td>${typeBadge}</td>
                <td>${detailsStr}</td>
                <td style="text-transform:capitalize;">${item.paymentMethod || 'cash'}</td>
                <td><strong>${formatMoney(item.totalAmount)} ETB</strong></td>
                <td><button class="action-btn btn-delete" onclick="deleteSaleRecord('${item.id}', '${item.recordType}')">🗑️</button></td>
            </tr>`;
        });
    }
    html += `</tbody></table>`;
    listEl.innerHTML = html;

    const pageInfo = document.getElementById('salesHistPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${salesHistPage} of ${totalPages} (${combined.length} items)`;
    const btnPrev = document.getElementById('btnPrevSalesHist');
    const btnNext = document.getElementById('btnNextSalesHist');
    if (btnPrev) btnPrev.disabled = salesHistPage === 1;
    if (btnNext) btnNext.disabled = salesHistPage === totalPages;
}

window.changeSalesHistPage = function(dir) { salesHistPage += dir; renderSalesHistory(); };

window.deleteSaleRecord = async function(id, type) {
    if (!confirm('⚠️ ይህን የሽያጭ መዝገብ ማጥፋት ትፈልጋለህ?')) return;
    try {
        const colName = type === 'quick' ? 'quickSales' : 'sales';
        await deleteDoc(doc(db, colName, id));
        logActivity(`deleted a ${type} sale record`);
    } catch (e) { alert('Error: ' + e.message); }
};

window.clearAllSales = async function() {
    if (!confirm('⚠️ ሁሉንም ሽያጮች ማጥፋት ትፈልጋለህ? (ክምችትን በራሱ አይመልስም)')) return;
    try {
        const snap1 = await getDocs(query(collection(db, 'sales'), where('pharmacyId', '==', currentUserPharmacyId)));
        for (const d of snap1.docs) await deleteDoc(doc(db, 'sales', d.id));
        const snap2 = await getDocs(query(collection(db, 'quickSales'), where('pharmacyId', '==', currentUserPharmacyId)));
        for (const d of snap2.docs) await deleteDoc(doc(db, 'quickSales', d.id));
        logActivity("cleared all sales records");
    } catch (e) { alert('Error: ' + e.message); }
};

window.addExpense = async function() {
    const category = document.getElementById('expCat').value;
    const branch = document.getElementById('expBranch').value;
    const amount = parseFloat(document.getElementById('expAmount').value);
    const date = document.getElementById('expDate').value || new Date().toISOString().split('T')[0];
    const note = document.getElementById('expNote').value.trim();

    if (!category || !amount || amount <= 0) { alert('⚠️ ምድብ እና ገንዘብ አስገባ።'); return; }
    try {
        await addDoc(collection(db, 'expenses'), { category, branch, amount, date, note, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp() });
        logActivity(`added daily expense: ${category} (${formatMoney(amount)} ETB)`);
        alert('✅ ወጪ ተመዝግቧል!');
        document.getElementById('expAmount').value = ''; document.getElementById('expNote').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

window.addFixedExpense = async function() {
    const category = document.getElementById('fixCat').value;
    const branch = document.getElementById('fixBranch').value;
    const amount = parseFloat(document.getElementById('fixAmount').value);
    const month = document.getElementById('fixMonth').value;
    const note = document.getElementById('fixNote').value.trim();

    if (!category || !amount || amount <= 0 || !month) { alert('⚠️ ምድብ፣ ገንዘብ እና ወር ሙላ።'); return; }
    try {
        await addDoc(collection(db, 'fixedExpenses'), { category, branch, amount, month, note, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp() });
        logActivity(`added fixed expense: ${category} for ${month} (${formatMoney(amount)} ETB)`);
        alert('✅ ቋሚ ወጪ ተመዝግቧል!');
        document.getElementById('fixAmount').value = ''; document.getElementById('fixNote').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

function renderAllExpensesList() {
    const listEl = document.getElementById('allExpensesListDisplay'); if(!listEl) return;
    const filterType = document.getElementById('listFilterType')?.value || 'all';
    const filterBranch = normStr(document.getElementById('listFilterBranch')?.value || 'all');
    const filterCategory = normStr(document.getElementById('listFilterCategory')?.value || 'all');
    const filterDate = document.getElementById('listFilterDate')?.value || '';
    const filterMonth = document.getElementById('listFilterMonth')?.value || '';

    let combined = [];
    if (filterType === 'all' || filterType === 'daily') {
        allExpenses.forEach(e => {
            if (filterDate && e.date !== filterDate) return;
            if (filterMonth && (!e.date || !e.date.startsWith(filterMonth))) return;
            combined.push({ ...e, type: 'daily', dateStr: e.date });
        });
    }
    if (filterType === 'all' || filterType === 'fixed') {
        allFixed.forEach(f => {
            if (filterMonth && f.month !== filterMonth) return;
            if (filterDate && (!f.month || !filterDate.startsWith(f.month))) return;
            combined.push({ ...f, type: 'fixed', dateStr: f.month });
        });
    }

    combined = combined.filter(item => {
        if (filterBranch !== 'all' && normStr(item.branch) !== filterBranch) return false;
        if (filterCategory !== 'all' && normStr(item.category) !== filterCategory) return false;
        return true;
    });

    combined.sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || ''));

    let html = `<table class="data-table"><thead><tr><th>Date/Month</th><th>Branch</th><th>Type</th><th>Category</th><th>Note</th><th>Amount</th><th>Action</th></tr></thead><tbody>`;
    if (combined.length === 0) {
        html += `<tr><td colspan="7" style="text-align:center; padding:20px; color:var(--text-muted);">ምንም የወጪ መዝገብ አልተገኘም።</td></tr>`;
    } else {
        combined.forEach(item => {
            const isDaily = item.type === 'daily';
            const badge = isDaily ? '<span style="background:rgba(239, 68, 68, 0.1); color:#ef4444; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:bold;">📅 Daily</span>' : '<span style="background:rgba(245, 158, 11, 0.15); color:#d97706; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:bold;">🏢 Fixed</span>';
            html += `<tr><td>${item.dateStr || '-'}</td><td>${item.branch || '-'}</td><td>${badge}</td><td><strong>${item.category}</strong></td><td>${item.note || '-'}</td><td><strong style="color:#ef4444;">${formatMoney(item.amount)} ETB</strong></td><td><button class="action-btn btn-delete" onclick="deleteExpenseRecord('${item.id}', '${item.type}')">🗑️</button></td></tr>`;
        });
    }
    html += `</tbody></table>`;
    listEl.innerHTML = html;
}

window.deleteExpenseRecord = async function(id, type) {
    if (!confirm('⚠️ ይህን ወጪ ማጥፋት ትፈልጋለህ?')) return;
    try {
        const colName = type === 'fixed' ? 'fixedExpenses' : 'expenses';
        await deleteDoc(doc(db, colName, id));
        logActivity(`deleted a ${type} expense record`);
    } catch (e) { alert('Error: ' + e.message); }
};

function renderUnpaidCredits() {
    const listEl = document.getElementById('unpaidCreditList');
    const historyEl = document.getElementById('creditHistoryListDisplay');
    const totalDebtEl = document.getElementById('totalUnpaidDebt');
    if(!listEl || !totalDebtEl) return;

    const search = normStr(document.getElementById('searchUnpaidCredit')?.value);
    const branchFilter = normStr(document.getElementById('filterBranchCredit')?.value || 'all');

    let customerDebts = {};
    allSales.forEach(s => {
        if (s.paymentMethod === 'credit' && s.creditCustomer) {
            if (branchFilter !== 'all' && normStr(s.branch) !== branchFilter) return;
            const cName = s.creditCustomer.trim();
            if (!customerDebts[cName]) customerDebts[cName] = { totalCredit: 0, paid: 0, branch: s.branch };
            customerDebts[cName].totalCredit += (s.totalAmount || 0);
            customerDebts[cName].paid += (s.paidAmount || 0);
        }
    });

    allCreditPayments.forEach(p => {
        if (branchFilter !== 'all' && normStr(p.branch) !== branchFilter) return;
        const cName = p.customerName.trim();
        if (customerDebts[cName]) { customerDebts[cName].paid += (p.amount || 0); }
    });

    let totalUnpaid = 0;
    let html = `<table class="data-table"><thead><tr><th>Customer</th><th>Branch</th><th>Total Credit</th><th>Paid</th><th>Remaining Debt</th></tr></thead><tbody>`;
    let hasDebt = false;

    for (const [cust, data] of Object.entries(customerDebts)) {
        const balance = data.totalCredit - data.paid;
        if (balance > 0) {
            if (search && !normStr(cust).includes(search)) continue;
            totalUnpaid += balance;
            hasDebt = true;
            html += `<tr><td><strong>${cust}</strong></td><td>${data.branch || '-'}</td><td>${formatMoney(data.totalCredit)}</td><td>${formatMoney(data.paid)}</td><td><strong style="color:#ef4444;">${formatMoney(balance)} ETB</strong></td></tr>`;
        }
    }

    if (!hasDebt) html += `<tr><td colspan="5" style="text-align:center; padding:20px; color:var(--text-muted);">ምንም ያልተከፈለ ክሬዲት የለም።</td></tr>`;
    html += `</tbody></table>`;
    listEl.innerHTML = html;
    totalDebtEl.innerText = `${formatMoney(totalUnpaid)} ETB`;

    if (historyEl) {
        if (allCreditPayments.length === 0) {
            historyEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:13px;">No payment history found.</p>';
        } else {
            let pHtml = `<table class="data-table"><thead><tr><th>Date</th><th>Customer</th><th>Branch</th><th>Amount Paid</th></tr></thead><tbody>`;
            allCreditPayments.sort((a,b) => (b.date||'').localeCompare(a.date||'')).forEach(p => {
                pHtml += `<tr><td>${p.date}</td><td><strong>${p.customerName}</strong></td><td>${p.branch || '-'}</td><td><strong style="color:#10b981;">${formatMoney(p.amount)} ETB</strong></td></tr>`;
            });
            pHtml += `</tbody></table>`;
            historyEl.innerHTML = pHtml;
        }
    }
}

window.addCreditPayment = async function() {
    const customerName = document.getElementById('creditCustomerSelect').value;
    const branch = document.getElementById('creditBranchSelect').value;
    const date = document.getElementById('creditDate').value || new Date().toISOString().split('T')[0];
    const amount = parseFloat(document.getElementById('creditAmount').value);

    if (!customerName || !amount || amount <= 0) { alert('⚠️ ደንበኛ እና ትክክለኛ ገንዘብ ምረጥ።'); return; }
    try {
        await addDoc(collection(db, 'creditPayments'), { customerName, branch, date, amount, pharmacyId: currentUserPharmacyId, createdAt: serverTimestamp() });
        logActivity(`recorded credit payment of ${formatMoney(amount)} ETB from ${customerName}`);
        alert('✅ ክፍያ ተመዝግቧል!');
        document.getElementById('creditAmount').value = '';
    } catch (e) { alert('Error: ' + e.message); }
};

function loadDashboard() {
    updateGreetingByTime();
    const branchFilter = normStr(document.getElementById('dashBranchFilter')?.value || 'all');
    const selectedMonth = document.getElementById('dashMonthPicker')?.value;
    const todayStr = new Date().toISOString().split('T')[0];
    const isDark = document.body.classList.contains('dark-mode');

    let grossIncome = 0, totalExpense = 0, salesCount = 0;

    let filteredSales = allSales.filter(s => branchFilter === 'all' || normStr(s.branch) === branchFilter);
    let filteredQuick = allQuickSales.filter(q => branchFilter === 'all' || normStr(q.branch) === branchFilter);
    let filteredExpenses = allExpenses.filter(e => branchFilter === 'all' || normStr(e.branch) === branchFilter);
    let filteredFixed = allFixed.filter(f => branchFilter === 'all' || normStr(f.branch) === branchFilter);
    let filteredMeds = allMedicines.filter(m => branchFilter === 'all' || normStr(m.branch) === branchFilter);

    filteredSales.forEach(s => {
        if (!selectedMonth || (s.date && s.date.startsWith(selectedMonth))) {
            grossIncome += (s.totalAmount || 0);
            salesCount++;
        }
    });

    filteredQuick.forEach(q => {
        if (!selectedMonth || (q.date && q.date.startsWith(selectedMonth))) {
            grossIncome += (q.totalAmount || 0);
            salesCount++;
        }
    });

    filteredExpenses.forEach(e => {
        if (!selectedMonth || (e.date && e.date.startsWith(selectedMonth))) {
            totalExpense += (e.amount || 0);
        }
    });

    filteredFixed.forEach(f => {
        if (!selectedMonth || f.month === selectedMonth) {
            totalExpense += (f.amount || 0);
        }
    });

    const lowStockCount = filteredMeds.filter(m => (m.quantity || 0) <= lowStockThreshold).length;
    const netProfit = grossIncome - totalExpense;

    const elGross = document.getElementById('dashGrossIncome');
    if (elGross) elGross.innerText = `ETB ${formatMoney(grossIncome)}`;

    const elExp = document.getElementById('dashTotalExpense');
    if (elExp) elExp.innerText = `ETB ${formatMoney(totalExpense)}`;

    const elProfit = document.getElementById('dashNetProfit');
    if (elProfit) {
        elProfit.innerText = `ETB ${formatMoney(netProfit)}`;
        elProfit.style.color = netProfit < 0 ? '#ef4444' : 'var(--text-main)';
    }

    const elLow = document.getElementById('dashLowStockCount');
    if (elLow) {
        const suffix = window.currentLang === 'am' ? 'ዕቃዎች' : 'Items';
        elLow.innerText = `${formatNum(lowStockCount)} ${suffix}`;
    }

    const elCount = document.getElementById('dashTotalSalesCount');
    if (elCount) elCount.innerText = `${formatNum(salesCount)} Tx`;

    // Render Recent Transactions (Reference 7017.jpg style)
    const recentEl = document.getElementById('recentTransactionsList');
    if (recentEl) {
        let txItems = [];
        filteredSales.forEach(s => {
            const firstItem = (s.items && s.items.length > 0) ? s.items[0].name : 'Sale';
            const extra = (s.items && s.items.length > 1) ? ` +${s.items.length - 1}` : '';
            txItems.push({
                kind: 'sale',
                title: `${firstItem}${extra}`,
                subtitle: `${s.date || todayStr} • ${s.branch || 'Main'}`,
                amount: s.totalAmount || 0,
                ts: s.createdAt?.seconds || 0,
                date: s.date || ''
            });
        });
        filteredQuick.forEach(q => {
            txItems.push({
                kind: 'sale',
                title: q.type === 'bulk' ? 'Bulk Sale' : (q.type || 'Quick Sale'),
                subtitle: `${q.date || todayStr} • ${q.branch || 'Main'}`,
                amount: q.totalAmount || 0,
                ts: q.createdAt?.seconds || 0,
                date: q.date || ''
            });
        });
        filteredExpenses.forEach(e => {
            txItems.push({
                kind: 'purchase',
                title: e.category || 'Expense',
                subtitle: `${e.date || todayStr} • ${e.branch || 'Main'}`,
                amount: e.amount || 0,
                ts: e.createdAt?.seconds || 0,
                date: e.date || ''
            });
        });

        txItems.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.ts - a.ts));
        const topTx = txItems.slice(0, 5);

        if (topTx.length === 0) {
            recentEl.innerHTML = `<p style="text-align:center; color:var(--text-muted); padding:14px;">${window.currentLang === 'am' ? 'ምንም ግብይቶች አልተገኙም።' : 'No recent transactions found.'}</p>`;
        } else {
            recentEl.innerHTML = topTx.map(tx => {
                const isSale = tx.kind === 'sale';
                const icon = isSale ? '🏷️' : '📦';
                const sign = isSale ? '+' : '-';
                return `<div class="recent-tx-row">
                    <div class="recent-tx-left">
                        <div class="recent-tx-icon ${tx.kind}">${icon}</div>
                        <div>
                            <div class="recent-tx-name">${tx.title}</div>
                            <div class="recent-tx-time">${tx.subtitle}</div>
                        </div>
                    </div>
                    <div class="recent-tx-pill ${tx.kind}">${sign} ETB ${formatMoney(tx.amount)}</div>
                </div>`;
            }).join('');
        }
    }

    // Daily Sales Overview Chart (Reference 7017.jpg style)
    const canvasDaily = document.getElementById('dailyChartCanvas');
    if (canvasDaily) {
        const ctxDaily = canvasDaily.getContext('2d');
        if (dailyChartInstance) dailyChartInstance.destroy();

        const rangeSel = document.getElementById('dashOverviewRange')?.value || 'week';
        const daysCount = rangeSel === '30days' ? 14 : 7;
        let labels = [], salesSeries = [];
        const dayNames = window.currentLang === 'am'
            ? ['እሑድ', 'ሰኞ', 'ማክሰ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ']
            : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        for (let i = daysCount - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dStr = d.toISOString().split('T')[0];
            labels.push(daysCount === 7 ? dayNames[d.getDay()] : dStr.slice(5));

            let dayTotal = 0;
            filteredSales.forEach(s => { if (s.date === dStr) dayTotal += (s.totalAmount || 0); });
            filteredQuick.forEach(q => { if (q.date === dStr) dayTotal += (q.totalAmount || 0); });
            salesSeries.push(dayTotal);
        }

        dailyChartInstance = new Chart(ctxDaily, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: window.currentLang === 'am' ? 'ሽያጭ (ETB)' : 'Sales (ETB)',
                        data: salesSeries,
                        borderColor: '#FFD100',
                        backgroundColor: 'rgba(255, 209, 0, 0.25)',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 4,
                        pointBackgroundColor: '#FFD100',
                        pointBorderColor: '#1e293b',
                        pointBorderWidth: 1.5
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: isDark ? '#94a3b8' : '#64748b', font: { size: 11, weight: '600' } }
                    },
                    y: {
                        border: { display: false },
                        grid: { color: isDark ? '#334155' : '#e2e8f0' },
                        ticks: {
                            color: isDark ? '#94a3b8' : '#64748b',
                            font: { size: 11 },
                            callback: (val) => val >= 1000 ? `${(val/1000).toFixed(0)}k` : val
                        }
                    }
                }
            }
        });
    }

    // Expense Pie Chart
    const canvasPie = document.getElementById('expensePieChartCanvas');
    if (canvasPie) {
        const ctxPie = canvasPie.getContext('2d');
        if (expensePieChartInstance) expensePieChartInstance.destroy();

        let expByCat = {};
        filteredExpenses.forEach(e => {
            if (!selectedMonth || (e.date && e.date.startsWith(selectedMonth))) {
                expByCat[e.category] = (expByCat[e.category] || 0) + (e.amount || 0);
            }
        });
        filteredFixed.forEach(f => {
            if (!selectedMonth || f.month === selectedMonth) {
                expByCat[f.category] = (expByCat[f.category] || 0) + (f.amount || 0);
            }
        });

        const pieLabels = Object.keys(expByCat);
        const pieData = Object.values(expByCat);
        const colors = ['#FFD100', '#2D323A', '#ef4444', '#f59e0b', '#10b981', '#64748b'];

        expensePieChartInstance = new Chart(ctxPie, {
            type: 'doughnut',
            data: {
                labels: pieLabels.length ? pieLabels : ['No Expense'],
                datasets: [{ data: pieData.length ? pieData : [1], backgroundColor: pieData.length ? colors : ['#e2e8f0'], borderWidth: 0 }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });

        const legEl = document.getElementById('expenseLegend');
        if (legEl) {
            legEl.innerHTML = pieLabels.map((lbl, i) => `<div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid var(--border);"><span><i style="display:inline-block; width:10px; height:10px; background:${colors[i%colors.length]}; border-radius:2px; margin-right:6px;"></i>${lbl}</span><b>${formatMoney(pieData[i])}</b></div>`).join('') || '<p style="font-size:12px; color:var(--text-muted);">No expenses recorded.</p>';
        }
    }

    // Top 10 Products
    let prodQty = {}, prodRev = {};
    filteredSales.forEach(s => {
        if (!selectedMonth || (s.date && s.date.startsWith(selectedMonth))) {
            (s.items || []).forEach(it => {
                prodQty[it.name] = (prodQty[it.name] || 0) + (it.qty || 0);
                prodRev[it.name] = (prodRev[it.name] || 0) + ((it.qty || 0) * (it.price || 0));
            });
        }
    });

    const topQtyArr = Object.entries(prodQty).sort((a,b) => b[1] - a[1]).slice(0, 10);
    const topRevArr = Object.entries(prodRev).sort((a,b) => b[1] - a[1]).slice(0, 10);

    const tQtyBody = document.getElementById('topSellingTableBody');
    if (tQtyBody) tQtyBody.innerHTML = topQtyArr.map(x => `<tr><td>${x[0]}</td><td><b>${formatNum(x[1])}</b></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">No data</td></tr>';

    const tRevBody = document.getElementById('topRevenueTableBody');
    if (tRevBody) tRevBody.innerHTML = topRevArr.map(x => `<tr><td>${x[0]}</td><td><b>${formatMoney(x[1])}</b></td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">No data</td></tr>';
}

window.toggleReportDatePickers = function() {
    const type = document.getElementById('reportTypeSelect').value;
    document.getElementById('repDateDiv').style.display = (type === 'daily' || type === 'weekly') ? 'block' : 'none';
    document.getElementById('repMonthDiv').style.display = ['monthly', 'quarterly', 'semiannual', 'yearly'].includes(type) ? 'block' : 'none';
    generateReport();
};

function getDateRangeForReport(type, dateVal, monthVal) {
    let startStr, endStr;
    if (type === 'daily') {
        startStr = endStr = dateVal || new Date().toISOString().split('T')[0];
    } else if (type === 'weekly') {
        const d = dateVal ? new Date(dateVal) : new Date();
        const end = new Date(d);
        const start = new Date(d); start.setDate(d.getDate() - 6);
        startStr = start.toISOString().split('T')[0]; endStr = end.toISOString().split('T')[0];
    } else if (type === 'monthly') {
        const m = monthVal || new Date().toISOString().slice(0, 7);
        startStr = m + '-01'; endStr = m + '-31';
    } else if (type === 'quarterly') {
        const m = monthVal || new Date().toISOString().slice(0, 7);
        const [y, mm] = m.split('-').map(Number);
        const startMonth = Math.max(1, mm - 2);
        startStr = `${y}-${String(startMonth).padStart(2,'0')}-01`; endStr = `${y}-${String(mm).padStart(2,'0')}-31`;
    } else if (type === 'semiannual') {
        const m = monthVal || new Date().toISOString().slice(0, 7);
        const [y, mm] = m.split('-').map(Number);
        const startMonth = Math.max(1, mm - 5);
        startStr = `${y}-${String(startMonth).padStart(2,'0')}-01`; endStr = `${y}-${String(mm).padStart(2,'0')}-31`;
    } else if (type === 'yearly') {
        const y = (monthVal || new Date().toISOString().slice(0, 7)).split('-')[0];
        startStr = `${y}-01-01`; endStr = `${y}-12-31`;
    }
    return { startStr, endStr };
}

window.generateReport = function() {
    const area = document.getElementById('reportDisplayArea'); if(!area) return;
    const type = document.getElementById('reportTypeSelect').value;
    const branch = normStr(document.getElementById('repBranchFilter')?.value || 'all');
    const dateVal = document.getElementById('repDateInput').value;
    const monthVal = document.getElementById('repMonthInput').value;
    const { startStr, endStr } = getDateRangeForReport(type, dateVal, monthVal);

    let rev = 0, exp = 0, txCount = 0;
    let cash = 0, transfer = 0, credit = 0;
    let itemsSummary = {};

    allSales.forEach(s => {
        if (s.date >= startStr && s.date <= endStr && (branch === 'all' || normStr(s.branch) === branch)) {
            rev += (s.totalAmount || 0); txCount++;
            if (s.paymentMethod === 'cash') cash += (s.totalAmount || 0);
            else if (s.paymentMethod === 'transfer') transfer += (s.totalAmount || 0);
            else if (s.paymentMethod === 'credit') credit += (s.totalAmount || 0);
            (s.items || []).forEach(it => {
                if (!itemsSummary[it.name]) itemsSummary[it.name] = { qty: 0, total: 0 };
                itemsSummary[it.name].qty += (it.qty || 0);
                itemsSummary[it.name].total += ((it.qty || 0) * (it.price || 0));
            });
        }
    });

    allQuickSales.forEach(q => {
        if (q.date >= startStr && q.date <= endStr && (branch === 'all' || normStr(q.branch) === branch)) {
            rev += (q.totalAmount || 0); txCount++; cash += (q.totalAmount || 0);
        }
    });

    allExpenses.forEach(e => {
        if (e.date >= startStr && e.date <= endStr && (branch === 'all' || normStr(e.branch) === branch)) {
            exp += (e.amount || 0);
        }
    });

    allFixed.forEach(f => {
        const fStart = f.month + '-01', fEnd = f.month + '-31';
        if (fEnd >= startStr && fStart <= endStr && (branch === 'all' || normStr(f.branch) === branch)) {
            exp += (f.amount || 0);
        }
    });

    const profit = rev - exp;
    const phName = document.getElementById('hdrPharmacyName')?.innerText || 'HaniTech Pharmacy';
    let rowsHtml = Object.entries(itemsSummary).map(([k, v]) => `<tr><td>${k}</td><td>${formatNum(v.qty)}</td><td>${formatMoney(v.total)} ETB</td></tr>`).join('');

    area.innerHTML = `<div class="modern-report" id="printableReportContent"><div class="rep-header"><div><h2>${phName}</h2><p>${type.toUpperCase()} REPORT (${startStr} to ${endStr}) | Branch: ${branch.toUpperCase()}</p></div><div style="text-align:right; font-size:12px; color:#64748b;">Generated: ${new Date().toLocaleDateString()}</div></div><div class="rep-grid"><div class="rep-card"><div class="lbl">Total Revenue</div><div class="val">${formatMoney(rev)}</div></div><div class="rep-card expense"><div class="lbl">Total Expense</div><div class="val">${formatMoney(exp)}</div></div><div class="rep-card profit"><div class="lbl">Net Profit</div><div class="val" style="color:${profit<0?'#ef4444':'#10b981'}">${formatMoney(profit)}</div></div><div class="rep-card count"><div class="lbl">Transactions</div><div class="val">${formatNum(txCount)}</div></div></div><div class="rep-section"><h3>Payment Breakdown</h3><div class="rep-payment-grid"><div class="rep-payment-box"><div style="font-size:12px; color:#64748b;">💵 Cash</div><div style="font-size:16px; font-weight:bold; margin-top:4px;">${formatMoney(cash)}</div></div><div class="rep-payment-box"><div style="font-size:12px; color:#64748b;">🏦 Transfer</div><div style="font-size:16px; font-weight:bold; margin-top:4px;">${formatMoney(transfer)}</div></div><div class="rep-payment-box"><div style="font-size:12px; color:#64748b;">📝 Credit</div><div style="font-size:16px; font-weight:bold; margin-top:4px;">${formatMoney(credit)}</div></div></div></div><div class="rep-section"><h3>Sold Items Summary</h3><table class="rep-table"><thead><tr><th>Item Name</th><th>Qty Sold</th><th>Total Amount</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="3" style="text-align:center;">No item sales in this period</td></tr>'}</tbody></table></div></div>`;
    area.style.display = 'block';
};

window.previewAndPrintReport = function() {
    generateReport();
    const content = document.getElementById('printableReportContent').innerHTML;
    const printWin = window.open('', '_blank', 'width=800,height=600');
    printWin.document.write(`<html><head><style>body{font-family:sans-serif; padding:20px;} .rep-grid{display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:20px;} .rep-card{border:1px solid #ccc; padding:10px; border-radius:8px;} .rep-card .lbl{font-size:10px; color:#666;} .rep-card .val{font-size:16px; font-weight:bold;} table{width:100%; border-collapse:collapse;} th,td{border:1px solid #ccc; padding:8px; text-align:left; font-size:12px;}</style></head><body>${content}<script>window.print(); window.close();<\/script></body></html>`);
    printWin.document.close();
};

window.exportReportToCSV = function() {
    const type = document.getElementById('reportTypeSelect').value;
    const branch = normStr(document.getElementById('repBranchFilter')?.value || 'all');
    const dateVal = document.getElementById('repDateInput').value;
    const monthVal = document.getElementById('repMonthInput').value;
    const { startStr, endStr } = getDateRangeForReport(type, dateVal, monthVal);

    let itemsSummary = {};
    allSales.forEach(s => {
        if (s.date >= startStr && s.date <= endStr && (branch === 'all' || normStr(s.branch) === branch)) {
            (s.items || []).forEach(it => {
                if (!itemsSummary[it.name]) itemsSummary[it.name] = { qty: 0, total: 0 };
                itemsSummary[it.name].qty += (it.qty || 0);
                itemsSummary[it.name].total += ((it.qty || 0) * (it.price || 0));
            });
        }
    });

    let csv = "Item Name,Qty Sold,Total Amount (ETB)\n";
    Object.entries(itemsSummary).forEach(([k, v]) => { csv += `"${k}",${v.qty},${v.total}\n`; });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `Report_${type}_${startStr}_to_${endStr}.csv`;
    a.click(); URL.revokeObjectURL(url);
};

function loadDailyReport() {
    const dStr = document.getElementById('dailyReportDate')?.value || new Date().toISOString().split('T')[0];
    const branch = normStr(document.getElementById('dailyReportBranch')?.value || 'all');
    const search = normStr(document.getElementById('searchDailySales')?.value);

    let rev = 0, exp = 0, cash = 0, transfer = 0, credit = 0;
    let salesRows = [];

    allSales.forEach(s => {
        if (s.date === dStr && (branch === 'all' || normStr(s.branch) === branch)) {
            rev += (s.totalAmount || 0);
            if (s.paymentMethod === 'cash') cash += (s.totalAmount || 0);
            else if (s.paymentMethod === 'transfer') transfer += (s.totalAmount || 0);
            else if (s.paymentMethod === 'credit') credit += (s.totalAmount || 0);
            const itemsStr = (s.items || []).map(i => `${i.name} (${i.qty})`).join(', ');
            if (!search || normStr(itemsStr).includes(search) || normStr(s.creditCustomer).includes(search)) {
                salesRows.push({ time: s.createdAt ? new Date(s.createdAt.seconds*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) : '-', branch: s.branch, items: itemsStr, method: s.paymentMethod, amount: s.totalAmount });
            }
        }
    });

    allQuickSales.forEach(q => {
        if (q.date === dStr && (branch === 'all' || normStr(q.branch) === branch)) {
            rev += (q.totalAmount || 0); cash += (q.totalAmount || 0);
            const desc = q.type === 'bulk' ? 'Bulk Sale' : `Quick (${q.type})`;
            if (!search || normStr(desc).includes(search)) {
                salesRows.push({ time: q.createdAt ? new Date(q.createdAt.seconds*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}) : '-', branch: q.branch, items: desc, method: 'cash', amount: q.totalAmount });
            }
        }
    });

    allExpenses.forEach(e => {
        if (e.date === dStr && (branch === 'all' || normStr(e.branch) === branch)) { exp += (e.amount || 0); }
    });

    document.getElementById('dailyTotalRevenue').innerText = formatMoney(rev);
    document.getElementById('dailyTotalExpense').innerText = formatMoney(exp);
    document.getElementById('dailyNetProfit').innerText = formatMoney(rev - exp);
    document.getElementById('dailyCash').innerText = formatMoney(cash);
    document.getElementById('dailyTransfer').innerText = formatMoney(transfer);
    document.getElementById('dailyCredit').innerText = formatMoney(credit);

    const listEl = document.getElementById('dailySalesList'); if(!listEl) return;
    const rppEl = document.getElementById('dailyRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(salesRows.length / rpp) || 1;
    if (dailyPage > totalPages) dailyPage = totalPages;
    const start = (dailyPage - 1) * rpp;
    const paged = salesRows.slice(start, start + rpp);

    let html = `<table class="data-table"><thead><tr><th>Time</th><th>Branch</th><th>Items</th><th>Payment</th><th>Amount</th></tr></thead><tbody>`;
    if (paged.length === 0) html += `<tr><td colspan="5" style="text-align:center; padding:15px;">No sales on this date.</td></tr>`;
    else paged.forEach(r => { html += `<tr><td>${r.time}</td><td>${r.branch || '-'}</td><td>${r.items}</td><td style="text-transform:capitalize;">${r.method}</td><td><strong>${formatMoney(r.amount)}</strong></td></tr>`; });
    html += `</tbody></table>`;
    listEl.innerHTML = html;

    const pageInfo = document.getElementById('dailyPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${dailyPage} of ${totalPages}`;
    if (document.getElementById('btnPrevDaily')) document.getElementById('btnPrevDaily').disabled = dailyPage === 1;
    if (document.getElementById('btnNextDaily')) document.getElementById('btnNextDaily').disabled = dailyPage === totalPages;
}

window.changeDailyPage = function(dir) { dailyPage += dir; loadDailyReport(); };

function loadMonthlyReport() {
    const mStr = document.getElementById('monthlyReportMonth')?.value || new Date().toISOString().slice(0, 7);
    const branch = normStr(document.getElementById('monthlyReportBranch')?.value || 'all');
    const search = normStr(document.getElementById('searchMonthlySales')?.value);

    let rev = 0, exp = 0, cash = 0, transfer = 0, credit = 0;
    let salesRows = [];

    allSales.forEach(s => {
        if (s.date && s.date.startsWith(mStr) && (branch === 'all' || normStr(s.branch) === branch)) {
            rev += (s.totalAmount || 0);
            if (s.paymentMethod === 'cash') cash += (s.totalAmount || 0);
            else if (s.paymentMethod === 'transfer') transfer += (s.totalAmount || 0);
            else if (s.paymentMethod === 'credit') credit += (s.totalAmount || 0);
            const itemsStr = (s.items || []).map(i => `${i.name} (${i.qty})`).join(', ');
            if (!search || normStr(itemsStr).includes(search) || normStr(s.creditCustomer).includes(search)) {
                salesRows.push({ date: s.date, branch: s.branch, items: itemsStr, method: s.paymentMethod, amount: s.totalAmount });
            }
        }
    });

    allQuickSales.forEach(q => {
        if (q.date && q.date.startsWith(mStr) && (branch === 'all' || normStr(q.branch) === branch)) {
            rev += (q.totalAmount || 0); cash += (q.totalAmount || 0);
            const desc = q.type === 'bulk' ? 'Bulk Sale' : `Quick (${q.type})`;
            if (!search || normStr(desc).includes(search)) {
                salesRows.push({ date: q.date, branch: q.branch, items: desc, method: 'cash', amount: q.totalAmount });
            }
        }
    });

    allExpenses.forEach(e => {
        if (e.date && e.date.startsWith(mStr) && (branch === 'all' || normStr(e.branch) === branch)) { exp += (e.amount || 0); }
    });
    allFixed.forEach(f => {
        if (f.month === mStr && (branch === 'all' || normStr(f.branch) === branch)) { exp += (f.amount || 0); }
    });

    document.getElementById('monthlyTotalRevenue').innerText = formatMoney(rev);
    document.getElementById('monthlyTotalExpense').innerText = formatMoney(exp);
    document.getElementById('monthlyNetProfit').innerText = formatMoney(rev - exp);
    document.getElementById('monthlyCash').innerText = formatMoney(cash);
    document.getElementById('monthlyTransfer').innerText = formatMoney(transfer);
    document.getElementById('monthlyCredit').innerText = formatMoney(credit);

    const listEl = document.getElementById('monthlySalesList'); if(!listEl) return;
    const rppEl = document.getElementById('monthlyRowsPerPage');
    const rpp = rppEl ? parseInt(rppEl.value) : 10;
    const totalPages = Math.ceil(salesRows.length / rpp) || 1;
    if (monthlyPage > totalPages) monthlyPage = totalPages;
    const start = (monthlyPage - 1) * rpp;
    const paged = salesRows.slice(start, start + rpp);

    let html = `<table class="data-table"><thead><tr><th>Date</th><th>Branch</th><th>Items</th><th>Payment</th><th>Amount</th></tr></thead><tbody>`;
    if (paged.length === 0) html += `<tr><td colspan="5" style="text-align:center; padding:15px;">No sales in this month.</td></tr>`;
    else paged.forEach(r => { html += `<tr><td>${r.date}</td><td>${r.branch || '-'}</td><td>${r.items}</td><td style="text-transform:capitalize;">${r.method}</td><td><strong>${formatMoney(r.amount)}</strong></td></tr>`; });
    html += `</tbody></table>`;
    listEl.innerHTML = html;

    const pageInfo = document.getElementById('monthlyPageInfo');
    if (pageInfo) pageInfo.innerText = `Page ${monthlyPage} of ${totalPages}`;
    if (document.getElementById('btnPrevMonthly')) document.getElementById('btnPrevMonthly').disabled = monthlyPage === 1;
    if (document.getElementById('btnNextMonthly')) document.getElementById('btnNextMonthly').disabled = monthlyPage === totalPages;
}

window.changeMonthlyPage = function(dir) { monthlyPage += dir; loadMonthlyReport(); };

function applyUniversalMobileCollapse() {
    if (window.innerWidth > 768) {
        document.querySelectorAll('.mobile-expand-btn').forEach(b => b.style.display = 'none');
        document.querySelectorAll('.mobile-collapse-content').forEach(c => c.classList.add('open'));
        return;
    }

    const activePanel = document.querySelector('.panel.active');
    if (!activePanel) return;

    const targetSections = activePanel.querySelectorAll('.section-collapsible');
    targetSections.forEach((sec, index) => {
        if (sec.closest('#panel7') || sec.closest('#panel9')) return;
        if (sec.closest('#bodyDashAnalytics') || sec.closest('#bodyDaily') || sec.closest('#bodyMonthly') || sec.closest('#bodyCredit')) return;

        const header = sec.querySelector('.section-header');
        const body = sec.querySelector('.section-body');
        if (!header || !body) return;

        if (!body.classList.contains('mobile-collapse-content')) {
            body.classList.add('mobile-collapse-content');
        }

        const existingBtn = header.nextElementSibling;
        let btn = (existingBtn && existingBtn.classList.contains('mobile-expand-btn')) ? existingBtn : null;

        if (!btn) {
            btn = document.createElement('button');
            btn.className = 'mobile-expand-btn';
            btn.type = 'button';
            btn.innerHTML = `<span>${window.currentLang === 'am' ? 'ዝርዝር ይክፈቱ' : 'Tap to Expand Section'}</span><span>▼</span>`;
            btn.onclick = function(e) {
                e.stopPropagation();
                const isOpen = body.classList.toggle('open');
                this.classList.toggle('open', isOpen);
                this.querySelector('span').innerText = isOpen ? (window.currentLang === 'am' ? 'ይደብቁ' : 'Tap to Collapse') : (window.currentLang === 'am' ? 'ዝርዝር ይክፈቱ' : 'Tap to Expand Section');
            };
            header.insertAdjacentElement('afterend', btn);
        }

        if (index === 0 && !body.dataset.initialized) {
            body.classList.add('open');
            btn.classList.add('open');
            btn.querySelector('span').innerText = window.currentLang === 'am' ? 'ይደብቁ' : 'Tap to Collapse';
            body.dataset.initialized = 'true';
        } else if (!body.dataset.initialized) {
            body.classList.remove('open');
            btn.classList.remove('open');
            body.dataset.initialized = 'true';
        }
    });
}

window.addEventListener('resize', applyUniversalMobileCollapse);

/* === 5 FIXES ONLY (No other features touched) === */
(function () {
    // 1. Settings ውስጥ በሞባይል የተደጋገሙ ስሞችን ማስተካከል (ቁልፉ የክፍሉን ትክክለኛ ስም እንዲይዝ)
    const origCollapse = window.applyUniversalMobileCollapse;
    window.applyUniversalMobileCollapse = function () {
        if (typeof origCollapse === 'function') origCollapse();
        document.querySelectorAll('.section-collapsible').forEach(sec => {
            const titleEl = sec.querySelector('.sec-title');
            const iconEl = sec.querySelector('.sec-icon');
            const btn = sec.querySelector('.mobile-expand-btn');
            if (titleEl && btn) {
                const icon = iconEl ? iconEl.innerText + ' ' : '';
                btn.querySelector('span:first-child').innerText = icon + titleEl.innerText;
            }
        });
    };

    // 2. New Sales ላይ Product Category ሲነኩ በትክክል እንዲሰራ
    document.addEventListener('click', function (e) {
        const catBtn = e.target.closest('#categoryFilters button');
        if (!catBtn) return;
        e.preventDefault();
        const rawText = catBtn.innerText.trim();
        const isAll = rawText.toLowerCase() === 'all' || rawText === 'ሁሉም' || rawText.toLowerCase() === 'all categories' || rawText === 'ሁሉም ምድቦች';
        if (typeof filterSellByCat === 'function') {
            filterSellByCat(isAll ? 'all' : rawText);
        }
    });

    // 3. Report Print / Save as PDF ሲባል በሞባይል Chrome ላይ ባዶ ገጽ እንዳያሳይ
    window.previewAndPrintReport = function () {
        if (typeof generateReport === 'function') generateReport();
        const repArea = document.getElementById('printableReportContent');
        if (!repArea) return;
        repArea.style.display = 'block';
        setTimeout(() => window.print(), 250);
    };

    // 4. Purchase Order PDF download ሲደረግ Current Qty እንዳይገባ
    const origDownloadPO = window.downloadPurchaseOrderPDF;
    if (typeof origDownloadPO === 'function') {
        window.downloadPurchaseOrderPDF = function () {
            origDownloadPO();
            const iframe = document.getElementById('pdfIframe');
            const dlLink = document.getElementById('pdfDownloadLink');
            if (iframe && iframe.src && iframe.src.startsWith('blob:')) {
                fetch(iframe.src).then(r => r.text()).then(html => {
                    let cleaned = html.replace(/<th[^>]*>\s*Current Qty\s*<\/th>/gi, '');
                    cleaned = cleaned.replace(
                        /<tr>\s*<td>(.*?)<\/td>\s*<td>(.*?)<\/td>\s*<td>(.*?)<\/td>\s*<td>(.*?)<\/td>\s*<td>(.*?)<\/td>\s*<\/tr>/gi,
                        '<tr><td>$1</td><td>$2</td><td>$3</td><td>$5</td></tr>'
                    );
                    const newBlob = new Blob([cleaned], { type: 'text/html' });
                    const newUrl = URL.createObjectURL(newBlob);
                    iframe.src = newUrl;
                    if (dlLink) dlLink.href = newUrl;
                }).catch(() => {});
            }
        };
    }

    // 5. Filter የሚደረጉ ነገሮች ሲመረጡ ወዲያው Realtime እንዲሰሩ
    document.addEventListener('change', function (e) {
        const el = e.target;
        if (!el || !el.id) return;
        const id = el.id;

        if (id === 'sellBranch') {
            window.posPage = 1;
            if (typeof renderSellProducts === 'function') renderSellProducts();
        } else if (id === 'reportTypeSelect' || id === 'repBranchFilter' || id === 'repDateInput' || id === 'repMonthInput') {
            if (typeof generateReport === 'function') generateReport();
        } else if (id === 'filterTypeInv' || id === 'filterCategoryInv' || id === 'filterBranchInv') {
            window.invPage = 1;
            if (typeof loadInventory === 'function') loadInventory();
        } else if (id === 'filterBranchAlert') {
            window.expPage = 1;
            window.lowPage = 1;
            if (typeof loadInventory === 'function') loadInventory();
        } else if (id === 'filterTypeMed' || id === 'filterBranchMed') {
            window.medPage = 1;
            if (typeof renderMedList === 'function') renderMedList();
        } else if (id === 'filterSalesHistory' || id === 'filterBranchSalesHistory' || id === 'filterStartDate' || id === 'filterEndDate') {
            window.salesHistPage = 1;
            if (typeof renderSalesHistory === 'function') renderSalesHistory();
        } else if (id === 'listFilterType' || id === 'listFilterBranch' || id === 'listFilterCategory' || id === 'listFilterDate' || id === 'listFilterMonth') {
            if (typeof renderAllExpensesList === 'function') renderAllExpensesList();
        } else if (id === 'reorderSupplierFilter') {
            window.reorderPage = 1;
            if (typeof renderAutoReorder === 'function') renderAutoReorder();
        } else if (id === 'dashMonthPicker' || id === 'dashBranchFilter') {
            if (typeof loadDashboard === 'function') loadDashboard();
        } else if (id === 'dailyReportDate' || id === 'dailyReportBranch') {
            window.dailyPage = 1;
            if (typeof loadDailyReport === 'function') loadDailyReport();
        } else if (id === 'monthlyReportMonth' || id === 'monthlyReportBranch') {
            window.monthlyPage = 1;
            if (typeof loadMonthlyReport === 'function') loadMonthlyReport();
        } else if (id === 'filterBranchCredit') {
            if (typeof renderUnpaidCredits === 'function') renderUnpaidCredits();
        }
    });
})();


