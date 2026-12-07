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
    const hour = new Date().getHours();
    if (hour < 12) greetEl.innerText = 'Good Morning!';
    else if (hour < 17) greetEl.innerText = 'Good Afternoon!';
    else greetEl.innerText = 'Good Evening!';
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
    const currentLang = window.currentLang || 'am';

    const menuTranslations = {
        am: { med: "መድኃኒት", sell: "ሽያጭ", exp: "ወጪዎች", inv: "ክምችት", dash: "ዳሽቦርድ", rep: "ሪፖርቶች", settings: "ሴቲንግ", credit: "ክሬዲት" },
        en: { med: "Medicine", sell: "Sales", exp: "Expenses", inv: "Inventory", dash: "Dashboard", rep: "Reports", settings: "Settings", credit: "Credit" }
    };
    const t = menuTranslations[currentLang];

    const isBasic = window.currentUserPlan === 'basic';
    const creditMenuTitle = isBasic ? `${t.credit} <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span>` : t.credit;

    const menuData = [
        { section: '📊 ' + t.dash + ' & ' + t.rep, items: [ { id: null, panel: 'panel7', title: 'Dashboard', icon: '📊' }, { id: 'sub8_1', panel: 'panel8', title: 'General Report', icon: '📄' }, { id: 'sub8_2', panel: 'panel8', title: 'Daily Report', icon: '📅' }, { id: 'sub8_3', panel: 'panel8', title: 'Monthly Report', icon: '📆' } ] },
        { section: '💊 ' + t.med, items: [ { id: 'sub1_1', panel: 'panel1', title: 'Medicine List', icon: '📋' }, { id: 'sub1_2', panel: 'panel1', title: 'Add Medicine', icon: '➕' }, { id: 'sub1_3', panel: 'panel1', title: 'Categories', icon: '🗂️' } ] },
        { section: '🛒 ' + t.sell, items: [ { id: 'sub2_1', panel: 'panel2', title: 'New Sale', icon: '🛒' }, { id: 'sub2_2', panel: 'panel2', title: 'Quick Sale', icon: '⚡' }, { id: 'sub2_3', panel: 'panel2', title: 'Sales History', icon: '📜' } ] },
        { section: '💸 ' + t.exp, items: [ { id: 'sub3_1', panel: 'panel3', title: 'Daily Expense', icon: '💸' }, { id: 'sub3_2', panel: 'panel3', title: 'Fixed Expense', icon: '🏢' }, { id: 'sub3_list', panel: 'panel3', title: 'Expense List', icon: '📋' }, { id: 'sub3_3', panel: 'panel3', title: 'Categories', icon: '🗂️' } ] },
        { section: '📦 ' + t.inv, items: [ { id: 'sub4_1', panel: 'panel4', title: 'Inventory List', icon: '📦' }, { id: 'sub4_2', panel: 'panel4', title: 'Expiry & Low Stock', icon: '⚠️' }, { id: 'sub4_3', panel: 'panel4', title: 'Stock Adjust', icon: '🔧' }, { id: 'sub4_4', panel: 'panel4', title: 'Purchase History', icon: '📥' }, { id: 'sub4_5', panel: 'panel4', title: 'Auto Re-order', icon: '🛒' } ] },
        {
            section: '⚙️ System',
            items: [
                { id: null, panel: 'panel10', title: creditMenuTitle, icon: '💳' },
                { id: null, panel: 'panel9', title: t.settings, icon: '⚙️' }
            ]
        }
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

            let displayTitle = item.title;
            const cleanTitle = item.title.replace(/<[^>]*>?/gm, '').trim();

            if (currentLang === 'am' && autoTranslations[cleanTitle]) {
                displayTitle = autoTranslations[cleanTitle];
            } else if (currentLang === 'am' && autoTranslations[item.title]) {
                displayTitle = autoTranslations[item.title];
            }

            if (item.title.includes('PRO') && currentLang === 'am') {
                const amText = autoTranslations[cleanTitle] || cleanTitle;
                displayTitle = `${amText} <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span>`;
            }

            let clickAction = '';
            if (item.panel === 'panel10' && window.currentUserPlan === 'basic') {
                clickAction = `showProPlanModal(event)`;
            } else {
                clickAction = `modernNavClick('${item.panel}', ${item.id ? `'${item.id}'` : 'null'}, '${cleanTitle}')`;
            }

            html += `<div class="modern-menu-item ${isActive ? 'active' : ''}" onclick="${clickAction}">
                <div class="icon">${item.icon}</div>
                <div>${displayTitle}</div>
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
    document.getElementById('mobileHeaderTitle').classList.remove('open');
    document.getElementById('currentMobileTabTitle').innerText = title;
    switchPage(panelId, subPanelId, null);
    document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
    const navItem = document.querySelector(`.mobile-nav-item[data-tab="${panelId}"]`);
    if (navItem) navItem.classList.add('active');
};

window.mobileNavClick = function(panelId, subPanelId, element) {
    let title = "Dashboard";
    if(panelId === 'panel1') title = "Medicine";
    if(panelId === 'panel2') title = "Sales";
    if(panelId === 'panel9') title = "Settings";
    document.getElementById('currentMobileTabTitle').innerText = title;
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
        let title = "Dashboard";
        if(panelId === 'panel1') title = "Medicine";
        if(panelId === 'panel2') title = "Sales";
        if(panelId === 'panel3') title = "Expenses";
        if(panelId === 'panel4') title = "Inventory";
        if(panelId === 'panel8') title = "Reports";
        if(panelId === 'panel9') title = "Settings";
        if(panelId === 'panel10') title = "Credit";

        if (subPanelId === 'sub1_1') title = "Medicine List";
        if (subPanelId === 'sub1_2') title = "Add Medicine";
        if (subPanelId === 'sub1_3') title = "Categories";
        if (subPanelId === 'sub2_1') title = "New Sale";
        if (subPanelId === 'sub2_2') title = "Quick Sale";
        if (subPanelId === 'sub2_3') title = "Sales History";
        if (subPanelId === 'sub3_1') title = "Daily Expense";
        if (subPanelId === 'sub3_2') title = "Fixed Expense";
        if (subPanelId === 'sub3_list') title = "Expense List";
        if (subPanelId === 'sub3_3') title = "Expense Categories";
        if (subPanelId === 'sub4_1') title = "Inventory List";
        if (subPanelId === 'sub4_2') title = "Expiry & Stock";
        if (subPanelId === 'sub4_3') title = "Stock Adjust";
        if (subPanelId === 'sub8_1') title = "General Report";
        if (subPanelId === 'sub8_2') title = "Daily Report";
        if (subPanelId === 'sub8_3') title = "Monthly Report";

        document.getElementById('currentMobileTabTitle').innerText = title;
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
    const optText = type === 'medicine' ? '' : '(Optional)';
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

                if (phData.darkMode) {
                    document.body.classList.remove('dark-mode');
                    const darkToggle = document.getElementById('settingDarkMode');
                    if(darkToggle) darkToggle.checked = true;
                }
                applyLanguage(phData.language || 'am');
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

window.previewLanguage = function(lang) { applyLanguage(lang); };
try {
    const savedLang = localStorage.getItem('hanitech_lang');
    if (savedLang) { window.currentLang = savedLang; }
    else { window.currentLang = 'am'; }
} catch(e) { window.currentLang = 'am'; }

const autoTranslations = {
    "Medicine": "መድኃኒት", "Sales": "ሽያጭ", "Expenses": "ወጪዎች", "Inventory": "ክምችት", "Dashboard": "ዳሽቦርድ", "Reports": "ሪፖርቶች", "Settings": "ሴቲንግ", "Credit": "ክሬዲት",
    "Medicine List": "የመድኃኒት ዝርዝር", "Add Medicine": "መድኃኒት ጨምር", "Categories": "ምድቦች",
    "New Sale": "አዲስ ሽያጭ", "Quick Sale": "ፈጣን ሽያጭ", "Sales History": "የሽያጭ ታሪክ",
    "Daily Expense": "ዕለታዊ ወጪ", "Fixed Expense": "ቋሚ ወጪ", "Expense List": "የወጪ ዝርዝር",
    "Inventory List": "የክምችት ዝርዝር", "Expiry & Low Stock": "ጊዜ ማለፍ እና ክምችት", "Stock Adjust": "ክምችት አስተካክል", "Purchase History": "የግዢ ታሪክ", "Auto Re-order": "ራስ-ሰር ማዘዣ",
    "General Report": "አጠቃላይ ሪፖርት", "Daily Report": "ዕለታዊ ሪፖርት", "Monthly Report": "ወርሃዊ ሪፖርት",
    "Credit Management": "ክሬዲት አስተዳደር",
    "Sign Out": "ውጣ", "Branch": "ቅርንጫፍ", "Type": "ዓይነት", "Category": "ምድብ", "Sub Cat": "ንዑስ ምድብ",
    "Item Name": "የዕቃ ስም", "Batch": "ባች", "Exp Date": "የሚያልቅበት ቀን", "Supplier": "አቅራቢ",
    "Cost": "የግዢ ዋጋ", "Price": "የሽያጭ ዋጋ", "Qty": "ብዛት", "Action": "ተግባር",
    "All Types": "ሁሉም ዓይነቶች", "All Branches": "ሁሉም ቅርንጫፎች",
    "Show": "አሳይ", "entries": "መዝገቦች", "Page": "ገጽ", "Prev": "ቀዳሚ", "Next": "ቀጣይ",
    "Revenue": "ገቢ", "Profit": "ትርፍ", "Net Profit": "ትርፍ", "Transactions": "ግብይቶች",
    "Save": "አስቀምጥ", "Delete": "አጥፋ", "Edit": "አስተካክል", "Close": "ዝጋ", "Print": "አትም", "Search": "ፈልግ"
};

function applyLanguage(lang) {
    window.currentLang = lang;
    try { localStorage.setItem('hanitech_lang', lang); } catch (e) {}

    const menuTranslations = {
        am: { med: "መድኃኒት", sell: "ሽያጭ", exp: "ወጪዎች", inv: "ክምችት", dash: "ዳሽቦርድ", rep: "ሪፖርቶች", settings: "ሴቲንግ", credit: "ክሬዲት" },
        en: { med: "Medicine", sell: "Sales", exp: "Expenses", inv: "Inventory", dash: "Dashboard", rep: "Reports", settings: "Settings", credit: "Credit" }
    };
    const t = menuTranslations[lang] || menuTranslations['en'];

    document.querySelectorAll('[data-lang="med"]').forEach(el => el.innerText = t.med);
    document.querySelectorAll('[data-lang="sell"]').forEach(el => el.innerText = t.sell);
    document.querySelectorAll('[data-lang="exp"]').forEach(el => el.innerText = t.exp);
    document.querySelectorAll('[data-lang="inv"]').forEach(el => el.innerText = t.inv);
    document.querySelectorAll('[data-lang="dash"]').forEach(el => el.innerText = t.dash);
    document.querySelectorAll('[data-lang="rep"]').forEach(el => el.innerText = t.rep);
    document.querySelectorAll('[data-lang="settings"]').forEach(el => el.innerText = t.settings);
    document.querySelectorAll('[data-lang="credit"]').forEach(el => el.innerText = t.credit);

    const subMenus = document.querySelectorAll('.sub-menu label');
    subMenus.forEach(el => {
        let text = el.innerText.replace(/[^\w\s&]/g, '').trim();
        if(!text) {
            text = el.innerHTML.replace(/<[^>]*>?/gm, '').trim();
        }
        if (lang === 'am' && autoTranslations[text]) {
            el.innerHTML = el.innerHTML.replace(text, autoTranslations[text]);
        } else if (lang === 'en') {
            const reverseText = Object.keys(autoTranslations).find(key => autoTranslations[key] === text);
            if (reverseText) {
                el.innerHTML = el.innerHTML.replace(text, reverseText);
            }
        }
    });

    if(document.getElementById('modernMobileMenu') && document.getElementById('modernMobileMenu').classList.contains('open')) {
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
    if (isDark) document.body.classList.remove('dark-mode');
    else document.body.classList.remove('dark-mode');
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
            document.getElementById('settingLanguage').value = data.language || 'am';
            document.getElementById('settingDarkMode').checked = data.darkMode || false;
            document.getElementById('settingStockLimit').value = data.lowStockThreshold || 10;
            document.getElementById('settingExpiryLimit').value = data.expiryAlertThreshold || 30;
            applyLanguage(data.language || 'am');
            toggleDarkMode(false);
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
    const darkMode = document.getElementById('settingDarkMode').checked;
    try {
        await updateDoc(doc(db, 'pharmacies', currentUserPharmacyId), { currency, language, darkMode });
        logActivity(`updated system preferences`);
        applyLanguage(language); toggleDarkMode(false);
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

window.restoreData = function(event) { alert('Restore feature coming soon'); };

window.resetAllData = async function() {
    if (!confirm('🚨 እርግጠኛ ነህ? ይህ ድርጊት ሁሉንም መድኃኒቶች፣ ሽያጮች፣ ወጪዎች እና ደንበኞችን በቋሚነት ያጠፋል!')) return;
    if (!confirm('የመጨረሻ ማረጋገጫ: ዳታውን ለመሰረዝ እርግጠኛ ነህ?')) return;
    try {
        const collectionsToDelete = ['medicines', 'sales', 'quickSales', 'expenses', 'fixedExpenses', 'creditPayments'];
        let totalDeleted = 0;
        for (const colName of collectionsToDelete) {
            const q = query(collection(db, colName), where('pharmacyId', '==', currentUserPharmacyId));
            const snap = await getDocs(q);
            let batch = writeBatch(db); let count = 0;
            for (const docSnap of snap.docs) {
                batch.delete(doc(db, colName, docSnap.id)); count++; totalDeleted++;
                if (count === 500) { await batch.commit(); batch = writeBatch(db); count = 0; }
            }
            if (count > 0) await batch.commit();
        }
        alert(`✅ ሁሉም ዳታ ተሰርዟል! (${totalDeleted} መዝገቦች)`);
        logActivity(`system data reset`);
        location.reload();
    } catch (e) { alert('Error deleting data: ' + e.message); }
};

window.printReceipt = function(saleId) {
    const sale = allSales.find(s => s.id === saleId);
    if (!sale) { alert('Sale not found'); return; }
    const phName = document.getElementById('hdrPharmacyName').innerText;
    const receiptHtml = `
        <div style="text-align:center; margin-bottom: 20px;"><h2 style="font-size: 20px; font-weight: bold; margin-bottom: 5px;">${phName}</h2><p style="font-size: 12px; margin: 0;">Receipt</p></div>
        <div style="border-bottom: 1px dashed #000; margin-bottom: 10px; padding-bottom: 10px;">
            <p style="margin: 2px 0; font-size: 12px;">Date: ${sale.date}</p>
            <p style="margin: 2px 0; font-size: 12px;">Receipt No: ${sale.receipt || sale.id.slice(-6).toUpperCase()}</p>
            <p style="margin: 2px 0; font-size: 12px;">Customer: ${sale.customer || 'Walk-in'}</p>
        </div>
        <table style="width: 100%; font-size: 12px; margin-bottom: 10px;">
            <thead><tr style="border-bottom: 1px dashed #000;"><th style="text-align: left; padding-bottom: 5px;">Item</th><th style="text-align: center; padding-bottom: 5px;">Qty</th><th style="text-align: right; padding-bottom: 5px;">Total</th></tr></thead>
            <tbody><tr><td style="padding-top: 5px;">${sale.medicineName}</td><td style="text-align: center; padding-top: 5px;">${sale.quantity}</td><td style="text-align: right; padding-top: 5px;">${sale.total.toFixed(2)}</td></tr></tbody>
        </table>
        <div style="border-top: 1px dashed #000; padding-top: 10px; font-size: 12px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Subtotal:</span><strong>${sale.total.toFixed(2)} ETB</strong></div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Paid:</span><strong>${(sale.paidAmount !== undefined ? sale.paidAmount : sale.total).toFixed(2)} ETB</strong></div>
            ${sale.paidAmount !== undefined && sale.paidAmount < sale.total ? `<div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Unpaid (Credit):</span><strong>${(sale.total - sale.paidAmount).toFixed(2)} ETB</strong></div>` : ''}
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Payment Method:</span><strong style="text-transform: uppercase;">${sale.paymentMethod}</strong></div>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 11px;"><p>Thank you for your business!</p><p>Powered by Hሃ HaniTech</p></div>
    `;
    document.getElementById('printableReceipt').innerHTML = receiptHtml;
    document.getElementById('receiptModal').classList.add('open');
};

window.startScanner = function() {
    document.getElementById('barcodeModal').classList.add('open');
    const container = document.getElementById('scannerContainer');
    container.innerHTML = '';
    codeReader = new ZXing.BrowserMultiFormatReader();
    codeReader.decodeFromVideoDevice(null, 'scannerContainer', (result, err) => {
        if (result) {
            const barcodeText = result.text;
            stopScanner();
            document.getElementById('barcodeModal').classList.remove('open');
            const med = allMedicines.find(m => m.barcode === barcodeText || m.name === barcodeText || m.batch === barcodeText);
            if (med) { addToCart(med.id, 1); }
            else { alert(`⚠️ Barcode "${barcodeText}" ከምንም መድኃኒት ጋር አልተገናኘም።`); }
        }
    });
};

window.stopScanner = function() {
    if (codeReader) { codeReader.reset(); codeReader = null; }
};

window.showCustomerProfile = function(customerName) {
    const modalBody = document.getElementById('customerModalBody');
    const cSales = allSales.filter(s => s.customer === customerName);
    let totalDebt = 0; let historyHtml = '';
    cSales.sort((a,b) => new Date(b.date) - new Date(a.date));
    cSales.forEach(s => {
        const paid = s.paidAmount !== undefined ? s.paidAmount : s.total;
        const unpaid = s.total - paid;
        if (unpaid > 0) totalDebt += unpaid;
        historyHtml += `<div style="padding: 12px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between;"><div><div style="font-weight: 600; color: var(--text-main);">${s.medicineName}</div><div style="font-size: 12px; color: var(--text-muted);">${s.date} | Qty: ${s.quantity}</div></div><div style="text-align: right;"><div style="font-weight: 700; color: #d97706;">${paid.toFixed(2)} ETB</div>${unpaid > 0 ? `<div style="font-size: 11px; color: #ef4444;">Debt: ${unpaid.toFixed(2)}</div>` : ''}</div></div>`;
    });
    modalBody.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;"><div style="width: 60px; height: 60px; border-radius: 50%; background: rgba(255, 209, 0, 0.25); color: #111827; display: flex; align-items: center; justify-content: center; font-size: 24px; margin: 0 auto 10px;">👤</div><h3 style="font-size: 18px; font-weight: 800; margin-bottom: 5px;">${customerName}</h3></div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
            <div style="background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 15px; text-align: center;"><div style="font-size: 12px; color: var(--text-muted);">Total Purchases</div><div style="font-size: 18px; font-weight: 800; color: var(--text-main);">${cSales.length}</div></div>
            <div style="background: rgba(239, 68, 68, 0.05); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 8px; padding: 15px; text-align: center;"><div style="font-size: 12px; color: #ef4444;">Current Debt</div><div style="font-size: 18px; font-weight: 800; color: #ef4444;">${totalDebt.toFixed(2)} ETB</div></div>
        </div>
        <h4 style="font-size: 14px; font-weight: 700; margin-bottom: 10px; border-bottom: 1px solid var(--border); padding-bottom: 10px;">📜 Purchase History</h4>
        <div style="max-height: 300px; overflow-y: auto;">${historyHtml || '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No purchases found.</p>'}</div>
    `;
    document.getElementById('customerModal').classList.add('open');
};

window.populateTransferMedSelect = function() {
    const fromBranch = document.getElementById('transferFromBranch')?.value;
    const searchVal = (document.getElementById('transferSearchInput')?.value || '').toLowerCase();
    const sel = document.getElementById('transferMedId'); if(!sel) return;

    sel.innerHTML = '<option value="">-- Select Item --</option>';
    let filtered = allMedicines.filter(m => m.quantity > 0);

    if (fromBranch && fromBranch !== 'all') filtered = filtered.filter(m => m.branch === fromBranch);

    if (searchVal) {
        filtered = filtered.filter(m =>
            (m.name||'').toLowerCase().includes(searchVal) ||
            (m.batch||'').toLowerCase().includes(searchVal)
        );
    }

    filtered.forEach(m => {
        sel.innerHTML += `<option value="${m.id}">${m.name} (${m.branch || 'Main'}) - Batch: ${m.batch || '-'} - Qty: ${m.quantity}</option>`;
    });
};

window.transferStock = async function() {
    const fromBranch = document.getElementById('transferFromBranch').value;
    const toBranch = document.getElementById('transferToBranch').value;
    const medId = document.getElementById('transferMedId').value;
    const qty = parseInt(document.getElementById('transferQty').value);
    if (!fromBranch || !toBranch || !medId || isNaN(qty) || qty <= 0) { alert('Fill all fields correctly'); return; }
    if (fromBranch === toBranch) { alert('Cannot transfer to same branch'); return; }
    const med = allMedicines.find(m => m.id === medId);
    if (!med) return;
    if (med.quantity < qty) { alert('Not enough stock'); return; }
    try {
        await updateDoc(doc(db, 'medicines', medId), { quantity: increment(-qty) });
        const existingInDest = allMedicines.find(m => m.name === med.name && m.batch === med.batch && m.branch === toBranch);
        if (existingInDest) { await updateDoc(doc(db, 'medicines', existingInDest.id), { quantity: increment(qty) }); }
        else { await addDoc(collection(db, 'medicines'), { type: med.type, category: med.category, subcategory: med.subcategory, name: med.name, batch: med.batch, expiry: med.expiry, supplier: med.supplier, cost: med.cost, price: med.price, quantity: qty, branch: toBranch, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId }); }
        logActivity(`transferred ${qty} units of ${med.name} from ${fromBranch} to ${toBranch}`);
        alert(`✅ Transferred ${qty} units!`);
        document.getElementById('transferQty').value = '';
    } catch(e) { alert('Error: ' + e.message); }
};

async function loadCategories() {
    try {
        const snap = await getDocs(query(collection(db, 'categories'), where('pharmacyId', '==', currentUserPharmacyId)));
        allCategories = []; allSubcategories = {};
        const catList = document.getElementById('categoryList'); if(catList) catList.innerHTML = '';
        const invCatList = document.getElementById('filterCategoryInv'); if(invCatList) invCatList.innerHTML = '<option value="all">All Categories</option>';
        const catPromises = [];
        snap.forEach(doc => {
            const catName = doc.data().name;
            allCategories.push(catName);
            if(catList) catList.innerHTML += `<option value="${catName}">`;
            if(invCatList) invCatList.innerHTML += `<option value="${catName}">${catName}</option>`;
            catPromises.push(loadSubcategoriesForCategory(catName));
        });
        await Promise.all(catPromises); renderCategoryList(); loadSubcategoriesForSelectedCategory();
    } catch(e) { console.error(e); }
}

async function loadSubcategoriesForCategory(catName) {
    try {
        const snap = await getDocs(query(collection(db, 'subcategories'), where('pharmacyId', '==', currentUserPharmacyId), where('categoryName', '==', catName)));
        allSubcategories[catName] = []; snap.forEach(doc => { allSubcategories[catName].push({ id: doc.id, ...doc.data() }); });
    } catch(e) { console.error(e); }
}

window.loadSubcategoriesForSelectedCategory = function() {
    const catName = document.getElementById('medCategory').value;
    const subList = document.getElementById('subCategoryList'); if(!subList) return;
    subList.innerHTML = '';
    if (catName && allSubcategories[catName]) allSubcategories[catName].forEach(sub => { subList.innerHTML += `<option value="${sub.name}">`; });
};

function renderCategoryList() {
    const tableBody = document.getElementById('catTableBody'); if(!tableBody) return;
    const rowsPerPage = parseInt(document.getElementById('catRowsPerPage').value) || 10;
    if(allCategories.length === 0) { tableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No categories found.</td></tr>'; document.getElementById('catPageInfo').innerText = `Page 1 of 1`; return; }
    const totalPages = Math.ceil(allCategories.length / rowsPerPage);
    if(catPage > totalPages) catPage = totalPages;
    if(catPage < 1) catPage = 1;
    const start = (catPage - 1) * rowsPerPage;
    const paginated = allCategories.slice(start, start + rowsPerPage);
    let htmlTable = '';
    paginated.forEach(c => {
        const subsHtml = (allSubcategories[c] || []).map(sub => `<span style="font-size:11px; margin:2px; background:var(--border); padding:2px 6px; border-radius:4px; display:inline-block;">${sub.name} <span onclick="deleteSubcategory('${c}', '${sub.id}', '${sub.name}')" style="cursor:pointer; color:#ef4444; font-weight:bold;">×</span></span>`).join('');
        htmlTable += `<tr><td><strong>${c}</strong></td><td>${subsHtml || '-'}</td><td><button class="action-btn btn-delete" onclick="deleteCategory('${c}')">🗑️ Delete</button></td></tr>`;
    });
    tableBody.innerHTML = htmlTable;
    document.getElementById('catPageInfo').innerText = `Page ${catPage} of ${totalPages}`;
    document.getElementById('btnPrevCat').disabled = catPage === 1;
    document.getElementById('btnNextCat').disabled = catPage === totalPages;
}

window.changeCatPage = function(dir) { catPage += dir; renderCategoryList(); };

window.addCategoryWithSub = async function() {
    const catName = document.getElementById('newCat').value.trim();
    const subName = document.getElementById('newSubCatDirect').value.trim();
    if(!catName) return alert('Please enter a main category name');
    try {
        await setDoc(doc(db, 'categories', currentUserPharmacyId + '_' + catName), { name: catName, pharmacyId: currentUserPharmacyId });
        if(subName) await addDoc(collection(db, 'subcategories'), { name: subName, categoryName: catName, pharmacyId: currentUserPharmacyId });
        document.getElementById('newCat').value = ''; document.getElementById('newSubCatDirect').value = '';
        loadCategories(); logActivity(`added new category: ${catName}`); alert('✅ Category added!');
    } catch(e) { alert(e.message); }
};

window.deleteCategory = async function(name) {
    if(!confirm('Delete this category and all its subcategories?')) return;
    try { await deleteDoc(doc(db, 'categories', currentUserPharmacyId + '_' + name)); const subs = allSubcategories[name] || []; for(let s of subs) { await deleteDoc(doc(db, 'subcategories', s.id)); } loadCategories(); logActivity(`deleted category: ${name}`); } catch(e) { alert(e.message); }
};

window.deleteSubcategory = async function(catName, subId, subName) {
    if(!confirm('Delete this subcategory?')) return;
    try { await deleteDoc(doc(db, 'subcategories', subId)); loadCategories(); } catch(e) { alert(e.message); }
};

async function loadExpCategories() {
    try {
        const snap = await getDocs(query(collection(db, 'expenseCategories'), where('pharmacyId', '==', currentUserPharmacyId)));
        allExpCategories = [];
        const select = document.getElementById('expCat'); if(select) select.innerHTML = '<option value="">-- Select Category --</option>';
        const fixSelect = document.getElementById('fixCat'); if(fixSelect) fixSelect.innerHTML = '<option value="">-- Select Category --</option>';
        const listCat = document.getElementById('listFilterCategory'); if(listCat) listCat.innerHTML = '<option value="all">All Categories</option>';
        snap.forEach(doc => {
            const catName = doc.data().name;
            allExpCategories.push(catName);
            if(select) select.innerHTML += `<option value="${catName}">${catName}</option>`;
            if(fixSelect) fixSelect.innerHTML += `<option value="${catName}">${catName}</option>`;
            if(listCat) listCat.innerHTML += `<option value="${catName}">${catName}</option>`;
        });
        renderExpCatList();
    } catch(e) { console.error(e); }
}

function renderExpCatList() {
    const listEl = document.getElementById('expCatListDisplay'); if(!listEl) return;
    if(allExpCategories.length === 0) { listEl.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">No categories.</p>'; return; }
    listEl.innerHTML = allExpCategories.map(c => `<span style="background:var(--border); padding:4px 8px; border-radius:4px; margin:2px; display:inline-block;">${c} <span onclick="deleteExpCategory('${c}')" style="cursor:pointer; color:#ef4444; font-weight:bold;">×</span></span>`).join('');
}

window.addExpCategory = async function() {
    const name = document.getElementById('newExpCat').value.trim(); if(!name) return alert('Enter name');
    try { await setDoc(doc(db, 'expenseCategories', currentUserPharmacyId + '_' + name), { name, pharmacyId: currentUserPharmacyId }); document.getElementById('newExpCat').value = ''; loadExpCategories(); } catch(e) { alert(e.message); }
};

window.deleteExpCategory = async function(name) {
    if(!confirm('Delete this category?')) return;
    try { await deleteDoc(doc(db, 'expenseCategories', currentUserPharmacyId + '_' + name)); loadExpCategories(); } catch(e) { alert(e.message); }
};

async function loadBranches() {
    try {
        const snap = await getDocs(query(collection(db, 'branches'), where('pharmacyId', '==', currentUserPharmacyId)));
        allBranches = [];
        const selects = ['sellBranch', 'expBranch', 'quickBranch', 'dailyReportBranch', 'monthlyReportBranch', 'filterBranchInv', 'medBranch', 'dashBranchFilter', 'repBranchFilter', 'filterBranchSalesHistory', 'fixBranch', 'filterBranchAlert', 'adjustBranch', 'filterBranchCredit', 'creditBranchSelect', 'quickBulkBranch', 'listFilterBranch', 'transferFromBranch', 'transferToBranch', 'filterBranchMed', 'empBranch'];
        selects.forEach(id => { const sel = document.getElementById(id); if (sel) sel.innerHTML = '<option value="all">All Branches</option>'; });
        snap.forEach(doc => { const bName = doc.data().name; allBranches.push(bName); selects.forEach(id => { const sel = document.getElementById(id); if (sel) sel.innerHTML += `<option value="${bName}">${bName}</option>`; }); });
        renderBranchList();
    } catch(e) { console.error(e); }
}

function renderBranchList() {
    const listEl = document.getElementById('branchListDisplay'); if(!listEl) return;
    if(allBranches.length === 0) { listEl.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">No branches.</p>'; return; }
    listEl.innerHTML = allBranches.map(c => `<span style="background:var(--border); padding:4px 8px; border-radius:4px; margin:2px; display:inline-block;">${c} <span onclick="deleteBranch('${c}')" style="cursor:pointer; color:#ef4444; font-weight:bold;">×</span></span>`).join('');
}

window.addBranch = async function() {
    const name = document.getElementById('newBranch').value.trim(); if(!name) return alert('Enter name');
    try { await setDoc(doc(db, 'branches', currentUserPharmacyId + '_' + name), { name, pharmacyId: currentUserPharmacyId }); document.getElementById('newBranch').value = ''; loadBranches(); logActivity(`added new branch: ${name}`); } catch(e) { alert(e.message); }
};

window.deleteBranch = async function(name) {
    if(!confirm('Delete this branch?')) return;
    try { await deleteDoc(doc(db, 'branches', currentUserPharmacyId + '_' + name)); loadBranches(); logActivity(`deleted branch: ${name}`); } catch(e) { alert(e.message); }
};

async function loadCustomers() {
    try {
        const snap = await getDocs(query(collection(db, 'customers'), where('pharmacyId', '==', currentUserPharmacyId)));
        allCustomers = [];
        const saleCustList = document.getElementById('saleCustomerList'); if(saleCustList) saleCustList.innerHTML = '';
        snap.forEach(doc => {
            const cName = doc.data().name;
            allCustomers.push(cName);
            if(saleCustList) saleCustList.innerHTML += `<option value="${cName}">`;
        });
        renderCustomerList(); populateCreditCustomerSelect();
    } catch(e) { console.error(e); }
}

function renderCustomerList() {
    const listEl = document.getElementById('customerListDisplay'); if(!listEl) return;
    if(allCustomers.length === 0) { listEl.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">No customers.</p>'; return; }
    listEl.innerHTML = allCustomers.map(c => `<span style="background:var(--border); padding:4px 8px; border-radius:4px; margin:2px; display:inline-block;">${c} <span onclick="deleteCustomer('${c}')" style="cursor:pointer; color:#ef4444; font-weight:bold;">×</span></span>`).join('');
}

window.addCustomer = async function() {
    const name = document.getElementById('newCustomer').value.trim(); if(!name) return alert('Enter name');
    try { await setDoc(doc(db, 'customers', currentUserPharmacyId + '_' + name), { name, pharmacyId: currentUserPharmacyId }); document.getElementById('newCustomer').value = ''; loadCustomers(); } catch(e) { alert(e.message); }
};

window.deleteCustomer = async function(name) {
    if(!confirm('Delete this customer?')) return;
    try { await deleteDoc(doc(db, 'customers', currentUserPharmacyId + '_' + name)); loadCustomers(); } catch(e) { alert(e.message); }
};

window.addMedicine = async function() {
    const type = document.getElementById('medType').value;
    const category = document.getElementById('medCategory').value.trim();
    const subcategory = document.getElementById('medSubcategory').value.trim() || '-';
    const name = document.getElementById('medName').value.trim();
    const barcode = document.getElementById('medBarcode').value.trim() || '';
    const batch = document.getElementById('medBatch').value.trim() || '-';
    const expiry = document.getElementById('medExpiry').value.trim() || '-';
    const supplier = document.getElementById('medSupplier').value.trim() || '-';
    const cost = parseFloat(document.getElementById('medCost').value);
    const price = parseFloat(document.getElementById('medPrice').value);
    const quantity = parseInt(document.getElementById('medQty').value);
    const branch = document.getElementById('medBranch').value || 'Main';

    if(!category || !name || isNaN(cost) || isNaN(price) || isNaN(quantity)) { alert('⚠️ እባክህ የዕቃ ስም፣ ምድብ፣ የግዢ ዋጋ፣ የሽያጭ ዋጋ እና ብዛት ሙላ።'); return; }
    if(type === 'medicine') {
        if(!document.getElementById('medBatch').value.trim() || !document.getElementById('medExpiry').value.trim() || !document.getElementById('medSupplier').value.trim()) {
            alert('⚠️ ለመድኃኒት Batch No፣ Exp Date እና Supplier ማስገባት ግድ ነው።'); return;
        }
    }

    const btnSave = document.getElementById('btnSaveMed');
    if(btnSave) { btnSave.innerText = '⏳ በመቀመጥ ላይ...'; btnSave.disabled = true; }

    try {
        await addDoc(collection(db, 'medicines'), {
            type, category, subcategory, name, barcode, batch, expiry, supplier, cost, price, quantity, branch,
            createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId
        });
        logActivity(`added item: ${name} (${quantity} units)`);
        alert('✅ በተሳካ ሁኔታ ተመዝግቧል!');
        document.getElementById('medCategory').value = ''; document.getElementById('medSubcategory').value = '';
        document.getElementById('medName').value = ''; document.getElementById('medBarcode').value = '';
        document.getElementById('medBatch').value = ''; document.getElementById('medExpiry').value = '';
        document.getElementById('medSupplier').value = ''; document.getElementById('medCost').value = '';
        document.getElementById('medPrice').value = ''; document.getElementById('medQty').value = '';
    } catch(e) { alert('Error: ' + e.message); }
    finally {
        if(btnSave) { btnSave.innerText = '💾 Save Medicine'; btnSave.disabled = false; }
    }
};

function renderMedList() {
    const tbody = document.getElementById('medTableBody'); if(!tbody) return;
    const searchVal = (document.getElementById('searchMedList')?.value || '').toLowerCase();
    const filterType = document.getElementById('filterTypeMed')?.value || 'all';
    const filterBranch = document.getElementById('filterBranchMed')?.value || 'all';
    const rowsPerPage = parseInt(document.getElementById('medRowsPerPage')?.value) || 10;

    let filtered = allMedicines;
    if (filterType !== 'all') filtered = filtered.filter(m => m.type === filterType);
    if (filterBranch !== 'all') filtered = filtered.filter(m => m.branch === filterBranch);
    if (searchVal) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(searchVal) || (m.batch||'').toLowerCase().includes(searchVal));

    const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
    if(medPage > totalPages) medPage = totalPages; if(medPage < 1) medPage = 1;
    const paginated = filtered.slice((medPage - 1) * rowsPerPage, medPage * rowsPerPage);

    let html = '';
    if(paginated.length === 0) html = '<tr><td colspan="12" style="text-align:center;">No records found.</td></tr>';
    else paginated.forEach(m => {
        const typeLabel = m.type === 'medicine' ? '💊 Med' : (m.type === 'cosmetic' ? '🧴 Cosm' : (m.type === 'medical_equipment' ? '🩺 Equip' : (m.type || '💊 Med')));
        html += `<tr><td>${m.branch||'-'}</td><td>${typeLabel}</td><td>${m.category||'-'}</td><td>${m.subcategory||'-'}</td><td><strong>${m.name}</strong></td><td>${m.batch||'-'}</td><td>${m.expiry||'-'}</td><td>${m.supplier||'-'}</td><td>${m.cost||0}</td><td>${m.price||0}</td><td><strong>${m.quantity||0}</strong></td><td><button class="action-btn btn-delete" onclick="deleteMed('${m.id}', '${m.name}')">🗑️</button></td></tr>`;
    });
    tbody.innerHTML = html;
    document.getElementById('medPageInfo').innerText = `Page ${medPage} of ${totalPages}`;
    document.getElementById('btnPrevMed').disabled = medPage === 1; document.getElementById('btnNextMed').disabled = medPage === totalPages;
}

window.changeMedPage = function(dir) { medPage += dir; renderMedList(); };

window.deleteMed = async function(id, name) {
    if(!confirm('Delete item?')) return;
    try { await deleteDoc(doc(db, 'medicines', id)); logActivity(`deleted medicine: ${name}`); } catch(e) { alert(e.message); }
};

function renderSellProducts() {
    const grid = document.getElementById('sellProductList'); if(!grid) return;
    const searchVal = (document.getElementById('searchSellInput')?.value || '').toLowerCase();
    const filterContainer = document.getElementById('categoryFilters');
    const selectedBranch = document.getElementById('sellBranch')?.value;

    let branchFiltered = allMedicines.filter(m => m.quantity > 0);
    if (selectedBranch && selectedBranch !== 'all') branchFiltered = branchFiltered.filter(m => m.branch === selectedBranch);

    const uniqueCategories = ['all', ...new Set(branchFiltered.map(m => m.category).filter(Boolean))];
    if(filterContainer) {
        filterContainer.innerHTML = uniqueCategories.map(cat => `<button onclick="currentCategoryFilter = '${cat}'; posPage = 1; renderSellProducts();" style="padding: 6px 12px; border-radius: 20px; border: 1px solid ${currentCategoryFilter === cat ? '#FFD100' : 'var(--border)'}; background: ${currentCategoryFilter === cat ? '#FFD100' : 'var(--card-bg)'}; color: ${currentCategoryFilter === cat ? '#111827' : 'var(--text-main)'}; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;">${cat === 'all' ? 'All Categories' : cat}</button>`).join('');
    }

    let filtered = branchFiltered;
    if (currentCategoryFilter !== 'all') filtered = filtered.filter(m => m.category === currentCategoryFilter);
    if (searchVal) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(searchVal) || (m.batch||'').toLowerCase().includes(searchVal) || (m.barcode||'').toLowerCase().includes(searchVal));

    if(filtered.length === 0) {
        grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">No products in stock.</div>';
        document.getElementById('posPageInfo').innerText = 'Page 0 of 0';
        document.getElementById('btnPrevPos').disabled = true; document.getElementById('btnNextPos').disabled = true;
        return;
    }

    const posRowsPerPage = window.innerWidth <= 768 ? 10 : 12;
    const totalPages = Math.ceil(filtered.length / posRowsPerPage) || 1;
    if(posPage > totalPages) posPage = totalPages; if(posPage < 1) posPage = 1;
    const paginated = filtered.slice((posPage - 1) * posRowsPerPage, posPage * posRowsPerPage);

    let html = '';
    paginated.forEach(m => {
        html += `<div class="product-card" onclick="addToCart('${m.id}', 1)"><div><div class="p-name">${m.name}</div><div class="p-meta">Batch: ${m.batch||'-'} | Stock: ${m.quantity} (${m.branch||'Main'})</div></div><div class="p-price">${m.price} ETB</div></div>`;
    });
    grid.innerHTML = html;
    document.getElementById('posPageInfo').innerText = `Page ${posPage} of ${totalPages}`;
    document.getElementById('btnPrevPos').disabled = posPage === 1; document.getElementById('btnNextPos').disabled = posPage === totalPages;
}

window.changePosPage = function(dir) { posPage += dir; renderSellProducts(); };

window.addToCart = function(medId, qtyToAdd) {
    const med = allMedicines.find(m => m.id === medId); if(!med) return;
    const existing = cart.find(c => c.id === medId);
    if(existing) { if(existing.qty + qtyToAdd > med.quantity) { alert('⚠️ በክምችት ያለው ብዛት በቂ አይደለም!'); return; } existing.qty += qtyToAdd; }
    else { if(qtyToAdd > med.quantity) { alert('⚠️ በክምችት ያለው ብዛት በቂ አይደለም!'); return; } cart.push({ id: med.id, name: med.name, price: med.price, cost: med.cost, qty: qtyToAdd, branch: med.branch || 'Main' }); }
    renderCart();
};

window.renderCart = function() {
    const list = document.getElementById('cartList'); const totalEl = document.getElementById('cartTotal'); if(!list || !totalEl) return;
    if(cart.length === 0) { list.innerHTML = '<div style="text-align: center; padding: 40px 20px; color: var(--text-muted);">Cart is empty.</div>'; totalEl.innerText = '0.00 ETB'; return; }
    let html = ''; let total = 0;
    cart.forEach(item => {
        const lineTotal = item.price * item.qty; total += lineTotal;
        html += `<div class="cart-item"><div class="ci-info"><div class="ci-name">${item.name}</div><div class="ci-price">${item.price} ETB</div></div><div class="ci-qty"><button onclick="updateCartQty('${item.id}', -1)">-</button><span>${item.qty}</span><button onclick="updateCartQty('${item.id}', 1)">+</button></div><div class="ci-total">${lineTotal.toFixed(2)}</div><span class="ci-del" onclick="removeCartItem('${item.id}')">×</span></div>`;
    });
    list.innerHTML = html; totalEl.innerText = `${total.toFixed(2)} ETB`;
};

window.updateCartQty = function(medId, change) {
    const item = cart.find(c => c.id === medId); if(!item) return;
    const med = allMedicines.find(m => m.id === medId);
    if(change > 0 && item.qty + 1 > med.quantity) { alert('⚠️ በክምችት ያለው ብዛት በቂ አይደለም!'); return; }
    item.qty += change; if(item.qty <= 0) removeCartItem(medId); else renderCart();
};

window.removeCartItem = function(medId) { cart = cart.filter(c => c.id !== medId); renderCart(); };
window.clearCart = function() { cart = []; renderCart(); };

window.toggleCreditFields = function() {
    const method = document.getElementById('sellPaymentMethod').value;
    document.getElementById('creditFields').style.display = method === 'credit' ? 'block' : 'none';
};

window.completeSale = async function(event) {
    if(cart.length === 0) { alert('⚠️ ጋሪው ባዶ ነው። እባክህ ዕቃ ምረጥ።'); return; }
    const date = document.getElementById('sellDate').value;
    let branch = document.getElementById('sellBranch').value;
    const paymentMethod = document.getElementById('sellPaymentMethod').value;
    const receipt = document.getElementById('sellReceipt').value.trim();
    const customer = document.getElementById('sellCreditCustomer').value.trim() || 'Walk-in';
    const paidInput = parseFloat(document.getElementById('sellCreditPaid').value);

    const btnComplete = (event && event.target) || (window.event && window.event.target);
    if(btnComplete) { btnComplete.innerText = '⏳ በመመዝገብ ላይ...'; btnComplete.disabled = true; }

    try {
        for(let item of cart) {
            const saleTotal = item.price * item.qty;
            let paidAmount = saleTotal;
            if (paymentMethod === 'credit') {
                paidAmount = isNaN(paidInput) ? 0 : Math.min(paidInput, saleTotal);
            }
            const itemBranch = (branch && branch !== 'all') ? branch : (item.branch || 'Main');

            await addDoc(collection(db, 'sales'), {
                medicineId: item.id, medicineName: item.name, quantity: item.qty, price: item.price, cost: item.cost,
                total: saleTotal, paidAmount: paidAmount, paymentMethod, customer, receipt, date, branch: itemBranch,
                createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId
            });
            await updateDoc(doc(db, 'medicines', item.id), { quantity: increment(-item.qty) });
            logActivity(`sold ${item.qty} x ${item.name} (${saleTotal.toFixed(2)} ETB)`);
        }
        alert('✅ ሽያጩ በተሳካ ሁኔታ ተመዝግቧል!');
        clearCart();
        document.getElementById('sellCreditCustomer').value = '';
        document.getElementById('sellCreditPaid').value = '';
        document.getElementById('sellReceipt').value = '';
    } catch(e) { alert('Error completing sale: ' + e.message); }
    finally {
        if(btnComplete) { btnComplete.innerText = '💸 Complete Sale'; btnComplete.disabled = false; }
    }
};

window.addQuickSale = async function() {
    const type = document.getElementById('quickType').value;
    const amount = parseFloat(document.getElementById('quickAmount').value);
    const date = document.getElementById('quickDate').value;
    const branch = document.getElementById('quickBranch').value || 'Main';
    if(isNaN(amount) || amount <= 0 || !date) { alert('Please fill amount and date'); return; }
    try { await addDoc(collection(db, 'quickSales'), { type, amount, date, branch, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`added quick sale: ${amount} ETB`); alert('✅ Income added!'); document.getElementById('quickAmount').value = ''; } catch(e) { alert(e.message); }
};

function renderSalesHistory() {
    const listEl = document.getElementById('salesHistoryList'); if(!listEl) return;
    const filterVal = document.getElementById('filterSalesHistory')?.value || 'all';
    const filterBranch = document.getElementById('filterBranchSalesHistory')?.value || 'all';
    const startDate = document.getElementById('filterStartDate')?.value;
    const endDate = document.getElementById('filterEndDate')?.value;
    const rowsPerPage = parseInt(document.getElementById('salesHistRowsPerPage')?.value) || 10;

    let combined = [];
    if(filterVal === 'all' || filterVal === 'detail') {
        allSales.forEach(s => {
            combined.push({ id: s.id, type: 'detail', date: s.date, title: `${s.medicineName} (${s.quantity}x)`, amount: s.total, method: s.paymentMethod, branch: s.branch, timestamp: s.createdAt?.seconds || 0 });
        });
    }
    if(filterVal === 'all' || filterVal === 'quick') {
        allQuickSales.forEach(q => {
            combined.push({ id: q.id, type: 'quick', date: q.date, title: `⚡ Quick Sale (${q.type})`, amount: q.amount, method: 'cash', branch: q.branch, timestamp: q.createdAt?.seconds || 0 });
        });
    }

    if (filterBranch !== 'all') combined = combined.filter(c => c.branch === filterBranch);
    if (startDate) combined = combined.filter(c => c.date >= startDate);
    if (endDate) combined = combined.filter(c => c.date <= endDate);

    combined.sort((a, b) => new Date(b.date) - new Date(a.date) || b.timestamp - a.timestamp);

    const totalPages = Math.ceil(combined.length / rowsPerPage) || 1;
    if(salesHistPage > totalPages) salesHistPage = totalPages; if(salesHistPage < 1) salesHistPage = 1;
    const paginated = combined.slice((salesHistPage - 1) * rowsPerPage, salesHistPage * rowsPerPage);

    let html = '';
    if(paginated.length === 0) html = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No sales records found.</p>';
    else paginated.forEach(c => {
        const badge = c.type === 'detail' ? '<span style="background:rgba(255,209,0,0.25); color:#111827; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:700;">🛒 Detail</span>' : '<span style="background:rgba(59,130,246,0.15); color:#3b82f6; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:700;">⚡ Quick</span>';
        const deleteAction = c.type === 'detail' ? `deleteSale('${c.id}')` : `deleteQuickSale('${c.id}')`;
        const printBtn = c.type === 'detail' ? `<button class="action-btn btn-edit" onclick="printReceipt('${c.id}')">🖨️</button>` : '';
        html += `<div style="padding: 12px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;"><div><div style="font-weight: 600; color: var(--text-main);">${badge} ${c.title}</div><div style="font-size: 12px; color: var(--text-muted);">Date: ${c.date} | Branch: ${c.branch||'Main'} | ${c.method}</div></div><div style="display: flex; align-items: center; gap: 10px;"><strong style="color: #d97706;">${c.amount.toFixed(2)} ETB</strong>${printBtn}<button class="action-btn btn-delete" onclick="${deleteAction}">🗑️</button></div></div>`;
    });
    listEl.innerHTML = html;
    document.getElementById('salesHistPageInfo').innerText = `Page ${salesHistPage} of ${totalPages}`;
    document.getElementById('btnPrevSalesHist').disabled = salesHistPage === 1; document.getElementById('btnNextSalesHist').disabled = salesHistPage === totalPages;
}

window.changeSalesHistPage = function(dir) { salesHistPage += dir; renderSalesHistory(); };

window.deleteSale = async function(id) {
    if(!confirm('Delete this sale? Stock will be restored.')) return;
    try {
        const sale = allSales.find(s => s.id === id);
        if(sale && sale.medicineId) {
            await updateDoc(doc(db, 'medicines', sale.medicineId), { quantity: increment(sale.quantity) });
        }
        await deleteDoc(doc(db, 'sales', id));
        logActivity(`deleted sale: ${sale?.medicineName || id}`);
    } catch(e) { alert(e.message); }
};

window.deleteQuickSale = async function(id) {
    if(!confirm('Delete this quick sale?')) return;
    try { await deleteDoc(doc(db, 'quickSales', id)); logActivity(`deleted quick sale`); } catch(e) { alert(e.message); }
};

window.clearAllSales = async function() {
    if(!confirm('⚠️ Delete all sales?')) return;
    try {
        for(let s of allSales) await deleteDoc(doc(db, 'sales', s.id));
        for(let q of allQuickSales) await deleteDoc(doc(db, 'quickSales', q.id));
        alert('✅ All sales cleared!');
    } catch(e) { alert(e.message); }
};

window.addExpense = async function() {
    const category = document.getElementById('expCat').value;
    const amount = parseFloat(document.getElementById('expAmount').value);
    const date = document.getElementById('expDate').value;
    const note = document.getElementById('expNote').value.trim();
    const branch = document.getElementById('expBranch').value || 'Main';
    if(!category || isNaN(amount) || amount <= 0 || !date) { alert('Please fill category, amount, and date'); return; }
    try { await addDoc(collection(db, 'expenses'), { category, amount, date, note, branch, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`added daily expense: ${amount} ETB (${category})`); alert('✅ Expense saved!'); document.getElementById('expAmount').value = ''; document.getElementById('expNote').value = ''; } catch(e) { alert(e.message); }
};

window.addFixedExpense = async function() {
    const category = document.getElementById('fixCat').value;
    const amount = parseFloat(document.getElementById('fixAmount').value);
    const month = document.getElementById('fixMonth').value;
    const note = document.getElementById('fixNote').value.trim();
    const branch = document.getElementById('fixBranch').value || 'Main';
    if(!category || isNaN(amount) || amount <= 0 || !month) { alert('Please fill category, amount, and month'); return; }
    try { await addDoc(collection(db, 'fixedExpenses'), { category, amount, month, note, branch, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`added fixed expense: ${amount} ETB (${category})`); alert('✅ Fixed expense saved!'); document.getElementById('fixAmount').value = ''; document.getElementById('fixNote').value = ''; } catch(e) { alert(e.message); }
};

function renderAllExpensesList() {
    const listEl = document.getElementById('allExpensesListDisplay'); if(!listEl) return;
    const filterType = document.getElementById('listFilterType')?.value || 'all';
    const filterBranch = document.getElementById('listFilterBranch')?.value || 'all';
    const filterCat = document.getElementById('listFilterCategory')?.value || 'all';
    const filterDate = document.getElementById('listFilterDate')?.value;
    const filterMonth = document.getElementById('listFilterMonth')?.value;

    let combined = [];
    if(filterType === 'all' || filterType === 'daily') {
        allExpenses.forEach(e => combined.push({ id: e.id, type: 'daily', dateStr: e.date, monthStr: e.date.slice(0,7), cat: e.category, amount: e.amount, note: e.note, branch: e.branch }));
    }
    if(filterType === 'all' || filterType === 'fixed') {
        allFixed.forEach(f => combined.push({ id: f.id, type: 'fixed', dateStr: f.month + ' (Fixed)', monthStr: f.month, cat: f.category, amount: f.amount, note: f.note, branch: f.branch }));
    }

    if (filterBranch !== 'all') combined = combined.filter(c => c.branch === filterBranch);
    if (filterCat !== 'all') combined = combined.filter(c => c.cat === filterCat);
    if (filterDate) combined = combined.filter(c => c.type === 'daily' && c.dateStr === filterDate);
    if (filterMonth) combined = combined.filter(c => c.monthStr === filterMonth);

    combined.sort((a,b) => new Date(b.dateStr) - new Date(a.dateStr));

    let html = '';
    if(combined.length === 0) html = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No expenses found matching filters.</p>';
    else combined.forEach(c => {
        const badge = c.type === 'daily' ? '<span style="background:rgba(239,68,68,0.1); color:#ef4444; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:700;">📅 Daily</span>' : '<span style="background:rgba(245,158,11,0.15); color:#d97706; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:700;">🏢 Fixed</span>';
        const deleteAction = c.type === 'daily' ? `deleteExpense('${c.id}')` : `deleteFixedExpense('${c.id}')`;
        html += `<div style="padding: 12px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;"><div><div style="font-weight: 600; color: var(--text-main);">${badge} ${c.cat}</div><div style="font-size: 12px; color: var(--text-muted);">Date: ${c.dateStr} | Branch: ${c.branch||'Main'} | Note: ${c.note||'-'}</div></div><div style="display: flex; align-items: center; gap: 10px;"><strong style="color: #ef4444;">${c.amount.toFixed(2)} ETB</strong><button class="action-btn btn-delete" onclick="${deleteAction}">🗑️</button></div></div>`;
    });
    listEl.innerHTML = html;
}

window.deleteExpense = async function(id) {
    if(!confirm('Delete expense?')) return;
    try { await deleteDoc(doc(db, 'expenses', id)); logActivity(`deleted daily expense`); } catch(e) { alert(e.message); }
};

window.deleteFixedExpense = async function(id) {
    if(!confirm('Delete fixed expense?')) return;
    try { await deleteDoc(doc(db, 'fixedExpenses', id)); logActivity(`deleted fixed expense`); } catch(e) { alert(e.message); }
};

function loadInventory() {
    const listEl = document.getElementById('inventoryList'); const expEl = document.getElementById('expiryListDisplay'); const lowEl = document.getElementById('lowStockListDisplay'); const totalValEl = document.getElementById('invTotalValue'); if(!listEl) return;
    const searchVal = (document.getElementById('searchInventory')?.value || '').toLowerCase();
    const filterType = document.getElementById('filterTypeInv')?.value || 'all';
    const filterCategory = document.getElementById('filterCategoryInv')?.value || 'all';
    const filterBranch = document.getElementById('filterBranchInv')?.value || 'all';
    const invRowsPerPage = parseInt(document.getElementById('invRowsPerPage')?.value) || 10;

    let filtered = allMedicines;
    if (filterType !== 'all') filtered = filtered.filter(m => m.type === filterType);
    if (filterCategory !== 'all') filtered = filtered.filter(m => m.category === filterCategory);
    if (filterBranch !== 'all') filtered = filtered.filter(m => m.branch === filterBranch);
    if (searchVal) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(searchVal) || (m.batch||'').toLowerCase().includes(searchVal));

    let totalValue = 0; let totalRemQty = 0;
    filtered.forEach(m => { totalValue += (m.cost || 0) * (m.quantity || 0); totalRemQty += (m.quantity || 0); });
    if (totalValEl) totalValEl.innerHTML = `${totalValue.toFixed(2)} <small>ETB</small>`;
    if (document.getElementById('totalRemainingQty')) document.getElementById('totalRemainingQty').innerText = totalRemQty.toLocaleString();

    const totalPages = Math.ceil(filtered.length / invRowsPerPage) || 1;
    if(invPage > totalPages) invPage = totalPages; if(invPage < 1) invPage = 1;
    const paginated = filtered.slice((invPage - 1) * invRowsPerPage, invPage * invRowsPerPage);

    let html = '';
    if(paginated.length === 0) html = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No inventory found.</p>';
    else paginated.forEach(m => {
        const val = (m.cost || 0) * (m.quantity || 0);
        html += `<div style="padding: 12px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;"><div><div style="font-weight: 600; color: var(--text-main);">${m.name} <span style="font-size:11px; color:var(--text-muted);">(${m.branch||'Main'})</span></div><div style="font-size: 12px; color: var(--text-muted);">Batch: ${m.batch||'-'} | Exp: ${m.expiry||'-'} | Cost: ${m.cost||0} ETB</div></div><div style="text-align: right;"><strong style="color: #111827; background: #FFD100; padding: 3px 8px; border-radius: 6px;">Qty: ${m.quantity||0}</strong><div style="font-size: 11px; color: var(--text-muted); margin-top:4px;">Val: ${val.toFixed(2)}</div></div></div>`;
    });
    listEl.innerHTML = html;
    document.getElementById('invPageInfo').innerText = `Page ${invPage} of ${totalPages}`;
    document.getElementById('btnPrevInv').disabled = invPage === 1; document.getElementById('btnNextInv').disabled = invPage === totalPages;

    const searchExp = (document.getElementById('searchExpiry')?.value || '').toLowerCase();
    const filterBranchAlert = document.getElementById('filterBranchAlert')?.value || 'all';
    const today = new Date();
    const in30Days = new Date(); in30Days.setDate(today.getDate() + 30);

    let alertMeds = allMedicines;
    if (filterBranchAlert !== 'all') alertMeds = alertMeds.filter(m => m.branch === filterBranchAlert);
    if (searchExp) alertMeds = alertMeds.filter(m => (m.name||'').toLowerCase().includes(searchExp) || (m.batch||'').toLowerCase().includes(searchExp));

    let expList = alertMeds.filter(m => m.expiry && m.expiry !== '-' && !isNaN(new Date(m.expiry)) && new Date(m.expiry) <= in30Days);
    let lowList = alertMeds.filter(m => (m.quantity || 0) <= lowStockThreshold);

    const alertRows = 5;
    const totalExpPages = Math.ceil(expList.length / alertRows) || 1;
    if(expPage > totalExpPages) expPage = totalExpPages; if(expPage < 1) expPage = 1;
    const expPaginated = expList.slice((expPage - 1) * alertRows, expPage * alertRows);
    if(expEl) {
        expEl.innerHTML = expPaginated.length === 0 ? '<p style="font-size:12px; color:var(--text-muted);">None.</p>' : expPaginated.map(m => `<div style="padding: 8px; border-bottom: 1px solid var(--border); font-size: 12px;"><strong>${m.name}</strong> (Batch: ${m.batch||'-'}) - <span style="color:#ef4444; font-weight:bold;">Exp: ${m.expiry}</span></div>`).join('');
        document.getElementById('expPageInfo').innerText = `Page ${expPage} of ${totalExpPages}`;
        document.getElementById('btnPrevExp').disabled = expPage === 1; document.getElementById('btnNextExp').disabled = expPage === totalExpPages;
    }

    const totalLowPages = Math.ceil(lowList.length / alertRows) || 1;
    if(lowPage > totalLowPages) lowPage = totalLowPages; if(lowPage < 1) lowPage = 1;
    const lowPaginated = lowList.slice((lowPage - 1) * alertRows, lowPage * alertRows);
    if(lowEl) {
        lowEl.innerHTML = lowPaginated.length === 0 ? '<p style="font-size:12px; color:var(--text-muted);">None.</p>' : lowPaginated.map(m => `<div style="padding: 8px; border-bottom: 1px solid var(--border); font-size: 12px;"><strong>${m.name}</strong> (Batch: ${m.batch||'-'}) - <span style="color:#ef4444; font-weight:bold;">Qty: ${m.quantity}</span></div>`).join('');
        document.getElementById('lowPageInfo').innerText = `Page ${lowPage} of ${totalLowPages}`;
        document.getElementById('btnPrevLow').disabled = lowPage === 1; document.getElementById('btnNextLow').disabled = lowPage === totalLowPages;
    }

    populateAdjustMedSelect();
}

window.changeInvPage = function(dir) { invPage += dir; loadInventory(); };
window.changeExpPage = function(dir) { expPage += dir; loadInventory(); };
window.changeLowPage = function(dir) { lowPage += dir; loadInventory(); };

window.populateAdjustMedSelect = function() {
    const branch = document.getElementById('adjustBranch')?.value;
    const searchVal = (document.getElementById('adjustSearchInput')?.value || '').toLowerCase();
    const sel = document.getElementById('adjustMedId'); if(!sel) return;

    sel.innerHTML = '<option value="">-- Select Item --</option>';
    let filtered = allMedicines;

    if (branch && branch !== 'all') filtered = filtered.filter(m => m.branch === branch);

    if (searchVal) {
        filtered = filtered.filter(m =>
            (m.name||'').toLowerCase().includes(searchVal) ||
            (m.batch||'').toLowerCase().includes(searchVal)
        );
    }

    filtered.forEach(m => {
        sel.innerHTML += `<option value="${m.id}">${m.name} (${m.branch || 'Main'}) - Batch: ${m.batch || '-'} - Qty: ${m.quantity} - Price: ${m.price}</option>`;
    });
};

window.adjustStock = async function() {
    const medId = document.getElementById('adjustMedId').value;
    const newQtyInput = document.getElementById('adjustQty').value;
    const newPriceInput = document.getElementById('adjustPrice').value;
    const reason = document.getElementById('adjustReason').value.trim();

    if(!medId) { alert('Please select an item'); return; }
    if(newQtyInput === '' && newPriceInput === '') { alert('⚠️ እባክህ አዲስ ብዛት (New Qty) ወይም አዲስ የሽያጭ ዋጋ (New Sell Price) አስገባ።'); return; }

    try {
        const med = allMedicines.find(m => m.id === medId);
        let updateObj = {};
        let logParts = [];

        if (newQtyInput !== '') {
            const newQty = parseInt(newQtyInput);
            if (isNaN(newQty) || newQty < 0) { alert('Invalid quantity'); return; }
            updateObj.quantity = newQty;
            logParts.push(`Qty changed from ${med.quantity} to ${newQty}`);
        }

        if (newPriceInput !== '') {
            const newPrice = parseFloat(newPriceInput);
            if (isNaN(newPrice) || newPrice < 0) { alert('Invalid price'); return; }
            updateObj.price = newPrice;
            logParts.push(`Price changed from ${med.price} to ${newPrice}`);
        }

        await updateDoc(doc(db, 'medicines', medId), updateObj);
        logActivity(`adjusted ${med.name}: ${logParts.join(', ')} (${reason || 'no reason'})`);

        alert('✅ Stock & Price adjusted successfully!');
        document.getElementById('adjustQty').value = '';
        document.getElementById('adjustPrice').value = '';
        document.getElementById('adjustReason').value = '';
    } catch(e) { alert(e.message); }
};

function calculateStockReport() {
    let totalSoldQty = 0; let totalPurchasedQty = 0; let totalPurchasedValue = 0;
    allSales.forEach(s => totalSoldQty += (s.quantity || 0));
    allMedicines.forEach(m => { totalPurchasedQty += (m.quantity || 0); totalPurchasedValue += (m.cost || 0) * (m.quantity || 0); });
    totalPurchasedQty += totalSoldQty;
    if(document.getElementById('totalPurchasedQty')) document.getElementById('totalPurchasedQty').innerText = totalPurchasedQty.toLocaleString();
    if(document.getElementById('totalPurchasedValue')) document.getElementById('totalPurchasedValue').innerText = totalPurchasedValue.toFixed(2);
    if(document.getElementById('totalSoldQty')) document.getElementById('totalSoldQty').innerText = totalSoldQty.toLocaleString();
}

window.renderPurchaseHistory = function() {
    const listEl = document.getElementById('purchaseHistoryList'); if (!listEl) return;
    const searchVal = (document.getElementById('searchPurchaseHist')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('purchaseHistRowsPerPage')?.value) || 10;

    let filtered = allMedicines.filter(m => m.quantity > 0 || m.cost > 0);
    if (searchVal) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(searchVal) || (m.batch||'').toLowerCase().includes(searchVal) || (m.supplier||'').toLowerCase().includes(searchVal));

    const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
    if (purchaseHistPage > totalPages) purchaseHistPage = totalPages; if (purchaseHistPage < 1) purchaseHistPage = 1;
    const paginated = filtered.slice((purchaseHistPage - 1) * rowsPerPage, purchaseHistPage * rowsPerPage);

    let html = `<table class="data-table"><thead><tr><th>Item Name</th><th>Batch</th><th>Supplier</th><th>Cost</th><th>Qty</th><th>Total Cost</th><th>Date</th></tr></thead><tbody>`;
    if (paginated.length === 0) html += `<tr><td colspan="7" style="text-align:center;">No purchase records found.</td></tr>`;
    else paginated.forEach(m => {
        const totCost = (m.cost || 0) * (m.quantity || 0);
        const dateStr = m.createdAt ? new Date(m.createdAt.seconds * 1000).toISOString().split('T')[0] : '-';
        html += `<tr><td><strong>${m.name}</strong></td><td>${m.batch || '-'}</td><td>${m.supplier || '-'}</td><td>${(m.cost || 0).toFixed(2)}</td><td>${m.quantity || 0}</td><td><strong>${totCost.toFixed(2)} ETB</strong></td><td>${dateStr}</td></tr>`;
    });
    html += `</tbody></table>`;
    listEl.innerHTML = html;
    document.getElementById('purchaseHistPageInfo').innerText = `Page ${purchaseHistPage} of ${totalPages}`;
    document.getElementById('btnPrevPurchaseHist').disabled = purchaseHistPage === 1; document.getElementById('btnNextPurchaseHist').disabled = purchaseHistPage === totalPages;
};

window.changePurchaseHistPage = function(dir) { purchaseHistPage += dir; renderPurchaseHistory(); };

window.renderAutoReorder = function() {
    const tbody = document.getElementById('reorderTableBody'); const supFilter = document.getElementById('reorderSupplierFilter'); if (!tbody) return;
    const rowsPerPage = parseInt(document.getElementById('reorderRowsPerPage')?.value) || 10;

    let lowStockItems = allMedicines.filter(m => (m.quantity || 0) <= lowStockThreshold);

    if (supFilter) {
        const currentSup = supFilter.value;
        const uniqueSuppliers = [...new Set(lowStockItems.map(m => m.supplier).filter(Boolean))];
        supFilter.innerHTML = '<option value="all">🏭 All Suppliers</option>' + uniqueSuppliers.map(s => `<option value="${s}">${s}</option>`).join('');
        supFilter.value = currentSup || 'all';
    }

    const selectedSup = supFilter?.value || 'all';
    if (selectedSup !== 'all') lowStockItems = lowStockItems.filter(m => m.supplier === selectedSup);

    const totalPages = Math.ceil(lowStockItems.length / rowsPerPage) || 1;
    if (reorderPage > totalPages) reorderPage = totalPages; if (reorderPage < 1) reorderPage = 1;
    const paginated = lowStockItems.slice((reorderPage - 1) * rowsPerPage, reorderPage * rowsPerPage);

    let html = '';
    if (paginated.length === 0) html = '<tr><td colspan="5" style="text-align:center;">No low stock items found.</td></tr>';
    else paginated.forEach(m => {
        const orderQty = Math.max(20, lowStockThreshold * 2 - (m.quantity || 0));
        html += `<tr><td><strong>${m.name}</strong></td><td>${m.batch || '-'}</td><td>${m.supplier || '-'}</td><td><strong style="color:#ef4444;">${m.quantity || 0}</strong></td><td><input type="number" class="reorder-qty-input" data-med-id="${m.id}" value="${orderQty}" style="width: 80px; padding: 6px; border: 1px solid var(--border); border-radius: 6px;"></td></tr>`;
    });
    tbody.innerHTML = html;
    document.getElementById('reorderPageInfo').innerText = `Page ${reorderPage} of ${totalPages}`;
    document.getElementById('btnPrevReorder').disabled = reorderPage === 1; document.getElementById('btnNextReorder').disabled = reorderPage === totalPages;
};

window.changeReorderPage = function(dir) { reorderPage += dir; renderAutoReorder(); };

window.downloadPurchaseOrderPDF = function() {
    const tbody = document.getElementById('reorderTableBody');
    if (!tbody || tbody.rows.length === 0 || (tbody.rows.length === 1 && tbody.rows[0].cells.length === 1)) {
        alert('⚠️ ምንም ዝቅተኛ ክምችት ያላቸው መድኃኒቶች የሉም።');
        return;
    }

    const phName = document.getElementById('hdrPharmacyName').innerText || 'Hሃ HaniTech Pharmacy';
    const supName = document.getElementById('reorderSupplierFilter')?.value || 'All Suppliers';
    const today = new Date().toISOString().split('T')[0];

    let rowsHtml = '';
    let totalOrderQty = 0;

    Array.from(tbody.rows).forEach(row => {
        if (row.cells.length >= 5) {
            const name = row.cells[0].innerText;
            const batch = row.cells[1].innerText;
            const supplier = row.cells[2].innerText;
            const currQty = row.cells[3].innerText;
            const inputEl = row.cells[4].querySelector('input');
            const orderQty = inputEl ? parseInt(inputEl.value) || 0 : 0;
            totalOrderQty += orderQty;

            rowsHtml += `<tr>
                <td style="padding:10px; border-bottom:1px solid #ddd;">${name}</td>
                <td style="padding:10px; border-bottom:1px solid #ddd;">${batch}</td>
                <td style="padding:10px; border-bottom:1px solid #ddd;">${supplier}</td>
                <td style="padding:10px; border-bottom:1px solid #ddd; text-align:center;">${currQty}</td>
                <td style="padding:10px; border-bottom:1px solid #ddd; text-align:center; font-weight:bold;">${orderQty}</td>
            </tr>`;
        }
    });

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                body { font-family: Arial, sans-serif; padding: 30px; color: #111; }
                .header { text-align: center; border-bottom: 2px solid #2D323A; padding-bottom: 15px; margin-bottom: 20px; }
                .header h1 { margin: 0; font-size: 24px; color: #2D323A; }
                .meta { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 13px; color: #555; }
                table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                th { background: #2D323A; color: #FFD100; padding: 10px; text-align: left; font-size: 13px; }
                .footer { text-align: center; font-size: 12px; color: #777; margin-top: 30px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>${phName}</h1>
                <p>PURCHASE ORDER (AUTO RE-ORDER)</p>
            </div>
            <div class="meta">
                <div><strong>Date:</strong> ${today}</div>
                <div><strong>Supplier:</strong> ${supName}</div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Item Name</th>
                        <th>Batch</th>
                        <th>Supplier</th>
                        <th style="text-align:center;">Current Qty</th>
                        <th style="text-align:center;">Order Qty</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
            <div style="text-align: right; font-size: 15px; font-weight: bold;">
                Total Items to Order: ${totalOrderQty}
            </div>
            <div class="footer">
                Generated by Hሃ HaniTech Pharmacy Management System
            </div>
        </body>
        </html>
    `;

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);

    document.getElementById('pdfIframe').src = url;
    const downloadLink = document.getElementById('pdfDownloadLink');
    downloadLink.href = url;
    downloadLink.download = `Purchase_Order_${today}.html`;

    document.getElementById('pdfDownloadModal').classList.add('open');
};

function populateCreditCustomerSelect() {
    const sel = document.getElementById('creditCustomerSelect'); if(!sel) return;
    sel.innerHTML = '<option value="">-- Select Customer --</option>';
    allCustomers.forEach(c => { sel.innerHTML += `<option value="${c}">${c}</option>`; });
}

function renderUnpaidCredits() {
    const listEl = document.getElementById('unpaidCreditList'); const totalDebtEl = document.getElementById('totalUnpaidDebt'); const histEl = document.getElementById('creditHistoryListDisplay'); if(!listEl) return;
    const searchVal = (document.getElementById('searchUnpaidCredit')?.value || '').toLowerCase();
    const filterBranch = document.getElementById('filterBranchCredit')?.value || 'all';

    let customerDebts = {};
    allSales.forEach(s => {
        if (s.paymentMethod === 'credit' || (s.paidAmount !== undefined && s.paidAmount < s.total)) {
            if (filterBranch !== 'all' && s.branch !== filterBranch) return;
            const cName = s.customer || 'Unknown';
            const paid = s.paidAmount !== undefined ? s.paidAmount : 0;
            const debt = s.total - paid;
            if (!customerDebts[cName]) customerDebts[cName] = { totalDebt: 0, branch: s.branch || 'Main' };
            customerDebts[cName].totalDebt += debt;
        }
    });

    allCreditPayments.forEach(p => {
        if (filterBranch !== 'all' && p.branch !== filterBranch) return;
        const cName = p.customerName || 'Unknown';
        if (customerDebts[cName]) {
            customerDebts[cName].totalDebt -= (p.amount || 0);
        }
    });

    let totalUnpaid = 0; let html = '';
    for (let cName in customerDebts) {
        const d = customerDebts[cName];
        if (d.totalDebt > 0.01) {
            if (searchVal && !cName.toLowerCase().includes(searchVal)) continue;
            totalUnpaid += d.totalDebt;
            html += `<div style="padding: 12px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center;"><div><div style="font-weight: 700; color: var(--text-main); cursor: pointer;" onclick="showCustomerProfile('${cName}')">${cName} <span style="font-size:11px; color:#3b82f6; text-decoration:underline;">(View Profile)</span></div><div style="font-size: 12px; color: var(--text-muted);">Branch: ${d.branch}</div></div><div style="text-align: right;"><strong style="color: #ef4444; font-size: 16px;">${d.totalDebt.toFixed(2)} ETB</strong></div></div>`;
        }
    }

    listEl.innerHTML = html || '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No unpaid credits found.</p>';
    if (totalDebtEl) totalDebtEl.innerText = `${totalUnpaid.toFixed(2)} ETB`;

    if (histEl) {
        if (allCreditPayments.length === 0) histEl.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 10px;">No payment history.</p>';
        else histEl.innerHTML = allCreditPayments.map(p => `<div style="padding: 10px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between;"><div><strong>${p.customerName}</strong> <span style="font-size:11px; color:var(--text-muted);">(${p.date} | ${p.branch||'Main'})</span></div><strong style="color: #16a34a;">+${p.amount.toFixed(2)} ETB</strong></div>`).join('');
    }
}

window.addCreditPayment = async function() {
    const customerName = document.getElementById('creditCustomerSelect').value;
    const branch = document.getElementById('creditBranchSelect').value || 'Main';
    const date = document.getElementById('creditDate').value;
    const amount = parseFloat(document.getElementById('creditAmount').value);
    if(!customerName || !date || isNaN(amount) || amount <= 0) { alert('Please fill all fields'); return; }
    try { await addDoc(collection(db, 'creditPayments'), { customerName, branch, date, amount, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`recorded credit payment of ${amount} ETB from ${customerName}`); alert('✅ Payment recorded!'); document.getElementById('creditAmount').value = ''; } catch(e) { alert(e.message); }
};

function loadDashboard() {
    updateGreetingByTime();
    const selMonth = document.getElementById('dashMonthPicker')?.value || new Date().toISOString().slice(0, 7);
    const selBranch = document.getElementById('dashBranchFilter')?.value || 'all';
    const overviewRange = document.getElementById('dashOverviewRange')?.value || 'week';
    const todayStr = new Date().toISOString().split('T')[0];

    let todaySales = 0;
    let monthSales = 0;
    let monthCost = 0;
    let salesCount = 0;

    allSales.forEach(s => {
        if (selBranch !== 'all' && s.branch !== selBranch) return;
        if (s.date === todayStr) {
            todaySales += (s.total || 0);
        }
        if (s.date && s.date.startsWith(selMonth)) {
            monthSales += (s.total || 0);
            monthCost += (s.cost || 0) * (s.quantity || 0);
            salesCount++;
        }
    });

    allQuickSales.forEach(q => {
        if (selBranch !== 'all' && q.branch !== selBranch) return;
        if (q.date === todayStr) {
            todaySales += (q.amount || 0);
        }
        if (q.date && q.date.startsWith(selMonth)) {
            monthSales += (q.amount || 0);
            salesCount++;
        }
    });

    let totalExp = 0; let expByCat = {};
    allExpenses.forEach(e => {
        if (selBranch !== 'all' && e.branch !== selBranch) return;
        if (e.date && e.date.startsWith(selMonth)) {
            totalExp += (e.amount || 0);
            expByCat[e.category || 'Other'] = (expByCat[e.category || 'Other'] || 0) + (e.amount || 0);
        }
    });
    allFixed.forEach(f => {
        if (selBranch !== 'all' && f.branch !== selBranch) return;
        if (f.month === selMonth) {
            totalExp += (f.amount || 0);
            expByCat[f.category || 'Fixed'] = (expByCat[f.category || 'Fixed'] || 0) + (f.amount || 0);
        }
    });

    const netProfit = monthSales - monthCost - totalExp;

    let lowStockCount = 0;
    allMedicines.forEach(m => {
        if (selBranch !== 'all' && m.branch !== selBranch) return;
        if ((m.quantity || 0) <= lowStockThreshold) lowStockCount++;
    });

    const grossEl = document.getElementById('dashGrossIncome');
    const expEl = document.getElementById('dashTotalExpense');
    const profitEl = document.getElementById('dashNetProfit');
    const lowEl = document.getElementById('dashLowStockCount');
    const txEl = document.getElementById('dashTotalSalesCount');

    if (grossEl) grossEl.innerText = `ETB ${todaySales.toFixed(2)}`;
    if (expEl) expEl.innerText = `ETB ${totalExp.toFixed(2)}`;
    if (profitEl) profitEl.innerText = `ETB ${netProfit.toFixed(2)}`;
    if (lowEl) lowEl.innerText = `${lowStockCount} ${lowStockCount === 1 ? 'Item' : 'Items'}`;
    if (txEl) txEl.innerText = `${salesCount} Tx`;

    // Render Recent Transactions (matching 7017.jpg card)
    renderRecentTransactions(selBranch);

    // Render Sales Overview Area/Line Chart (matching 7017.jpg)
    let labels = [], dataPoints = [];
    if (overviewRange === 'week') {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const now = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(now.getDate() - i);
            const dStr = d.toISOString().split('T')[0];
            labels.push(dayNames[d.getDay()]);

            let dayTotal = 0;
            allSales.forEach(s => {
                if (s.date === dStr && (selBranch === 'all' || s.branch === selBranch)) dayTotal += (s.total || 0);
            });
            allQuickSales.forEach(q => {
                if (q.date === dStr && (selBranch === 'all' || q.branch === selBranch)) dayTotal += (q.amount || 0);
            });
            dataPoints.push(dayTotal);
        }
    } else {
        const [year, month] = selMonth.split('-');
        const daysInMonth = new Date(year, month, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
            const dStr = `${selMonth}-${String(d).padStart(2, '0')}`;
            labels.push(`${d}`);
            let dayTotal = 0;
            allSales.forEach(s => {
                if (s.date === dStr && (selBranch === 'all' || s.branch === selBranch)) dayTotal += (s.total || 0);
            });
            allQuickSales.forEach(q => {
                if (q.date === dStr && (selBranch === 'all' || q.branch === selBranch)) dayTotal += (q.amount || 0);
            });
            dataPoints.push(dayTotal);
        }
    }

    const dailyCanvas = document.getElementById('dailyChartCanvas');
    if (dailyCanvas) {
        if (dailyChartInstance) dailyChartInstance.destroy();
        const ctx = dailyCanvas.getContext('2d');
        const areaGrad = ctx.createLinearGradient(0, 0, 0, 200);
        areaGrad.addColorStop(0, 'rgba(255, 209, 0, 0.45)');
        areaGrad.addColorStop(1, 'rgba(255, 209, 0, 0.02)');

        dailyChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Sales (ETB)',
                    data: dataPoints,
                    borderColor: '#FFD100',
                    backgroundColor: areaGrad,
                    borderWidth: 3,
                    pointBackgroundColor: '#FFD100',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    fill: true,
                    tension: 0.28
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#475569', font: { weight: '600', size: 11 } }
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(148, 163, 184, 0.18)' },
                        ticks: {
                            color: '#475569',
                            font: { weight: '600', size: 11 },
                            callback: function(value) {
                                if (value >= 1000) return (value / 1000).toFixed(0) + 'K';
                                return value;
                            }
                        }
                    }
                }
            }
        });
    }

    const pieCanvas = document.getElementById('expensePieChartCanvas');
    const legendEl = document.getElementById('expenseLegend');
    if (pieCanvas && legendEl) {
        if (expensePieChartInstance) expensePieChartInstance.destroy();
        const catNames = Object.keys(expByCat);
        const catVals = Object.values(expByCat);
        const colors = ['#FFD100', '#ef4444', '#2D323A', '#10b981', '#8b5cf6', '#f97316'];

        if (catNames.length > 0) {
            expensePieChartInstance = new Chart(pieCanvas.getContext('2d'), {
                type: 'doughnut',
                data: { labels: catNames, datasets: [{ data: catVals, backgroundColor: colors }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
            });
            legendEl.innerHTML = catNames.map((name, i) => `<div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px; padding:4px 8px; background:var(--bg); border-radius:6px;"><span><span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${colors[i%colors.length]}; margin-right:6px;"></span>${name}</span><strong>${catVals[i].toFixed(2)} ETB</strong></div>`).join('');
        } else {
            legendEl.innerHTML = '<p style="font-size:12px; color:var(--text-muted); text-align:center;">No expenses this month.</p>';
        }
    }

    let medStats = {};
    allSales.forEach(s => {
        if (selBranch !== 'all' && s.branch !== selBranch) return;
        if (s.date && s.date.startsWith(selMonth)) {
            const name = s.medicineName || 'Unknown';
            if (!medStats[name]) medStats[name] = { qty: 0, rev: 0 };
            medStats[name].qty += (s.quantity || 0);
            medStats[name].rev += (s.total || 0);
        }
    });

    const topSelling = Object.entries(medStats).sort((a, b) => b[1].qty - a[1].qty).slice(0, 10);
    const topRev = Object.entries(medStats).sort((a, b) => b[1].rev - a[1].rev).slice(0, 10);

    const sellTbody = document.getElementById('topSellingTableBody');
    if (sellTbody) {
        sellTbody.innerHTML = topSelling.length ? topSelling.map(([name, d]) => `<tr><td>${name}</td><td><strong>${d.qty}</strong></td></tr>`).join('') : '<tr><td colspan="2" style="text-align:center;">No data</td></tr>';
    }

    const revTbody = document.getElementById('topRevenueTableBody');
    if (revTbody) {
        revTbody.innerHTML = topRev.length ? topRev.map(([name, d]) => `<tr><td>${name}</td><td><strong>${d.rev.toFixed(2)} ETB</strong></td></tr>`).join('') : '<tr><td colspan="2" style="text-align:center;">No data</td></tr>';
    }
}

function renderRecentTransactions(selBranch = 'all') {
    const listEl = document.getElementById('recentTransactionsList');
    if (!listEl) return;

    let items = [];
    allSales.forEach(s => {
        if (selBranch !== 'all' && s.branch !== selBranch) return;
        items.push({
            kind: 'sale',
            title: `Sale #${(s.receipt || s.id.slice(-4)).toString().toUpperCase()}`,
            sub: `${s.date || 'Today'} • ${s.medicineName || 'Item'}`,
            amount: s.total || 0,
            ts: s.createdAt?.seconds || 0,
            dateStr: s.date || ''
        });
    });

    allQuickSales.forEach(q => {
        if (selBranch !== 'all' && q.branch !== selBranch) return;
        items.push({
            kind: 'sale',
            title: `Quick Sale #${q.id.slice(-4).toUpperCase()}`,
            sub: `${q.date || 'Today'} • ${q.type || 'Quick'}`,
            amount: q.amount || 0,
            ts: q.createdAt?.seconds || 0,
            dateStr: q.date || ''
        });
    });

    allExpenses.forEach(e => {
        if (selBranch !== 'all' && e.branch !== selBranch) return;
        items.push({
            kind: 'purchase',
            title: `Expense #${e.id.slice(-4).toUpperCase()}`,
            sub: `${e.date || 'Today'} • ${e.category || 'Expense'}`,
            amount: e.amount || 0,
            ts: e.createdAt?.seconds || 0,
            dateStr: e.date || ''
        });
    });

    items.sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || '') || (b.ts - a.ts));
    const topItems = items.slice(0, 4);

    if (topItems.length === 0) {
        listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:14px;">No recent transactions yet.</p>';
        return;
    }

    listEl.innerHTML = topItems.map(it => {
        const isSale = it.kind === 'sale';
        return `
        <div class="recent-tx-row">
            <div class="recent-tx-left">
                <div class="recent-tx-icon ${isSale ? 'sale' : 'purchase'}">${isSale ? '🛒' : '+'}</div>
                <div>
                    <div class="recent-tx-name">${it.title}</div>
                    <div class="recent-tx-time">${it.sub}</div>
                </div>
            </div>
            <div class="recent-tx-pill ${isSale ? 'sale' : 'purchase'}">ETB ${it.amount.toFixed(0)}</div>
        </div>`;
    }).join('');
}

window.toggleReportDatePickers = function() {
    const type = document.getElementById('reportTypeSelect').value;
    document.getElementById('repDateDiv').style.display = (type === 'daily' || type === 'weekly') ? 'block' : 'none';
    document.getElementById('repMonthDiv').style.display = (type === 'monthly' || type === 'quarterly' || type === 'semiannual' || type === 'yearly') ? 'block' : 'none';
    generateReport();
};

window.generateReport = function() {
    const type = document.getElementById('reportTypeSelect').value;
    const branch = document.getElementById('repBranchFilter').value;
    const dateVal = document.getElementById('repDateInput').value;
    const monthVal = document.getElementById('repMonthInput').value;
    const displayArea = document.getElementById('reportDisplayArea');

    let filteredSales = allSales;
    let filteredQuick = allQuickSales;
    let filteredExp = allExpenses;
    let filteredFix = allFixed;

    if (branch !== 'all') {
        filteredSales = filteredSales.filter(s => s.branch === branch);
        filteredQuick = filteredQuick.filter(q => q.branch === branch);
        filteredExp = filteredExp.filter(e => e.branch === branch);
        filteredFix = filteredFix.filter(f => f.branch === branch);
    }

    if (type === 'daily' && dateVal) {
        filteredSales = filteredSales.filter(s => s.date === dateVal);
        filteredQuick = filteredQuick.filter(q => q.date === dateVal);
        filteredExp = filteredExp.filter(e => e.date === dateVal);
        filteredFix = [];
    } else if (type === 'weekly' && dateVal) {
        const end = new Date(dateVal);
        const start = new Date(dateVal); start.setDate(end.getDate() - 6);
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        filteredSales = filteredSales.filter(s => s.date >= startStr && s.date <= endStr);
        filteredQuick = filteredQuick.filter(q => q.date >= startStr && q.date <= endStr);
        filteredExp = filteredExp.filter(e => e.date >= startStr && e.date <= endStr);
        filteredFix = [];
    } else if (type === 'monthly' && monthVal) {
        filteredSales = filteredSales.filter(s => s.date && s.date.startsWith(monthVal));
        filteredQuick = filteredQuick.filter(q => q.date && q.date.startsWith(monthVal));
        filteredExp = filteredExp.filter(e => e.date && e.date.startsWith(monthVal));
        filteredFix = filteredFix.filter(f => f.month === monthVal);
    }

    let rev = 0, cost = 0, exp = 0;
    filteredSales.forEach(s => { rev += (s.total || 0); cost += (s.cost || 0) * (s.quantity || 0); });
    filteredQuick.forEach(q => { rev += (q.amount || 0); });
    filteredExp.forEach(e => { exp += (e.amount || 0); });
    filteredFix.forEach(f => { exp += (f.amount || 0); });
    const profit = rev - cost - exp;

    displayArea.style.display = 'block';
    displayArea.innerHTML = `
        <div class="modern-report">
            <div class="rep-header">
                <div><h2>${document.getElementById('hdrPharmacyName').innerText}</h2><p>${type.toUpperCase()} REPORT | Branch: ${branch}</p></div>
                <div style="text-align:right;"><p>Date: ${new Date().toISOString().split('T')[0]}</p></div>
            </div>
            <div class="rep-grid">
                <div class="rep-card"><div class="lbl">Total Revenue</div><div class="val">${rev.toFixed(2)} ETB</div></div>
                <div class="rep-card expense"><div class="lbl">Total Expenses</div><div class="val">${exp.toFixed(2)} ETB</div></div>
                <div class="rep-card profit"><div class="lbl">Net Profit</div><div class="val">${profit.toFixed(2)} ETB</div></div>
                <div class="rep-card count"><div class="lbl">Transactions</div><div class="val">${filteredSales.length + filteredQuick.length}</div></div>
            </div>
        </div>
    `;
};

window.previewAndPrintReport = function() { generateReport(); window.print(); };
window.exportReportToCSV = function() {
    generateReport();
    let csv = "Type,Date,Branch,Item/Category,Amount\n";
    allSales.forEach(s => csv += `Sale,${s.date},${s.branch||'Main'},${s.medicineName},${s.total}\n`);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `Report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
};

function loadDailyReport() {
    const dateVal = document.getElementById('dailyReportDate')?.value || new Date().toISOString().split('T')[0];
    const branchVal = document.getElementById('dailyReportBranch')?.value || 'all';
    const searchVal = (document.getElementById('searchDailySales')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('dailyRowsPerPage')?.value) || 10;

    let dSales = allSales.filter(s => s.date === dateVal && (branchVal === 'all' || s.branch === branchVal));
    let dQuick = allQuickSales.filter(q => q.date === dateVal && (branchVal === 'all' || q.branch === branchVal));
    let dExp = allExpenses.filter(e => e.date === dateVal && (branchVal === 'all' || e.branch === branchVal));

    let rev = 0, cost = 0, exp = 0, cash = 0, transfer = 0, credit = 0;
    dSales.forEach(s => {
        rev += (s.total || 0); cost += (s.cost || 0) * (s.quantity || 0);
        if (s.paymentMethod === 'cash') cash += (s.total || 0);
        else if (s.paymentMethod === 'transfer') transfer += (s.total || 0);
        else if (s.paymentMethod === 'credit') credit += (s.total || 0);
    });
    dQuick.forEach(q => { rev += (q.amount || 0); cash += (q.amount || 0); });
    dExp.forEach(e => { exp += (e.amount || 0); });

    if (document.getElementById('dailyTotalRevenue')) document.getElementById('dailyTotalRevenue').innerText = `${rev.toFixed(2)} ETB`;
    if (document.getElementById('dailyTotalExpense')) document.getElementById('dailyTotalExpense').innerText = `${exp.toFixed(2)} ETB`;
    if (document.getElementById('dailyNetProfit')) document.getElementById('dailyNetProfit').innerText = `${(rev - cost - exp).toFixed(2)} ETB`;
    if (document.getElementById('dailyCash')) document.getElementById('dailyCash').innerText = `${cash.toFixed(2)} ETB`;
    if (document.getElementById('dailyTransfer')) document.getElementById('dailyTransfer').innerText = `${transfer.toFixed(2)} ETB`;
    if (document.getElementById('dailyCredit')) document.getElementById('dailyCredit').innerText = `${credit.toFixed(2)} ETB`;

    let combined = dSales.map(s => ({ name: s.medicineName, qty: s.quantity, total: s.total, method: s.paymentMethod }));
    if (searchVal) combined = combined.filter(c => (c.name||'').toLowerCase().includes(searchVal));

    const totalPages = Math.ceil(combined.length / rowsPerPage) || 1;
    if (dailyPage > totalPages) dailyPage = totalPages; if (dailyPage < 1) dailyPage = 1;
    const paginated = combined.slice((dailyPage - 1) * rowsPerPage, dailyPage * rowsPerPage);

    const listEl = document.getElementById('dailySalesList');
    if (listEl) {
        listEl.innerHTML = paginated.length ? paginated.map(c => `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><div><strong>${c.name}</strong> (${c.qty}x) - <span style="font-size:12px; color:var(--text-muted);">${c.method}</span></div><strong>${c.total.toFixed(2)} ETB</strong></div>`).join('') : '<p style="text-align:center; padding:15px; color:var(--text-muted);">No sales for this date.</p>';
        document.getElementById('dailyPageInfo').innerText = `Page ${dailyPage} of ${totalPages}`;
        document.getElementById('btnPrevDaily').disabled = dailyPage === 1; document.getElementById('btnNextDaily').disabled = dailyPage === totalPages;
    }
}

window.changeDailyPage = function(dir) { dailyPage += dir; loadDailyReport(); };

function loadMonthlyReport() {
    const monthVal = document.getElementById('monthlyReportMonth')?.value || new Date().toISOString().slice(0, 7);
    const branchVal = document.getElementById('monthlyReportBranch')?.value || 'all';
    const searchVal = (document.getElementById('searchMonthlySales')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('monthlyRowsPerPage')?.value) || 10;

    let mSales = allSales.filter(s => s.date && s.date.startsWith(monthVal) && (branchVal === 'all' || s.branch === branchVal));
    let mQuick = allQuickSales.filter(q => q.date && q.date.startsWith(monthVal) && (branchVal === 'all' || q.branch === branchVal));
    let mExp = allExpenses.filter(e => e.date && e.date.startsWith(monthVal) && (branchVal === 'all' || e.branch === branchVal));
    let mFix = allFixed.filter(f => f.month === monthVal && (branchVal === 'all' || f.branch === branchVal));

    let rev = 0, cost = 0, exp = 0, cash = 0, transfer = 0, credit = 0;
    mSales.forEach(s => {
        rev += (s.total || 0); cost += (s.cost || 0) * (s.quantity || 0);
        if (s.paymentMethod === 'cash') cash += (s.total || 0);
        else if (s.paymentMethod === 'transfer') transfer += (s.total || 0);
        else if (s.paymentMethod === 'credit') credit += (s.total || 0);
    });
    mQuick.forEach(q => { rev += (q.amount || 0); cash += (q.amount || 0); });
    mExp.forEach(e => { exp += (e.amount || 0); });
    mFix.forEach(f => { exp += (f.amount || 0); });

    if (document.getElementById('monthlyTotalRevenue')) document.getElementById('monthlyTotalRevenue').innerText = `${rev.toFixed(2)} ETB`;
    if (document.getElementById('monthlyTotalExpense')) document.getElementById('monthlyTotalExpense').innerText = `${exp.toFixed(2)} ETB`;
    if (document.getElementById('monthlyNetProfit')) document.getElementById('monthlyNetProfit').innerText = `${(rev - cost - exp).toFixed(2)} ETB`;
    if (document.getElementById('monthlyCash')) document.getElementById('monthlyCash').innerText = `${cash.toFixed(2)} ETB`;
    if (document.getElementById('monthlyTransfer')) document.getElementById('monthlyTransfer').innerText = `${transfer.toFixed(2)} ETB`;
    if (document.getElementById('monthlyCredit')) document.getElementById('monthlyCredit').innerText = `${credit.toFixed(2)} ETB`;

    let combined = mSales.map(s => ({ date: s.date, name: s.medicineName, qty: s.quantity, total: s.total }));
    if (searchVal) combined = combined.filter(c => (c.name||'').toLowerCase().includes(searchVal));

    const totalPages = Math.ceil(combined.length / rowsPerPage) || 1;
    if (monthlyPage > totalPages) monthlyPage = totalPages; if (monthlyPage < 1) monthlyPage = 1;
    const paginated = combined.slice((monthlyPage - 1) * rowsPerPage, monthlyPage * rowsPerPage);

    const listEl = document.getElementById('monthlySalesList');
    if (listEl) {
        listEl.innerHTML = paginated.length ? paginated.map(c => `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><div><strong>${c.name}</strong> (${c.qty}x) - <span style="font-size:12px; color:var(--text-muted);">${c.date}</span></div><strong>${c.total.toFixed(2)} ETB</strong></div>`).join('') : '<p style="text-align:center; padding:15px; color:var(--text-muted);">No sales for this month.</p>';
        document.getElementById('monthlyPageInfo').innerText = `Page ${monthlyPage} of ${totalPages}`;
        document.getElementById('btnPrevMonthly').disabled = monthlyPage === 1; document.getElementById('btnNextMonthly').disabled = monthlyPage === totalPages;
    }
}

window.changeMonthlyPage = function(dir) { monthlyPage += dir; loadMonthlyReport(); };

window.importCSV = function() {
    const fileInput = document.getElementById('csvFileInput');
    if (!fileInput || !fileInput.files.length) { alert('⚠️ እባክህ CSV ፋይል ምረጥ።'); return; }
    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = async function(e) {
        const lines = e.target.result.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) { alert('⚠️ ፋይሉ ባዶ ነው።'); return; }

        let addedCount = 0;
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map(c => c.trim());
            if (cols.length < 5) continue;
            const branch = cols[0] || 'Main';
            const type = (cols[1] || 'medicine').toLowerCase();
            const category = cols[2] || 'General';
            const subcategory = cols[3] || '-';
            const name = cols[4] || '';
            const batch = cols[5] || '-';
            const expiry = cols[6] || '-';
            const supplier = cols[7] || '-';
            const cost = parseFloat(cols[8]) || 0;
            const price = parseFloat(cols[9]) || 0;
            const quantity = parseInt(cols[10]) || 0;

            if (!name) continue;
            await addDoc(collection(db, 'medicines'), {
                branch, type, category, subcategory, name, batch, expiry, supplier, cost, price, quantity,
                createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId
            });
            addedCount++;
        }
        alert(`✅ ${addedCount} መድኃኒቶች በተሳካ ሁኔታ ገብተዋል!`);
        logActivity(`imported ${addedCount} items via CSV`);
        fileInput.value = '';
    };
    reader.readAsText(file);
};

window.addBulkRow = function() {
    const container = document.getElementById('bulkEntryRows');
    if (!container) return;
    const row = document.createElement('div');
    row.style.cssText = 'display:grid; grid-template-columns: 2fr 1fr 1fr auto; gap:10px; margin-bottom:8px; align-items:center;';
    row.innerHTML = `
        <input type="text" class="bulk-item-name" list="bulkMedList" placeholder="Medicine / Item name">
        <input type="number" class="bulk-item-qty" placeholder="Qty" min="1" value="1">
        <input type="number" class="bulk-item-price" placeholder="Price (ETB)" min="0">
        <button type="button" class="btn btn-danger" style="width:auto; margin-top:0; padding:8px 12px;" onclick="this.parentElement.remove()">×</button>
    `;
    container.appendChild(row);
};

window.saveBulkSales = async function() {
    const branch = document.getElementById('quickBulkBranch')?.value || 'Main';
    const date = document.getElementById('quickBulkDate')?.value || new Date().toISOString().split('T')[0];
    const rows = document.querySelectorAll('#bulkEntryRows > div');
    if (!rows.length) { alert('⚠️ እባክህ ቢያንስ አንድ መስመር ጨምር።'); return; }

    let savedCount = 0;
    for (const r of rows) {
        const name = r.querySelector('.bulk-item-name')?.value.trim();
        const qty = parseInt(r.querySelector('.bulk-item-qty')?.value) || 1;
        const price = parseFloat(r.querySelector('.bulk-item-price')?.value) || 0;
        const total = qty * price;
        if (!name || total <= 0) continue;

        await addDoc(collection(db, 'quickSales'), {
            type: `${name} (${qty}x)`,
            amount: total,
            date,
            branch,
            createdAt: serverTimestamp(),
            pharmacyId: currentUserPharmacyId
        });
        savedCount++;
    }

    if (savedCount > 0) {
        alert(`✅ ${savedCount} ፈጣን ሽያጮች ተመዝግበዋል!`);
        logActivity(`added ${savedCount} bulk quick sales`);
        document.getElementById('bulkEntryRows').innerHTML = '';
    } else {
        alert('⚠️ እባክህ ትክክለኛ የዕቃ ስም እና ዋጋ አስገባ።');
    }
};

function applyUniversalMobileCollapse() {
    if (window.innerWidth > 768) return;
    const activePanel = document.querySelector('.panel.active');
    if (!activePanel) return;

    const targetSections = activePanel.querySelectorAll('.section-collapsible');
    targetSections.forEach((sec) => {
        if (sec.closest('#panel7')) return;
        const secBody = sec.querySelector('.section-body');
        if (!secBody) return;
        if (secBody.dataset.mobileInit === 'true') return;
        secBody.dataset.mobileInit = 'true';

        if (!secBody.classList.contains('mobile-collapse-content')) {
            secBody.classList.add('mobile-collapse-content');
        }

        const secTitleEl = sec.querySelector('.sec-title');
        const secTitleText = secTitleEl ? secTitleEl.innerText : 'Details';

        if (!secBody.previousElementSibling || !secBody.previousElementSibling.classList.contains('mobile-expand-btn')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mobile-expand-btn';
            btn.innerHTML = `<span>📋 ${secTitleText}</span> <span>▼</span>`;
            btn.onclick = function() {
                this.classList.toggle('open');
                secBody.classList.toggle('open');
            };
            secBody.parentNode.insertBefore(btn, secBody);
        }
    });
}
