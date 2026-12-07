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

// ✅ ቁጥሮችን በኮማ ለመለየት (ለምሳሌ 123456.56 -> 123,456.56)
const originalToFixed = Number.prototype.toFixed;
Number.prototype.toFixed = function(digits) {
    let num = Number(this);
    if (isNaN(num)) return originalToFixed.call(this, digits);
    return num.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

// ✅ Splash Screen
setTimeout(() => { 
    const splash = document.getElementById('splashScreen'); 
    if(splash) { 
        splash.classList.add('fade-out'); 
        setTimeout(() => { splash.style.display = 'none'; }, 500); 
    } 
}, 1500); 

// ==========================================
// 🌟 MODERN MOBILE NAVIGATION
// ==========================================
window.toggleModernMenu = function() {
    const menu = document.getElementById('modernMobileMenu');
    const titleBtn = document.getElementById('mobileHeaderTitle');
    if (menu.classList.contains('open')) {
        menu.classList.remove('open');
        titleBtn.classList.remove('open');
    } else {
        menu.classList.add('open');
        titleBtn.classList.add('open');
        buildModernMenu();
    }
};

function buildModernMenu() {
    const menu = document.getElementById('modernMobileMenu');
    
    // ✅ ቋንቋውን ከአለምአቀፍ ተለዋዋጭ አንብብ
    const currentLang = window.currentLang || 'am'; 
    
    const menuTranslations = {
        am: { med: "መድኃኒት", sell: "ሽያጭ", exp: "ወጪዎች", inv: "ክምችት", dash: "ዳሽቦርድ", rep: "ሪፖርቶች", settings: "ሴቲንግ", credit: "ክሬዲት" },
        en: { med: "Medicine", sell: "Sales", exp: "Expenses", inv: "Inventory", dash: "Dashboard", rep: "Reports", settings: "Settings", credit: "Credit" }
    };
    const t = menuTranslations[currentLang];

    const isBasic = window.currentUserPlan === 'basic';
    // ✅ የ PRO ምልክቱ በትክክለኛው ቋንቋ እንዲሆን
    const creditMenuTitle = isBasic ? `${t.credit} <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span>` : t.credit;

    const menuData = [
        { section: '💊 ' + t.med, items: [ { id: 'sub1_1', panel: 'panel1', title: 'Medicine List', icon: '📋' }, { id: 'sub1_2', panel: 'panel1', title: 'Add Medicine', icon: '➕' }, { id: 'sub1_3', panel: 'panel1', title: 'Categories', icon: '🗂️' } ] },
        { section: '🛒 ' + t.sell, items: [ { id: 'sub2_1', panel: 'panel2', title: 'New Sale', icon: '🛒' }, { id: 'sub2_2', panel: 'panel2', title: 'Quick Sale', icon: '⚡' }, { id: 'sub2_3', panel: 'panel2', title: 'Sales History', icon: '📜' } ] },
        { section: '💸 ' + t.exp, items: [ { id: 'sub3_1', panel: 'panel3', title: 'Daily Expense', icon: '💸' }, { id: 'sub3_2', panel: 'panel3', title: 'Fixed Expense', icon: '🏢' }, { id: 'sub3_list', panel: 'panel3', title: 'Expense List', icon: '📋' }, { id: 'sub3_3', panel: 'panel3', title: 'Categories', icon: '🗂️' } ] },
        { section: '📦 ' + t.inv, items: [ { id: 'sub4_1', panel: 'panel4', title: 'Inventory List', icon: '📦' }, { id: 'sub4_2', panel: 'panel4', title: 'Expiry & Low Stock', icon: '⚠️' }, { id: 'sub4_3', panel: 'panel4', title: 'Stock Adjust', icon: '🔧' }, { id: 'sub4_4', panel: 'panel4', title: 'Purchase History', icon: '📥' }, { id: 'sub4_5', panel: 'panel4', title: 'Auto Re-order', icon: '🛒' } ] },
        { section: '📊 ' + t.dash + ' & ' + t.rep, items: [ { id: null, panel: 'panel7', title: 'Dashboard', icon: '📊' }, { id: 'sub8_1', panel: 'panel8', title: 'General Report', icon: '📄' }, { id: 'sub8_2', panel: 'panel8', title: 'Daily Report', icon: '📅' }, { id: 'sub8_3', panel: 'panel8', title: 'Monthly Report', icon: '📆' } ] },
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
}
window.modernNavClick = function(panelId, subPanelId, title) {
    document.getElementById('modernMobileMenu').classList.remove('open');
    document.getElementById('mobileHeaderTitle').classList.remove('open');
    document.getElementById('currentMobileTabTitle').innerText = title;
    switchPage(panelId, subPanelId, null);
    document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
    const navItem = document.querySelector(`.mobile-nav-item[data-tab="${panelId}"]`);
    if (navItem) navItem.classList.add('active');
};

window.mobileNavClick = function(panelId, subPanelId, element) {
    let title = "Dashboard";
    if(panelId === 'panel1') title = "Medicine List";
    if(panelId === 'panel2') title = "New Sale";
    if(panelId === 'panel9') title = "Settings";
    document.getElementById('currentMobileTabTitle').innerText = title;
    switchPage(panelId, subPanelId, null);
    document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
    const navItem = document.querySelector(`.mobile-nav-item[data-tab="${panelId}"]`);
    if (navItem) navItem.classList.add('active');
};

document.addEventListener('click', function(event) {
    const menu = document.getElementById('modernMobileMenu');
    const title = document.getElementById('mobileHeaderTitle');
    if (menu && menu.classList.contains('open')) {
        if (!menu.contains(event.target) && !title.contains(event.target)) {
            menu.classList.remove('open');
            title.classList.remove('open');
        }
    }
});

// ==========================================
// 🌟 PAGE ROUTING & UI LOGIC
// ==========================================
window.switchPage = function(panelId, subPanelId, element) {
    // ✅ የ Pro ፕላን መቆጣጠሪያ
    if (panelId === 'panel10' && window.currentUserPlan === 'basic') {
        showProPlanModal();
        return;
    }

    // ✅ ሁሉንም ታቦች ደብቅ (በግዳጅ)
    document.querySelectorAll('.panel').forEach(p => { 
        p.classList.remove('active'); 
        p.style.display = 'none'; 
    });
    document.querySelectorAll('.sub-panel').forEach(sp => { 
        sp.classList.remove('active'); 
        sp.style.display = 'none'; 
    });

    // ✅ የተመረጠውን ታብ ብቻ አሳይ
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

// ==========================================
// AUTH & LOADING
// ==========================================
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
        document.getElementById('hdrUserEmail').innerText = userEmail;
        document.getElementById('hdrUserInitial').innerText = userEmail.charAt(0).toUpperCase() || 'U'; 
        const roleElement = document.getElementById('hdrUserRole'); 
        if (currentUserRole === 'owner') { roleElement.innerText = '👑 Owner'; roleElement.style.background = 'rgba(16, 185, 129, 0.1)'; roleElement.style.color = 'var(--primary)'; } 
        else if (currentUserRole === 'manager') { roleElement.innerText = '🎯 Manager'; roleElement.style.background = 'rgba(59, 130, 246, 0.1)'; roleElement.style.color = '#3b82f6'; } 
        else if (currentUserRole === 'accountant') { roleElement.innerText = '📊 Accountant'; roleElement.style.background = 'rgba(139, 92, 246, 0.1)'; roleElement.style.color = '#8b5cf6'; } 
        else { roleElement.innerText = '👤 Employee'; roleElement.style.background = 'var(--border)'; roleElement.style.color = 'var(--text-main)'; } 
        
        if (currentUserPharmacyId) {
            const phDoc = await getDoc(doc(db, 'pharmacies', currentUserPharmacyId));
            if (phDoc.exists()) {
                const phData = phDoc.data();
                document.getElementById('hdrPharmacyName').innerText = phData.name || 'HaniTech Pharmacy'; 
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

                                                                // ✅ የ Credit ሜኑ ማስተካከያ (Basic ሲሆን Pro ምልክት ይዞ ይታያል)
                const creditMenu = document.getElementById('menu_credit');
                const creditPanel = document.getElementById('panel10');
                
                if (creditMenu && creditPanel) {
                    // 1. መጀመሪያ ሁልጊዜ ሜኑውን እና ገጹን አሳይ (በግዳጅ)
                    creditMenu.style.setProperty('display', 'block', 'important'); 
                    creditPanel.style.setProperty('display', 'block', 'important');
                    
                    const creditLabel = creditMenu.querySelector('.menu-header');
                    
                    if (currentPlan === 'basic') {
                        // 2. ገጹን ደብቅ (ሜኑው ግን ይታያል)
                        creditPanel.style.setProperty('display', 'none', 'important'); 
                        creditPanel.classList.remove('active');
                        
                        if(creditLabel) {
                            // 3. "PRO" ምልክት ጨምር
                            creditLabel.innerHTML = `<div class="m-left"><i>💳</i> <span data-lang="credit">Credit</span> <span style="font-size:10px; background:#fef3c7; color:#d97706; padding:2px 6px; border-radius:4px; margin-left:5px; font-weight:bold;">PRO</span></div>`;
                            
                            // 4. ሲነካ ማሳወቂያ እንዲሰጥ (ወደ ገጹ እንዳይሄድ)
                            creditLabel.onclick = function(e) { 
                                e.preventDefault(); 
                                e.stopPropagation(); 
                                showProPlanModal(e); 
                            };
                        }
                    } else {
                        // 5. Pro Plan ሲሆን
                        if (creditLabel) {
                            creditLabel.innerHTML = `<div class="m-left"><i>💳</i> <span data-lang="credit">Credit</span></div>`;
                            creditLabel.onclick = function(e) { switchPage('panel10', null, creditLabel); };
                        }
                    }
                }

                // ✅ የ Stock Transfer ማስተካከያ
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

                // ✅ የ Branch መጨመሪያ ማስተካከያ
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
                    document.body.classList.add('dark-mode');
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
    setTimeout(checkSystemAlerts, 2000);
} 

window.checkSystemAlerts = function() {
    if (!allMedicines || allMedicines.length === 0) return; 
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
    if (alertHtml !== '') {
        const bodyEl = document.getElementById('systemAlertBody');
        if (bodyEl) { bodyEl.innerHTML = alertHtml; document.getElementById('systemAlertModal').classList.add('open'); }
    }
}; 

function setupRealtimeListeners() {
    if(unsubMedicines) unsubMedicines(); if(unsubSales) unsubSales(); if(unsubExpenses) unsubExpenses(); if(unsubFixed) unsubFixed(); if(unsubCredit) unsubCredit(); if(unsubQuickSales) unsubQuickSales();

    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
    const dateLimit = threeMonthsAgo.toISOString().split('T')[0];
    const isRestricted = (currentUserBranch && currentUserBranch !== 'all');

    let medQuery = isRestricted ? query(collection(db, 'medicines'), where('pharmacyId', '==', currentUserPharmacyId), where('branch', '==', currentUserBranch)) : query(collection(db, 'medicines'), where('pharmacyId', '==', currentUserPharmacyId));
    unsubMedicines = onSnapshot(medQuery, (snapshot) => { let temp = []; snapshot.forEach(doc => temp.push({ id: doc.id, ...doc.data() })); temp.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)); allMedicines = temp; renderMedList(); loadInventory(); renderSellProducts(); setTimeout(applyUniversalMobileCollapse, 100); });
    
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

// ==========================================
// 🌐 SETTINGS, SECURITY & TRANSLATIONS
// ==========================================
window.previewLanguage = function(lang) { applyLanguage(lang); };
        // ✅ ገጹ ሲጫን የተመረጠውን ቋንቋ አስነብብ
try {
    const savedLang = localStorage.getItem('hanitech_lang');
    if (savedLang) {
        window.currentLang = savedLang;
    } else {
        window.currentLang = 'am'; // ነባሪ
    }
} catch(e) {
    window.currentLang = 'am';
}

// ✅ ራስ-ሰር ተርጓሚ (Automatic Dictionary)
const autoTranslations = {
    // Main Menus
    "Medicine": "መድኃኒት", "Sales": "ሽያጭ", "Expenses": "ወጪዎች", "Inventory": "ክምችት", "Dashboard": "ዳሽቦርድ", "Reports": "ሪፖርቶች", "Settings": "ሴቲንግ", "Credit": "ክሬዲት",
    // Sub Menus
    "Medicine List": "የመድኃኒት ዝርዝር", "Add Medicine": "መድኃኒት ጨምር", "Categories": "ምድቦች",
    "New Sale": "አዲስ ሽያጭ", "Quick Sale": "ፈጣን ሽያጭ", "Sales History": "የሽያጭ ታሪክ",
    "Daily Expense": "ዕለታዊ ወጪ", "Fixed Expense": "ቋሚ ወጪ", "Expense List": "የወጪ ዝርዝር",
    "Inventory List": "የክምችት ዝርዝር", "Expiry & Low Stock": "ጊዜ ማለፍ እና ክምችት", "Stock Adjust": "ክምችት አስተካክል", "Purchase History": "የግዢ ታሪክ", "Auto Re-order": "ራስ-ሰር ማዘዣ",
    "General Report": "አጠቃላይ ሪፖርት", "Daily Report": "ዕለታዊ ሪፖርት", "Monthly Report": "ወርሃዊ ሪፖርት",
    "Credit Management": "ክሬዲት አስተዳደር",
    // General UI
    "Sign Out": "ውጣ", "Branch": "ቅርንጫፍ", "Type": "ዓይነት", "Category": "ምድብ", "Sub Cat": "ንዑስ ምድብ",
    "Item Name": "የዕቃ ስም", "Batch": "ባች", "Exp Date": "የሚያልቅበት ቀን", "Supplier": "አቅራቢ",
    "Cost": "የግዢ ዋጋ", "Price": "የሽያጭ ዋጋ", "Qty": "ብዛት", "Action": "ተግባር",
    "All Types": "ሁሉም ዓይነቶች", "All Branches": "ሁሉም ቅርንጫፎች",
    "Show": "አሳይ", "entries": "መዝገቦች", "Page": "ገጽ", "Prev": "ቀዳሚ", "Next": "ቀጣይ",
    "Revenue": "ገቢ", "Net Profit": "ትርፍ", "Transactions": "ግብይቶች",
    "Save": "አስቀምጥ", "Delete": "አጥፋ", "Edit": "አስተካክል", "Close": "ዝጋ", "Print": "አትም", "Search": "ፈልግ"
};

function applyLanguage(lang) {
    // ✅ ቋንቋውን በአለምአቀፍ ተለዋዋጭ አስቀምጠው
    window.currentLang = lang;
    try { localStorage.setItem('hanitech_lang', lang); } catch (e) {}

    // 1. የግራ ሜኑ ዋና ርዕሶች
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

    // 2. ንዑስ ሜኑዎችን እና ሌሎች ጽሑፎችን በራስ-ሰር መቀየር
    const subMenus = document.querySelectorAll('.sub-menu label');
    subMenus.forEach(el => {
        // የውስጡን ጽሑፍ ማውጣት (አይኮን ሳይጨምር)
        let text = el.innerText.replace(/[^\w\s&]/g, '').trim();
        if(!text) {
            // አይኮን ካለው በመጨረሻ ያለውን ጽሑፍ እንውሰድ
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

    // 3. ሌሎች በገጹ ላይ ያሉ ጽሑፎች (Buttons, Labels, Table Headers)
    const allElements = document.querySelectorAll('button, th, h4, span, div, option, p');
    allElements.forEach(el => {
        if (el.children.length > 0) return; 
        let text = el.innerText || el.textContent;
        if (!text) return;
        text = text.trim();
        const isAmharic = /[\u1200-\u137F]/.test(text);

        if (lang === 'am' && !isAmharic) {
            if (autoTranslations[text]) el.innerText = autoTranslations[text];
        } else if (lang === 'en' && isAmharic) {
            const reverseText = Object.keys(autoTranslations).find(key => autoTranslations[key] === text);
            if (reverseText) el.innerText = reverseText;
        }
    });

    // 4. የፕላስሆልደር ጽሑፎች
    const placeholders = {
        "Search by name or batch...": "በስም ወይም በባች ፈልግ...", "Type to search category...": "ምድብ ለመፈለግ ጻፍ...",
        "Type to search subcategory...": "ንዑስ ምድብ ለመፈለግ ጻፍ...", "Search Product by name or barcode...": "በስም ወይም በባርኮድ ፈልግ...",
        "e.g. Paracetamol": "ለምሳሌ፦ ፓራሲታሞል", "Scan or type barcode...": "ባርኮድ ስካን አድርግ ወይም ጻፍ...",
        "Search...": "ፈልግ...", "Type to search...": "ለመፈለግ ጻፍ..."
    };
    document.querySelectorAll('input').forEach(input => {
        const ph = input.placeholder;
        if (!ph) return;
        const isAmharicPh = /[\u1200-\u137F]/.test(ph);
        if (lang === 'am' && !isAmharicPh && placeholders[ph]) input.placeholder = placeholders[ph];
        else if (lang === 'en' && isAmharicPh) {
            const reversePh = Object.keys(placeholders).find(key => placeholders[key] === ph);
            if (reversePh) input.placeholder = reversePh;
        }
    });

    // 5. የሞባይል ሜኑ ክፍት ካለ እንዲዘመን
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

// ==========================================
// 👥 EMPLOYEE MANAGEMENT
// ==========================================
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
            const accessText = emp.viewAllBranches ? '<span style="color:#3b82f6; font-weight:bold;">🌍 All Branches</span>' : `<span style="color:var(--primary); font-weight:bold;">🏢 ${emp.branch || '-'}</span>`;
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
    if (isDark) document.body.classList.add('dark-mode');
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
            toggleDarkMode(data.darkMode || false);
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
        applyLanguage(language); toggleDarkMode(darkMode);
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
                        // ✅ የ Credit ሜኑ መደበቂያ (Basic ፕላን ላይ ሜኑው እንዳይጠፋ ጥበቃ አድርገናል)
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

// ==========================================
// 🖨️ PRINT RECEIPT & SCANNER
// ==========================================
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
        <div style="text-align: center; margin-top: 20px; font-size: 11px;"><p>Thank you for your business!</p><p>Powered by HaniTech</p></div>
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
        historyHtml += `<div style="padding: 12px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between;"><div><div style="font-weight: 600; color: var(--text-main);">${s.medicineName}</div><div style="font-size: 12px; color: var(--text-muted);">${s.date} | Qty: ${s.quantity}</div></div><div style="text-align: right;"><div style="font-weight: 700; color: var(--primary);">${paid.toFixed(2)} ETB</div>${unpaid > 0 ? `<div style="font-size: 11px; color: #ef4444;">Debt: ${unpaid.toFixed(2)}</div>` : ''}</div></div>`;
    });
    modalBody.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;"><div style="width: 60px; height: 60px; border-radius: 50%; background: rgba(16, 185, 129, 0.1); color: var(--primary); display: flex; align-items: center; justify-content: center; font-size: 24px; margin: 0 auto 10px;">👤</div><h3 style="font-size: 18px; font-weight: 800; margin-bottom: 5px;">${customerName}</h3></div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
            <div style="background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 15px; text-align: center;"><div style="font-size: 12px; color: var(--text-muted);">Total Purchases</div><div style="font-size: 18px; font-weight: 800; color: var(--text-main);">${cSales.length}</div></div>
            <div style="background: rgba(239, 68, 68, 0.05); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 8px; padding: 15px; text-align: center;"><div style="font-size: 12px; color: #ef4444;">Current Debt</div><div style="font-size: 18px; font-weight: 800; color: #ef4444;">${totalDebt.toFixed(2)} ETB</div></div>
        </div>
        <h4 style="font-size: 14px; font-weight: 700; margin-bottom: 10px; border-bottom: 1px solid var(--border); padding-bottom: 10px;">📜 Purchase History</h4>
        <div style="max-height: 300px; overflow-y: auto;">${historyHtml || '<p style="text-align: center; color: var(--text-muted); padding: 20px;">No purchases found.</p>'}</div>
    `;
    document.getElementById('customerModal').classList.add('open');
};

// ==========================================
// 🔄 CATEGORIES, BRANCHES & CUSTOMERS
// ==========================================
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
    try { await setDoc(doc(db, 'customers', currentUserPharmacyId + '_' + name), { name, pharmacyId: currentUserPharmacyId }); document.getElementById('newCustomer').value = ''; loadCustomers(); logActivity(`added new customer: ${name}`); } catch(e) { alert(e.message); }
}; 

window.deleteCustomer = async function(name) {
    if(!confirm('Delete this customer?')) return;
    try { await deleteDoc(doc(db, 'customers', currentUserPharmacyId + '_' + name)); loadCustomers(); logActivity(`deleted customer: ${name}`); } catch(e) { alert(e.message); }
}; 

// ==========================================
// 💊 MEDICINE CRUD
// ==========================================
window.addMedicine = async function() {
    const type = document.getElementById('medType').value; const category = document.getElementById('medCategory').value;
    const subcategory = document.getElementById('medSubcategory').value; 
    let branch = document.getElementById('medBranch').value;
    if (currentUserBranch !== 'all') branch = currentUserBranch;
    
    if (!subcategory) { alert('Enter subcategory'); return; }
    const name = document.getElementById('medName').value.trim(); 
    const cost = parseFloat(document.getElementById('medCost').value); 
    const price = parseFloat(document.getElementById('medPrice').value); 
    const qty = parseInt(document.getElementById('medQty').value); 
    let batch = document.getElementById('medBatch').value.trim(); 
    let expiry = document.getElementById('medExpiry').value; 
    let supplier = document.getElementById('medSupplier').value.trim(); 
    if (type === 'medicine') { 
    if (!batch || !expiry) { alert('Fill batch and expiry date'); return; } 
} else { 
    batch = batch || '-'; 
    expiry = expiry || '-'; 
    supplier = supplier || '-'; 
}
    if (!category || !subcategory || !name || isNaN(cost) || isNaN(price) || isNaN(qty) || qty <= 0) { alert('Fill all fields correctly'); return; } 
    try {
        const exists = (allSubcategories[category] || []).find(s => s.name === subcategory);
        if (!exists) { await addDoc(collection(db, 'subcategories'), { name: subcategory, categoryName: category, pharmacyId: currentUserPharmacyId }); }
        const barcode = document.getElementById('medBarcode').value.trim();
        await addDoc(collection(db, 'medicines'), { type, category, subcategory, name, barcode, batch, expiry, supplier, cost, price, quantity: qty, branch, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId });
        logActivity(`added medicine: ${name} (Qty: ${qty})`);
        alert('✅ Medicine saved!');
        document.getElementById('medName').value = ''; document.getElementById('medBatch').value = ''; document.getElementById('medExpiry').value = ''; document.getElementById('medSupplier').value = ''; document.getElementById('medCost').value = ''; document.getElementById('medPrice').value = ''; document.getElementById('medQty').value = '';
        loadCategories();
    } catch (err) { alert('Error: ' + err.message); }
}; 

window.formatMedType = function(type) {
    const map = {
        medicine: '💊 Medicine',
        cosmetic: '🧴 Cosmetics',
        medical_equipment: '🩺 Medical Equipment',
        supplements: '🧪 Supplements',
        baby_care: '👶 Baby Care',
        home_personal_care: '🏠 Home & Personal Care'
    };
    return map[type] || '💊 Medicine';
};
    
window.renderMedList = function() {
    const filter = document.getElementById('filterTypeMed').value; 
    const branchFilter = document.getElementById('filterBranchMed').value;
    const search = (document.getElementById('searchMedList')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('medRowsPerPage').value) || 10;
    let filtered = allMedicines; 
    if (filter !== 'all') filtered = filtered.filter(m => m.type === filter); 
    if (branchFilter !== 'all') filtered = filtered.filter(m => m.branch === branchFilter);
    if (search) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(search) || (m.batch||'').toLowerCase().includes(search) || (m.category||'').toLowerCase().includes(search));
    const tableBody = document.getElementById('medTableBody'); if(!tableBody) return;
    if(filtered.length === 0) { tableBody.innerHTML = '<tr><td colspan="12" style="text-align:center; color:var(--text-muted);">No medicines found.</td></tr>'; document.getElementById('medPageInfo').innerText = `Page 1 of 1`; return; }
    const totalPages = Math.ceil(filtered.length / rowsPerPage);
    if(medPage > totalPages) medPage = totalPages;
    if(medPage < 1) medPage = 1;
    const start = (medPage - 1) * rowsPerPage;
    const paginated = filtered.slice(start, start + rowsPerPage);
    let tableHtml = '';
    paginated.forEach(m => {
        const isLowStock = m.quantity <= lowStockThreshold; const qtyColor = isLowStock ? 'color: #ef4444; font-weight: bold;' : 'color: var(--primary); font-weight: bold;';
        tableHtml += `<tr>
            <td>${m.branch || 'Main'}</td><td>${formatMedType(m.type)}</td>
            <td>${m.category || '-'}</td><td>${m.subcategory || '-'}</td>
            <td><strong>${m.name}</strong></td><td>${m.batch || '-'}</td><td>${m.expiry || '-'}</td>
            <td>${m.supplier || '-'}</td><td>${formatMoney(m.cost)} ETB</td><td>${formatMoney(m.price)} ETB</td>
            <td style="${qtyColor}">${formatNum(m.quantity)}</td>
            <td><button class="action-btn btn-edit" onclick="editMedicine('${m.id}')">✏️ Edit</button><button class="action-btn btn-delete" onclick="deleteMedicine('${m.id}')">🗑️ Delete</button></td>
        </tr>`;
    });
    tableBody.innerHTML = tableHtml;
    document.getElementById('medPageInfo').innerText = `Page ${medPage} of ${totalPages}`;
    document.getElementById('btnPrevMed').disabled = medPage === 1;
    document.getElementById('btnNextMed').disabled = medPage === totalPages;
};

window.changeMedPage = function(dir) { medPage += dir; renderMedList(); };

window.editMedicine = function(id) {
    const med = allMedicines.find(m => m.id === id); if(!med) return;
    switchPage('panel1', 'sub1_2', null); 
    document.getElementById('medType').value = med.type; onMedTypeChange();
    document.getElementById('medBranch').value = med.branch || 'all';
    document.getElementById('medCategory').value = med.category || ''; loadSubcategoriesForSelectedCategory();
    setTimeout(() => {
        document.getElementById('medSubcategory').value = med.subcategory || '';
        document.getElementById('medName').value = med.name || ''; document.getElementById('medBatch').value = med.batch || ''; document.getElementById('medExpiry').value = med.expiry || ''; document.getElementById('medSupplier').value = med.supplier || ''; document.getElementById('medCost').value = med.cost || ''; document.getElementById('medPrice').value = med.price || ''; document.getElementById('medQty').value = med.quantity || '';
    }, 200);
    const saveBtn = document.getElementById('btnSaveMed'); saveBtn.innerText = '🔄 Update Medicine';
    saveBtn.onclick = async function() {
        try {
            let updateBranch = document.getElementById('medBranch').value;
            if (currentUserBranch !== 'all') updateBranch = currentUserBranch;

            await updateDoc(doc(db, 'medicines', id), { type: document.getElementById('medType').value, branch: updateBranch, category: document.getElementById('medCategory').value, subcategory: document.getElementById('medSubcategory').value, name: document.getElementById('medName').value.trim(), batch: document.getElementById('medBatch').value.trim(), expiry: document.getElementById('medExpiry').value, supplier: document.getElementById('medSupplier').value.trim(), cost: parseFloat(document.getElementById('medCost').value), price: parseFloat(document.getElementById('medPrice').value), quantity: parseInt(document.getElementById('medQty').value) });
            logActivity(`updated medicine: ${document.getElementById('medName').value}`);
            alert('✅ Medicine updated!'); switchPage('panel1', 'sub1_1', null); 
            document.getElementById('medName').value = ''; document.getElementById('medBatch').value = ''; document.getElementById('medCost').value = ''; document.getElementById('medPrice').value = ''; document.getElementById('medQty').value = '';
            saveBtn.innerText = '💾 Save Medicine'; saveBtn.onclick = addMedicine;
        } catch(e) { alert(e.message); }
    };
};

window.deleteMedicine = async function(id) {
    if(!confirm('Delete this medicine?')) return;
    try { 
        const med = allMedicines.find(m => m.id === id);
        await deleteDoc(doc(db, 'medicines', id)); 
        logActivity(`deleted medicine: ${med?.name || 'Unknown'}`);
        alert('✅ Deleted!'); 
    } catch(e) { alert('Error: ' + e.message); }
};

// ==========================================
// 🛒 POS / CART / SALES
// ==========================================
window.toggleCreditFields = function() {
    const method = document.getElementById('sellPaymentMethod').value;
    const fields = document.getElementById('creditFields');
    if (method === 'credit') { fields.style.display = 'block'; } 
    else { fields.style.display = 'none'; }
};

let posPage = 1;
const posRowsPerPage = 12;

window.renderSellProducts = function() {
    const search = (document.getElementById('searchSellInput')?.value || '').toLowerCase(); 
    const listEl = document.getElementById('sellProductList'); 
    if(!listEl) return; 
    const catFiltersEl = document.getElementById('categoryFilters');
    if(catFiltersEl && catFiltersEl.innerHTML === '') {
        let catHtml = `<button class="btn ${currentCategoryFilter === 'all' ? 'btn-primary' : 'btn-outline'}" style="width:auto; padding:6px 16px; border-radius:20px; font-size:12px; margin-top:0; white-space:nowrap;" onclick="setCategoryFilter('all')">All</button>`;
        allCategories.forEach(c => {
            catHtml += `<button class="btn ${currentCategoryFilter === c ? 'btn-primary' : 'btn-outline'}" style="width:auto; padding:6px 16px; border-radius:20px; font-size:12px; margin-top:0; white-space:nowrap;" onclick="setCategoryFilter('${c}')">${c}</button>`;
        });
        catFiltersEl.innerHTML = catHtml;
    }
    let filtered = allMedicines.filter(m => m.quantity > 0); 
    if (currentCategoryFilter !== 'all') filtered = filtered.filter(m => m.category === currentCategoryFilter);
    if (search) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(search) || (m.category||'').toLowerCase().includes(search) || (m.batch||'').toLowerCase().includes(search)); 
    if (filtered.length === 0) { 
        listEl.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:var(--text-muted); padding:20px;">No products found.</div>'; 
        const info = document.getElementById('posPageInfo'); if (info) info.innerText = 'Page 1 of 1';
        const prev = document.getElementById('btnPrevPos'); if (prev) prev.disabled = true;
        const next = document.getElementById('btnNextPos'); if (next) next.disabled = true;
        return; 
    } 
    const totalPages = Math.ceil(filtered.length / posRowsPerPage);
    if (posPage > totalPages) posPage = totalPages;
    if (posPage < 1) posPage = 1;
    const start = (posPage - 1) * posRowsPerPage;
    const paginated = filtered.slice(start, start + posRowsPerPage);
    let html = '';
    paginated.forEach(m => { 
        html += `<div class="product-card" onclick="addToCart('${m.id}', 1)">
            <div><div class="p-name">${m.name}</div><div class="p-meta">${m.category} | Stock: ${m.quantity}</div></div>
            <div class="p-price">${formatMoney(m.price)} ETB</div>
        </div>`;
    });
    listEl.innerHTML = html;
    const info = document.getElementById('posPageInfo');
    if (info) info.innerText = `Page ${posPage} of ${totalPages} (${filtered.length} items)`;
    const prev = document.getElementById('btnPrevPos'); if (prev) prev.disabled = (posPage === 1);
    const next = document.getElementById('btnNextPos'); if (next) next.disabled = (posPage === totalPages);
}; 

window.changePosPage = function(dir) {
    posPage += dir;
    renderSellProducts();
    const grid = document.getElementById('sellProductList');
    if (grid) grid.scrollTop = 0;
};

window.setCategoryFilter = function(cat) {
    currentCategoryFilter = cat;
    posPage = 1;
    document.getElementById('categoryFilters').innerHTML = ''; 
    renderSellProducts();
};

window.addToCart = function(id, qty) {
    qty = parseInt(qty); if(isNaN(qty) || qty <= 0) return; const med = allMedicines.find(m => m.id === id);
    if(!med || med.quantity < qty) { alert(`Not enough stock! Available: ${med.quantity}`); return; } 
    const existing = cart.find(c => c.id === id); 
    if(existing) { if(existing.qty + qty > med.quantity) { alert('Not enough stock'); return; } existing.qty += qty; } 
    else cart.push({ id, name: med.name, price: med.price, qty }); 
    renderCart(); document.getElementById('searchSellInput').value = ''; posPage = 1; renderSellProducts();
}; 

function renderCart() {
    const listEl = document.getElementById('cartList'); 
    if(cart.length === 0) { listEl.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:40px 0;">Cart is empty</div>'; document.getElementById('cartTotal').innerText = '0.00 ETB'; return; } 
    let html = ''; let total = 0;
    cart.forEach((c, i) => { 
        total += c.price * c.qty; 
        html += `<div class="cart-item">
            <div class="ci-info"><div class="ci-name">${c.name}</div><div class="ci-price">${formatMoney(c.price)} ETB</div></div>
            <div class="ci-qty"><button onclick="updateCartQty(${i}, -1)">-</button><span>${c.qty}</span><button onclick="updateCartQty(${i}, 1)">+</button></div>
            <div class="ci-total">${formatMoney(c.price * c.qty)}</div>
            <div class="ci-del" onclick="removeFromCart(${i})">✕</div>
        </div>`; 
    });
    listEl.innerHTML = html; document.getElementById('cartTotal').innerText = formatMoney(total) + ' ETB';
} 

window.updateCartQty = function(index, change) {
    const item = cart[index]; if(!item) return;
    const med = allMedicines.find(m => m.id === item.id); if(!med) return;
    const newQty = item.qty + change;
    if (newQty <= 0) { removeFromCart(index); return; }
    if (newQty > med.quantity) { alert('Not enough stock!'); return; }
    item.qty = newQty; renderCart();
};

window.removeFromCart = function(i) { cart.splice(i, 1); renderCart(); };
window.clearCart = function() { cart = []; renderCart(); }; 

window.completeSale = async function(event) {
    if(cart.length === 0) { alert('Cart is empty'); return; }
    
    const date = document.getElementById('sellDate').value; 
    const receipt = document.getElementById('sellReceipt').value.trim(); 
    const paymentMethod = document.getElementById('sellPaymentMethod').value;
    if(!date) { alert('Select date'); return; } 
    
    let branch = document.getElementById('sellBranch').value;
    if (currentUserBranch !== 'all') branch = currentUserBranch;
    
    let totalAmount = cart.reduce((sum, item) => sum + (item.price * item.qty), 0); 
    let customer = '';
    let paidAmount = totalAmount;
    
    if (paymentMethod === 'credit') {
        customer = document.getElementById('sellCreditCustomer').value.trim();
        if (!customer) { alert('Enter customer name for credit'); return; }
        paidAmount = parseFloat(document.getElementById('sellCreditPaid').value) || 0;
        if (paidAmount > totalAmount) paidAmount = totalAmount;
    }

    // ✅ 1. ወዲያውኑ የቁልፉን ጽሑፍ ቀይር (Loading እንዲመስል)
    const btn = event.currentTarget || document.querySelector('.pos-cart-footer .btn-success');
    const originalText = btn ? btn.innerText : '💸 Complete Sale';
    if(btn) { btn.innerText = '⏳ በመመዝገብ ላይ...'; btn.disabled = true; }

    // ✅ 2. የካርቱን ኮፒ አድርግ (ለጀርባ ስራ)
    const cartCopy = [...cart]; 
    
    // ✅ 3. ወዲያውኑ ሪሴፕቱን አሳይ (ከመጥራት በፊት ሁሉንም መረጃ አስተላልፍ)
    printReceiptInstant(cartCopy, date, paymentMethod, customer, totalAmount, paidAmount);
    
    // ✅ 4. ካርቱን አጽዳ
    cart = []; 
    renderCart(); 
    document.getElementById('sellReceipt').value = '';
    document.getElementById('sellCreditCustomer').value = '';
    document.getElementById('sellCreditPaid').value = '';

    // ✅ 5. ዳታውን ወደ Firebase በጀርባ ላክ
    try {
        const salePromises = cartCopy.map(item => {
            const itemTotal = item.price * item.qty;
            const itemPaid = paymentMethod === 'credit' ? (itemTotal * (paidAmount/totalAmount)) : itemTotal;
            
            return addDoc(collection(db, 'sales'), { 
                medicineId: item.id, medicineName: item.name, quantity: item.qty, unitPrice: item.price, 
                total: itemTotal, paymentMethod: paymentMethod, paidAmount: itemPaid, 
                date: date, branch: branch, customer, receipt, timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId 
            }).then(() => {
                return updateDoc(doc(db, 'medicines', item.id), { quantity: increment(-item.qty) });
            });
        });

        await Promise.all(salePromises);
        logActivity(`completed sale (Total: ${totalAmount} ETB)`);
        renderUnpaidCredits();
        
        if(btn) { btn.innerText = originalText; btn.disabled = false; }
        
    } catch(e) { 
        alert("⚠️ ሽያጩ ላይ ችግር ተፈጥሯል። እባክህ ኢንተርኔትህን አረጋግጥ።"); 
        console.error(e);
        if(btn) { btn.innerText = originalText; btn.disabled = false; }
    }
};

// ✅ አዲስ የሪሴፕት ማሳያ (paidAmount ተካቷል)
function printReceiptInstant(cartItems, date, paymentMethod, customer, totalAmount, paidAmount) {
    const phName = document.getElementById('hdrPharmacyName').innerText;
    
    let receiptItemsHtml = '';
    cartItems.forEach(item => {
        receiptItemsHtml += `
            <tr>
                <td style="padding-top: 5px;">${item.name}</td>
                <td style="text-align: center; padding-top: 5px;">${item.qty}</td>
                <td style="text-align: right; padding-top: 5px;">${item.price * item.qty}</td>
            </tr>
        `;
    });

    const receiptHtml = `
        <div style="text-align:center; margin-bottom: 20px;"><h2 style="font-size: 20px; font-weight: bold; margin-bottom: 5px;">${phName}</h2><p style="font-size: 12px; margin: 0;">Receipt</p></div>
        <div style="border-bottom: 1px dashed #000; margin-bottom: 10px; padding-bottom: 10px;">
            <p style="margin: 2px 0; font-size: 12px;">Date: ${date}</p>
            <p style="margin: 2px 0; font-size: 12px;">Customer: ${customer || 'Walk-in'}</p>
        </div>
        <table style="width: 100%; font-size: 12px; margin-bottom: 10px;">
            <thead><tr style="border-bottom: 1px dashed #000;"><th style="text-align: left; padding-bottom: 5px;">Item</th><th style="text-align: center; padding-bottom: 5px;">Qty</th><th style="text-align: right; padding-bottom: 5px;">Total</th></tr></thead>
            <tbody>${receiptItemsHtml}</tbody>
        </table>
        <div style="border-top: 1px dashed #000; padding-top: 10px; font-size: 12px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Total:</span><strong>${totalAmount} ETB</strong></div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Paid:</span><strong>${paidAmount} ETB</strong></div>
            ${paidAmount < totalAmount ? `<div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Unpaid (Credit):</span><strong>${totalAmount - paidAmount} ETB</strong></div>` : ''}
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;"><span>Payment Method:</span><strong style="text-transform: uppercase;">${paymentMethod}</strong></div>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 11px;"><p>Thank you for your business!</p><p>Powered by HaniTech</p></div>
    `;
    
    document.getElementById('printableReceipt').innerHTML = receiptHtml;
    document.getElementById('receiptModal').classList.add('open');
}

window.addQuickSale = async function() {
    const type = document.getElementById('quickType').value; const branch = document.getElementById('quickBranch').value; const date = document.getElementById('quickDate').value; const amount = parseFloat(document.getElementById('quickAmount').value);
    if(!date || isNaN(amount) || amount <= 0) { alert('Fill all fields'); return; } 
    try { await addDoc(collection(db, 'quickSales'), { type, category: 'Quick', branch, date, amount, paymentMethod: 'cash', timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`added quick sale (${amount} ETB)`); alert('✅ Recorded!'); document.getElementById('quickAmount').value = ''; } catch(e) { alert(e.message); }
}; 

window.bulkRowCount = 0;

window.addBulkRow = function() {
    bulkRowCount++;
    const container = document.getElementById('bulkEntryRows');
    const rowDiv = document.createElement('div');
    rowDiv.id = `bulkRow_${bulkRowCount}`;
    rowDiv.style.cssText = "display:grid; grid-template-columns: 2fr 1fr 1fr 0.5fr; gap:10px; margin-bottom:8px; align-items:center;";
    rowDiv.innerHTML = `
        <div><input type="text" list="bulkMedList" class="bulk-input-name" placeholder="Search Name/Batch..." oninput="updateBulkRowInfo(this)" style="font-size:12px; padding:8px;"></div>
        <div><input type="number" class="bulk-input-qty" placeholder="Qty" style="font-size:12px; padding:8px;"></div>
        <div><select class="bulk-input-payment" style="font-size:12px; padding:8px;"><option value="cash">💵 Cash</option><option value="transfer">🏦 Transfer</option><option value="credit">📝 Credit</option></select></div>
        <div style="text-align:center;"><button onclick="document.getElementById('bulkRow_${bulkRowCount}').remove()" style="background:none; border:none; color:#ef4444; font-size:18px; cursor:pointer;">✕</button></div>
        <div style="grid-column: 1 / -1; font-size:11px; color:var(--text-muted); margin-top:-4px;" class="bulk-row-info"></div>
    `;
    container.appendChild(rowDiv);
    const datalist = document.getElementById('bulkMedList');
    if(datalist) {
        datalist.innerHTML = '';
        allMedicines.forEach(m => { datalist.innerHTML += `<option value="${m.name} | ${m.batch}">Stock: ${m.quantity} | Price: ${m.price}</option>`; });
    }
};

window.updateBulkRowInfo = function(input) {
    const val = input.value.trim();
    const row = input.closest('[id^="bulkRow_"]');
    const infoDiv = row.querySelector('.bulk-row-info');
    if(!val) { infoDiv.innerHTML = ''; return; }
    
    let med = null;
    
    // 1. በ Name | Batch አማራጭ (ከ datalist ሲመረጥ)
    if (val.includes('|')) {
        const parts = val.split('|').map(p => p.trim());
        const searchName = parts[0].toLowerCase();
        const searchBatch = parts[1] ? parts[1].toLowerCase() : '';
        med = allMedicines.find(m => (m.name && m.name.toLowerCase() === searchName) && (!searchBatch || (m.batch && m.batch.toLowerCase() === searchBatch)));
    } 
    // 2. በ ስም ወይም በ Batch ቁጥር ብቻ ሲፈለግ
    else {
        const lowerVal = val.toLowerCase();
        med = allMedicines.find(m => (m.batch || '').toLowerCase() === lowerVal) ||
              allMedicines.find(m => (m.name || '').toLowerCase() === lowerVal) ||
              allMedicines.find(m => (m.batch || '').toLowerCase().includes(lowerVal)) ||
              allMedicines.find(m => (m.name || '').toLowerCase().includes(lowerVal));
    }

    if (med) { 
        infoDiv.innerHTML = `✅ Found: <strong>${med.name}</strong> (Batch: ${med.batch || '-'}) | Available: ${med.quantity} | Price: ${med.price} ETB`; 
        infoDiv.style.color = 'var(--primary)'; 
    } 
    else { 
        infoDiv.innerHTML = `⚠️ Item not found in stock.`; 
        infoDiv.style.color = '#ef4444'; 
    }
};

window.saveBulkSales = async function() {
    const branch = document.getElementById('quickBulkBranch').value;
    const date = document.getElementById('quickBulkDate').value;
    if (!date) { alert('Select date'); return; }
    const rows = document.querySelectorAll('[id^="bulkRow_"]');
    let successCount = 0; let errorCount = 0;
    for (const row of rows) {
        const nameInput = row.querySelector('.bulk-input-name').value;
        const qtyInput = parseInt(row.querySelector('.bulk-input-qty').value);
        const paymentType = row.querySelector('.bulk-input-payment').value;
        if (!nameInput || isNaN(qtyInput) || qtyInput <= 0) continue;
        const parts = nameInput.split('|').map(p => p.trim());
        const searchName = parts[0].toLowerCase();
        const searchBatch = parts[1] ? parts[1].toLowerCase() : '';
        const med = allMedicines.find(m => (m.name && m.name.toLowerCase() === searchName) && (!searchBatch || (m.batch && m.batch.toLowerCase() === searchBatch)));
        if (med && med.quantity >= qtyInput) {
            try {
                await addDoc(collection(db, 'sales'), { 
                    medicineId: med.id, medicineName: med.name, quantity: qtyInput, unitPrice: med.price, 
                    total: med.price * qtyInput, paymentMethod: paymentType, paidAmount: med.price * qtyInput, 
                    date: date, branch: branch, customer: '', receipt: 'Bulk Entry', 
                    timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId 
                });
                await updateDoc(doc(db, 'medicines', med.id), { quantity: increment(-qtyInput) });
                successCount++;
            } catch(e) { errorCount++; }
        } else { errorCount++; }
    }
    if (successCount > 0) {
        alert(`✅ ${successCount} sales recorded! ${errorCount > 0 ? errorCount + ' failed.' : ''}`);
        logActivity(`completed bulk sale (${successCount} items)`);
        document.getElementById('bulkEntryRows').innerHTML = '';
        addBulkRow();
    } else { alert('❌ No valid sales found.'); }
};

// ==========================================
// 💸 EXPENSES
// ==========================================
window.addExpense = async function() {
    const cat = document.getElementById('expCat').value; const branch = document.getElementById('expBranch').value; const note = document.getElementById('expNote').value.trim(); const amount = parseFloat(document.getElementById('expAmount').value); const date = document.getElementById('expDate').value;
    if(!cat || isNaN(amount) || amount <= 0 || !date) { alert('Fill all fields'); return; }
    try { await addDoc(collection(db, 'expenses'), { category: cat, branch, note, amount, date, timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`added expense: ${amount} ETB`); alert('✅ Saved!'); document.getElementById('expNote').value = ''; document.getElementById('expAmount').value = ''; renderAllExpensesList(); } catch(e) { alert(e.message); }
}; 

window.addFixedExpense = async function() {
    const cat = document.getElementById('fixCat').value; const branch = document.getElementById('fixBranch').value; const note = document.getElementById('fixNote').value.trim(); const amount = parseFloat(document.getElementById('fixAmount').value); const month = document.getElementById('fixMonth').value;
    if(!cat || isNaN(amount) || amount <= 0 || !month) { alert('Fill all fields'); return; }
    try { await addDoc(collection(db, 'fixedExpenses'), { category: cat, branch, note, amount, month, timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId }); logActivity(`added fixed expense: ${amount} ETB`); alert('✅ Saved!'); document.getElementById('fixNote').value = ''; document.getElementById('fixAmount').value = ''; renderAllExpensesList(); } catch(e) { alert(e.message); }
}; 

window.editExpense = function(id) {
    const exp = allExpenses.find(e => e.id === id); if(!exp) return;
    document.getElementById('expCat').value = exp.category;
    document.getElementById('expBranch').value = exp.branch;
    document.getElementById('expAmount').value = exp.amount;
    document.getElementById('expDate').value = exp.date;
    document.getElementById('expNote').value = exp.note || '';
    const saveBtn = document.getElementById('btnSaveExp');
    saveBtn.innerText = '🔄 Update Expense';
    saveBtn.onclick = async function() {
        try {
            await updateDoc(doc(db, 'expenses', id), { category: document.getElementById('expCat').value, branch: document.getElementById('expBranch').value, amount: parseFloat(document.getElementById('expAmount').value), date: document.getElementById('expDate').value, note: document.getElementById('expNote').value.trim() });
            logActivity(`updated expense`);
            alert('✅ Expense updated!');
            saveBtn.innerText = '💾 Save Expense'; saveBtn.onclick = addExpense;
            document.getElementById('expAmount').value = ''; document.getElementById('expNote').value = '';
            renderAllExpensesList();
        } catch(e) { alert(e.message); }
    };
};

window.deleteExpense = async function(id) {
    if(!confirm('Delete this expense?')) return;
    try { await deleteDoc(doc(db, 'expenses', id)); logActivity(`deleted expense`); alert('✅ Deleted!'); renderAllExpensesList(); } catch(e) { alert(e.message); }
};

window.editFixedExpense = function(id) {
    const exp = allFixed.find(e => e.id === id); if(!exp) return;
    document.getElementById('fixCat').value = exp.category;
    document.getElementById('fixBranch').value = exp.branch;
    document.getElementById('fixAmount').value = exp.amount;
    document.getElementById('fixMonth').value = exp.month;
    document.getElementById('fixNote').value = exp.note || '';
    const saveBtn = document.getElementById('btnSaveFixExp');
    saveBtn.innerText = '🔄 Update Expense';
    saveBtn.onclick = async function() {
        try {
            await updateDoc(doc(db, 'fixedExpenses', id), { category: document.getElementById('fixCat').value, branch: document.getElementById('fixBranch').value, amount: parseFloat(document.getElementById('fixAmount').value), month: document.getElementById('fixMonth').value, note: document.getElementById('fixNote').value.trim() });
            logActivity(`updated fixed expense`);
            alert('✅ Fixed Expense updated!');
            saveBtn.innerText = '💾 Save Expense'; saveBtn.onclick = addFixedExpense;
            document.getElementById('fixAmount').value = ''; document.getElementById('fixNote').value = '';
            renderAllExpensesList();
        } catch(e) { alert(e.message); }
    };
};

window.deleteFixedExpense = async function(id) {
    if(!confirm('Delete this fixed expense?')) return;
    try { await deleteDoc(doc(db, 'fixedExpenses', id)); logActivity(`deleted fixed expense`); alert('✅ Deleted!'); renderAllExpensesList(); } catch(e) { alert(e.message); }
};

window.renderAllExpensesList = function() {
    const listEl = document.getElementById('allExpensesListDisplay');
    if(!listEl) return;
    const typeFilter = document.getElementById('listFilterType').value;
    const branchFilter = document.getElementById('listFilterBranch').value;
    const catFilter = document.getElementById('listFilterCategory').value;
    const dateFilter = document.getElementById('listFilterDate').value;
    const monthFilter = document.getElementById('listFilterMonth').value;
    let combined = [];
    if (typeFilter === 'all' || typeFilter === 'daily') {
        let dExp = allExpenses;
        if (branchFilter !== 'all') dExp = dExp.filter(e => e.branch === branchFilter);
        if (catFilter !== 'all') dExp = dExp.filter(e => e.category === catFilter);
        if (dateFilter) dExp = dExp.filter(e => e.date === dateFilter);
        if (monthFilter && !dateFilter) dExp = dExp.filter(e => e.date.startsWith(monthFilter));
        dExp.forEach(e => combined.push({ ...e, _type: 'daily', _displayDate: e.date }));
    }
    if (typeFilter === 'all' || typeFilter === 'fixed') {
        let fExp = allFixed;
        if (branchFilter !== 'all') fExp = fExp.filter(e => e.branch === branchFilter);
        if (catFilter !== 'all') fExp = fExp.filter(e => e.category === catFilter);
        if (monthFilter) fExp = fExp.filter(e => e.month === monthFilter);
        if (dateFilter) fExp = fExp.filter(e => e.month === dateFilter.slice(0, 7));
        fExp.forEach(e => combined.push({ ...e, _type: 'fixed', _displayDate: e.month }));
    }
    combined.sort((a, b) => b._displayDate.localeCompare(a._displayDate));
    if (combined.length === 0) {
        listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:30px;">No expenses found.</p>';
        return;
    }
    let totalAmount = 0;
    let html = `<div style="display:grid; grid-template-columns:1fr 1fr; gap:15px; margin-bottom:20px;">
        <div class="summary-box red" style="margin-bottom:0; padding:15px;"><div class="label">Total Expenses Count</div><div class="value" style="font-size:22px;">${combined.length}</div></div>
        <div class="summary-box red" style="margin-bottom:0; padding:15px;"><div class="label">Total Amount</div><div class="value" style="font-size:22px;">0.00 ETB</div></div>
    </div>`;
    html += `<div style="background:var(--card-bg); border-radius:8px; border:1px solid var(--border); overflow:hidden;"><table class="data-table" style="border:none;"><thead><tr><th>Type</th><th>Date/Month</th><th>Category</th><th>Branch</th><th>Note</th><th>Amount</th><th>Action</th></tr></thead><tbody>`;
    combined.forEach(e => {
        totalAmount += e.amount;
        const typeBadge = e._type === 'daily' ? '<span style="background:rgba(59, 130, 246, 0.1); color:#3b82f6; padding:2px 8px; border-radius:12px; font-size:11px;">Daily</span>' : '<span style="background:rgba(245, 158, 11, 0.1); color:#d97706; padding:2px 8px; border-radius:12px; font-size:11px;">Fixed</span>';
        html += `<tr><td>${typeBadge}</td><td>${e._displayDate}</td><td>${e.category}</td><td>${e.branch || 'Main'}</td><td style="color:var(--text-muted); font-size:12px;">${e.note || '-'}</td><td style="font-weight:bold; color:#ef4444;">${e.amount.toFixed(2)} ETB</td><td>${e._type === 'daily' ? `<button onclick="editExpense('${e.id}')" class="action-btn btn-edit">✏️</button><button onclick="deleteExpense('${e.id}'); renderAllExpensesList();" class="action-btn btn-delete">🗑️</button>` : `<button onclick="editFixedExpense('${e.id}')" class="action-btn btn-edit">✏️</button><button onclick="deleteFixedExpense('${e.id}'); renderAllExpensesList();" class="action-btn btn-delete">🗑️</button>`}</td></tr>`;
    });
    html += `</tbody></table></div>`;
    html = html.replace('0.00 ETB', totalAmount.toFixed(2) + ' ETB');
    listEl.innerHTML = html;
};

// ==========================================
// 📦 INVENTORY
// ==========================================
window.loadInventory = function() {
    const listEl = document.getElementById('inventoryList');
    const filter = document.getElementById('filterTypeInv').value;
    const catFilter = document.getElementById('filterCategoryInv').value;
    const branchFilter = document.getElementById('filterBranchInv').value;
    const search = (document.getElementById('searchInventory')?.value || '').toLowerCase();
    let filtered = allMedicines;
    if (filter !== 'all') filtered = filtered.filter(m => m.type === filter);
    if (catFilter !== 'all') filtered = filtered.filter(m => m.category === catFilter);
    if (branchFilter !== 'all') filtered = filtered.filter(m => m.branch === branchFilter);
    if (search) filtered = filtered.filter(m => (m.name||'').toLowerCase().includes(search) || (m.batch||'').toLowerCase().includes(search) || (m.category||'').toLowerCase().includes(search));
    if (filtered.length === 0) { listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">No inventory items found.</p>'; document.getElementById('invTotalValue').innerHTML = '0.00 <small>ETB</small>'; return; }
    const grouped = {};
    filtered.forEach(m => { if(!grouped[m.category]) grouped[m.category] = []; grouped[m.category].push(m); });
    let catHtml = ''; let fullTotal = 0;
    Object.keys(grouped).forEach((cat) => {
        let catRemainingVal = 0;
        grouped[cat].forEach(m => { catRemainingVal += m.quantity * (m.price || 0); });
        fullTotal += catRemainingVal;
        catHtml += `<div class="section-collapsible" style="margin-bottom:15px; box-shadow:none; border:1px solid var(--border);">
            <div class="section-header" onclick="this.classList.toggle('open'); this.nextElementSibling.style.display = this.classList.contains('open') ? 'block' : 'none';" style="padding:12px 16px; background:var(--bg); border-radius:8px 8px 0 0;">
                <div class="sec-left"><span class="sec-arrow">▶</span><span class="sec-icon">📁</span><span class="sec-title">${cat}</span></div>
                <span style="font-size:13px; font-weight:700; color:var(--primary); background:rgba(16, 185, 129, 0.1); padding:4px 8px; border-radius:6px;">Value: ${formatMoney(catRemainingVal)} ETB</span>
            </div>
            <div class="section-body" style="display:none; padding:0; border:none;">
                <table class="data-table" style="border-radius:0 0 8px 8px; border:none;">
                    <thead><tr><th>Item Name</th><th>Branch</th><th>Batch</th><th>Remaining Qty</th><th>Unit Price</th><th>Remaining Value</th></tr></thead>
                    <tbody>${grouped[cat].map(med => `<tr><td><strong>${med.name}</strong></td><td>${med.branch||'Main'}</td><td>${med.batch||'-'}</td><td style="font-weight:bold; color:var(--primary);">${formatNum(med.quantity)}</td><td>${formatMoney(med.price)} ETB</td><td><strong>${formatMoney(med.quantity*(med.price||0))} ETB</strong></td></tr>`).join('')}</tbody>
                </table>
            </div>
        </div>`;
    });
    listEl.innerHTML = catHtml;
    document.getElementById('invTotalValue').innerHTML = formatMoney(fullTotal) + ' <small>ETB</small>';
    const searchExpiry = (document.getElementById('searchExpiry')?.value || '').toLowerCase();
    const alertBranchFilter = document.getElementById('filterBranchAlert').value;
    let expMeds = allMedicines.filter(m => m.expiry && m.expiry !== '-');
    if (alertBranchFilter !== 'all') expMeds = expMeds.filter(m => m.branch === alertBranchFilter);
    if (searchExpiry) expMeds = expMeds.filter(m => (m.name||'').toLowerCase().includes(searchExpiry) || (m.batch||'').toLowerCase().includes(searchExpiry));
    expMeds = expMeds.map(m => { const diff = Math.ceil((new Date(m.expiry) - new Date()) / (1000*60*60*24)); return {...m, diff}; }).filter(m => m.diff <= 30).sort((a,b) => a.diff - b.diff);
    const expEl = document.getElementById('expiryListDisplay');
    if(expMeds.length === 0) { expEl.innerHTML = '<p style="text-align:center; color:var(--text-muted);">No expiring items.</p>'; document.getElementById('expPageInfo').innerText = `Page 1 of 1`; }
    else {
        const totalPagesExp = Math.ceil(expMeds.length / 10);
        if(expPage > totalPagesExp) expPage = totalPagesExp;
        if(expPage < 1) expPage = 1;
        const startExp = (expPage - 1) * 10;
        expEl.innerHTML = expMeds.slice(startExp, startExp + 10).map(m => `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><div><strong>${m.name}</strong><div style="font-size:12px; color:var(--text-muted);">${m.expiry}</div></div><div style="color:${m.diff < 0 ? '#ef4444' : '#f59e0b'}; font-weight:bold;">${m.diff < 0 ? 'Expired' : m.diff + ' days'}</div></div>`).join('');
        document.getElementById('expPageInfo').innerText = `Page ${expPage} of ${totalPagesExp}`;
        document.getElementById('btnPrevExp').disabled = expPage === 1;
        document.getElementById('btnNextExp').disabled = expPage === totalPagesExp;
    }
    let lowMeds = allMedicines.filter(m => m.quantity <= lowStockThreshold);
    if (alertBranchFilter !== 'all') lowMeds = lowMeds.filter(m => m.branch === alertBranchFilter);
    if (searchExpiry) lowMeds = lowMeds.filter(m => (m.name||'').toLowerCase().includes(searchExpiry) || (m.batch||'').toLowerCase().includes(searchExpiry));
    lowMeds = lowMeds.sort((a,b) => a.quantity - b.quantity);
    const lowEl = document.getElementById('lowStockListDisplay');
    if(lowMeds.length === 0) { lowEl.innerHTML = '<p style="text-align:center; color:var(--text-muted);">No low stock items.</p>'; document.getElementById('lowPageInfo').innerText = `Page 1 of 1`; }
    else {
        const totalPagesLow = Math.ceil(lowMeds.length / 10);
        if(lowPage > totalPagesLow) lowPage = totalPagesLow;
        if(lowPage < 1) lowPage = 1;
        const startLow = (lowPage - 1) * 10;
        lowEl.innerHTML = lowMeds.slice(startLow, startLow + 10).map(m => `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><div><strong>${m.name}</strong><div style="font-size:12px; color:var(--text-muted);">${m.category}</div></div><div style="color:#ef4444; font-weight:bold;">${m.quantity} left</div></div>`).join('');
        document.getElementById('lowPageInfo').innerText = `Page ${lowPage} of ${totalPagesLow}`;
        document.getElementById('btnPrevLow').disabled = lowPage === 1;
        document.getElementById('btnNextLow').disabled = lowPage === totalPagesLow;
    }
    populateAdjustMedSelect();
    calculateStockReport();
};

window.changeInvPage = function(dir) { invPage += dir; loadInventory(); };
window.changeExpPage = function(dir) { expPage += dir; loadInventory(); };
window.changeLowPage = function(dir) { lowPage += dir; loadInventory(); };

window.populateAdjustMedSelect = function() {
    const branch = document.getElementById('adjustBranch').value;
    const searchVal = (document.getElementById('adjustSearchInput')?.value || '').toLowerCase();
    const sel = document.getElementById('adjustMedId'); if(!sel) return;
    
    sel.innerHTML = '<option value="">-- Select Item --</option>';
    let filtered = allMedicines;
    
    if (branch !== 'all') filtered = filtered.filter(m => m.branch === branch);
    
    // ✅ በስም ወይም በBatch ማጣራት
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
    const id = document.getElementById('adjustMedId').value; 
    const qtyVal = document.getElementById('adjustQty').value;
    const priceVal = document.getElementById('adjustPrice').value;
    
    if(!id) { alert('Select product'); return; }
    
    let updateData = {};
    if(qtyVal !== '') { 
        const qty = parseInt(qtyVal); 
        if(isNaN(qty) || qty < 0) { alert('Invalid quantity'); return; } 
        updateData.quantity = qty; 
    }
    if(priceVal !== '') { 
        const price = parseFloat(priceVal); 
        if(isNaN(price) || price < 0) { alert('Invalid price'); return; } 
        updateData.price = price; 
    }
    if(Object.keys(updateData).length === 0) { alert('Enter New Qty or New Price'); return; }

    // ✅ 1. ፎርሙን ወዲያውኑ አጽዳ (ተጠቃሚው እንዲቀጥል)
    document.getElementById('adjustQty').value = ''; 
    document.getElementById('adjustPrice').value = ''; 
    document.getElementById('adjustReason').value = ''; 

    try { 
        // ✅ 2. ዋናውን መረጃ አዘምን
        await updateDoc(doc(db, 'medicines', id), updateData); 
        
        // ✅ 3. የግዢ ታሪክን በጀርባ መዝግብ (ሳይጠብቅ)
        if (updateData.quantity !== undefined) {
            const med = allMedicines.find(m => m.id === id);
            addDoc(collection(db, 'purchases'), {
                medicineId: id,
                name: med ? med.name : 'Unknown',
                batch: med ? med.batch : '-',
                supplier: med ? med.supplier : '-',
                qtyAdded: updateData.quantity,
                cost: updateData.price || (med ? med.cost : 0),
                date: new Date().toISOString().split('T')[0],
                timestamp: serverTimestamp(),
                pharmacyId: currentUserPharmacyId
            }).catch(err => console.log("Purchase log error:", err)); 
        }

        // ✅ 4. ምንም ፅሁፍ (alert/toast) አታሳይ - ዝም ብሎ ይቀጥል
        logActivity(`adjusted stock for medicine ID: ${id}`);
        
    } catch(e) { 
        console.error("Adjust error:", e);
    }
};

// ✅ የግዢ ታሪክን ማሳያ ተግባር
window.renderPurchaseHistory = async function() {
    const listEl = document.getElementById('purchaseHistoryList');
    if (!listEl) return;
    
    const searchVal = (document.getElementById('searchPurchaseHist')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('purchaseHistRowsPerPage')?.value) || 10;
    
    listEl.innerHTML = '<p style="text-align:center; padding:20px;">Loading purchases...</p>';
    
    try {
        const q = query(collection(db, 'purchases'), where('pharmacyId', '==', currentUserPharmacyId));
        const snap = await getDocs(q);
        let purchases = [];
        snap.forEach(doc => purchases.push({ id: doc.id, ...doc.data() }));
        
        purchases.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
        
        if (searchVal) {
            purchases = purchases.filter(p => 
                (p.name||'').toLowerCase().includes(searchVal) || 
                (p.batch||'').toLowerCase().includes(searchVal) ||
                (p.supplier||'').toLowerCase().includes(searchVal)
            );
        }
        
        if (purchases.length === 0) {
            listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">No purchase history found.</p>';
            document.getElementById('purchaseHistPageInfo').innerText = `Page 1 of 1`;
            return;
        }
        
        const totalPages = Math.ceil(purchases.length / rowsPerPage);
        if (purchaseHistPage > totalPages) purchaseHistPage = totalPages;
        if (purchaseHistPage < 1) purchaseHistPage = 1;
        
        const start = (purchaseHistPage - 1) * rowsPerPage;
        const paginated = purchases.slice(start, start + rowsPerPage);

        let html = `<div style="overflow-x:auto;"><table class="data-table"><thead><tr>
            <th>Date</th><th>Item Name</th><th>Batch</th><th>Supplier</th><th>Qty Added</th><th>Unit Cost</th>
        </tr></thead><tbody>`;
        
        paginated.forEach(p => {
            html += `<tr>
                <td>${p.date}</td>
                <td><strong>${p.name}</strong></td>
                <td>${p.batch || '-'}</td>
                <td>${p.supplier || '-'}</td>
                <td style="color:var(--primary); font-weight:bold;">+${p.qtyAdded}</td>
                <td>${parseFloat(p.cost).toFixed(2)} ETB</td>
            </tr>`;
        });
        html += `</tbody></table></div>`;
        
        listEl.innerHTML = html;
        
        document.getElementById('purchaseHistPageInfo').innerText = `Page ${purchaseHistPage} of ${totalPages}`;
        document.getElementById('btnPrevPurchaseHist').disabled = purchaseHistPage === 1;
        document.getElementById('btnNextPurchaseHist').disabled = purchaseHistPage === totalPages;
        
    } catch(e) {
        console.error(e);
        listEl.innerHTML = '<p style="color:red; text-align:center;">Error loading purchase history.</p>';
    }
};

window.changePurchaseHistPage = function(dir) { purchaseHistPage += dir; renderPurchaseHistory(); };

window.renderAutoReorder = function() {
    const tbody = document.getElementById('reorderTableBody');
    const supplierFilterEl = document.getElementById('reorderSupplierFilter');
    if (!tbody) return;
    
    if (supplierFilterEl && supplierFilterEl.options.length <= 1) {
        const suppliers = [...new Set(allMedicines.map(m => m.supplier).filter(s => s && s !== '-'))];
        suppliers.forEach(s => {
            supplierFilterEl.innerHTML += `<option value="${s}">🏭 ${s}</option>`;
        });
    }
    
    const selectedSupplier = supplierFilterEl ? supplierFilterEl.value : 'all';
    const rowsPerPage = parseInt(document.getElementById('reorderRowsPerPage')?.value) || 10;
    
    let lowStockItems = allMedicines.filter(m => m.quantity <= lowStockThreshold);
    
    if (selectedSupplier !== 'all') {
        lowStockItems = lowStockItems.filter(m => (m.supplier || '-') === selectedSupplier);
    }
    
    if (lowStockItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--primary); padding:20px;">🎉 በዚህ ሻጭ ስር ማዘዝ የሚያስፈልግ እቃ የለም።</td></tr>';
        const info = document.getElementById('reorderPageInfo'); if (info) info.innerText = `Page 1 of 1`;
        return;
    }
    
    const totalPages = Math.ceil(lowStockItems.length / rowsPerPage);
    if (reorderPage > totalPages) reorderPage = totalPages;
    if (reorderPage < 1) reorderPage = 1;
    
    const start = (reorderPage - 1) * rowsPerPage;
    const paginated = lowStockItems.slice(start, start + rowsPerPage);
    
    let html = '';
    paginated.forEach(m => {
        const suggestedQty = (lowStockThreshold * 2) - m.quantity;
        html += `<tr>
            <td><strong>${m.name}</strong></td>
            <td>${m.batch || '-'}</td>
            <td>🏭 ${m.supplier || 'Unknown'}</td>
            <td style="color:#ef4444; font-weight:bold;">${m.quantity}</td>
            <td><input type="number" value="${suggestedQty > 0 ? suggestedQty : 10}" style="width:80px; padding:4px;" id="reorder_qty_${m.id}"></td>
        </tr>`;
    });
    tbody.innerHTML = html;
    
    const info = document.getElementById('reorderPageInfo'); if (info) info.innerText = `Page ${reorderPage} of ${totalPages}`;
    const prev = document.getElementById('btnPrevReorder'); if (prev) prev.disabled = reorderPage === 1;
    const next = document.getElementById('btnNextReorder'); if (next) next.disabled = reorderPage === totalPages;
};

window.changeReorderPage = function(dir) { reorderPage += dir; renderAutoReorder(); };

window.downloadPurchaseOrderPDF = function() {
    const tbody = document.getElementById('reorderTableBody');
    if (!tbody || tbody.innerHTML.includes('ማዘዝ የሚያስፈልግ እቃ የለም') || tbody.innerHTML.includes('🎉')) {
        alert('⚠️ ማዘዝ የሚያስፈልግ እቃ የለም።');
        return;
    }

    const phName = document.getElementById('hdrPharmacyName').innerText;
    const dateStr = new Date().toLocaleDateString();
    
    let supplierOrders = {};
    const rows = tbody.querySelectorAll('tr');
    
    rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if(cells.length < 5) return;
        
        const name = cells[0].innerText;
        const batch = cells[1].innerText;
        const supplier = cells[2].innerText.replace('🏭 ', '');
        const qtyInput = cells[4].querySelector('input');
        const qty = qtyInput ? qtyInput.value : '10';
        
        if (!supplierOrders[supplier]) supplierOrders[supplier] = [];
        supplierOrders[supplier].push({ name, batch, qty });
    });

    let pdfHtml = `<div style="font-family: Arial, sans-serif; padding: 40px; color: #000; background: #fff; max-width: 800px; margin: 0 auto;">`;
    pdfHtml += `<h2 style="text-align:center; margin-bottom: 5px; color: #10b981;">${phName}</h2>`;
    pdfHtml += `<h3 style="text-align:center; font-size:18px; margin-top:0; border-bottom: 2px solid #10b981; padding-bottom: 10px;">Purchase Order</h3>`;
    pdfHtml += `<p style="text-align:right; font-size:14px;">Date: ${dateStr}</p>`;

    for (const [supplier, items] of Object.entries(supplierOrders)) {
        pdfHtml += `<div style="margin-top: 30px; page-break-inside: avoid;">`;
        pdfHtml += `<h4 style="background: #f3f4f6; padding: 10px; border-radius: 5px; border-left: 4px solid #10b981;">To Supplier: ${supplier}</h4>`;
        pdfHtml += `<table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 10px;">`;
        pdfHtml += `<thead><tr style="background:#f8fafc; border-bottom: 2px solid #cbd5e1;"><th style="padding:10px; text-align:left;">Item Name</th><th style="padding:10px; text-align:left;">Batch</th><th style="padding:10px; text-align:center;">Order Qty</th></tr></thead><tbody>`;
        
        items.forEach(item => {
            pdfHtml += `<tr><td style="border-bottom: 1px solid #e2e8f0; padding:10px;">${item.name}</td><td style="border-bottom: 1px solid #e2e8f0; padding:10px;">${item.batch}</td><td style="border-bottom: 1px solid #e2e8f0; padding:10px; text-align:center; font-weight:bold;">${item.qty}</td></tr>`;
        });
        
        pdfHtml += `</tbody></table>`;
        pdfHtml += `<div style="margin-top: 40px; display: flex; justify-content: space-between; font-size: 13px;"><div>_______________________<br><br>Prepared By</div><div>_______________________<br><br>Received By</div></div>`;
        pdfHtml += `</div>`;
    }
    pdfHtml += `</div>`;

    const printWindow = window.open('', '_blank');
    printWindow.document.write('<html><head><title>Purchase Order</title></head><body>');
    printWindow.document.write(pdfHtml);
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    
    printWindow.onload = function() {
        printWindow.focus();
        printWindow.print();
    };
};

function calculateStockReport() {
    let totalPurchasedQty = 0; let totalPurchasedValue = 0; let totalSold = 0; let totalRemaining = 0;
    allSales.forEach(s => { if (s.medicineId) totalSold += (s.quantity || 0); });
    allMedicines.forEach(m => {
        const soldForThis = allSales.filter(s => s.medicineId === m.id).reduce((sum, s) => sum + (s.quantity || 0), 0);
        const purchasedQty = m.quantity + soldForThis;
        totalPurchasedQty += purchasedQty;
        totalPurchasedValue += purchasedQty * (m.cost || 0);
        totalRemaining += m.quantity;
    });
    if(document.getElementById('totalPurchasedQty')) {
        document.getElementById('totalPurchasedQty').innerText = formatNum(totalPurchasedQty);
        document.getElementById('totalPurchasedValue').innerText = formatMoney(totalPurchasedValue) + ' ETB';
        document.getElementById('totalSoldQty').innerText = formatNum(totalSold);
        document.getElementById('totalRemainingQty').innerText = formatNum(totalRemaining);
    }
}

// ==========================================
// 📊 DASHBOARD & CHARTS
// ==========================================
async function loadDashboard() {
    if (!currentUserPharmacyId) return;
    let selectedMonth = document.getElementById('dashMonthPicker')?.value;
    let branchFilter = document.getElementById('dashBranchFilter')?.value || 'all';
    let monthSales = allSales.filter(s => s.date.startsWith(selectedMonth)); 
    let monthQuick = allQuickSales.filter(q => q.date.startsWith(selectedMonth));
    let monthExp = allExpenses.filter(e => e.date.startsWith(selectedMonth)); 
    let monthFixed = allFixed.filter(f => f.month === selectedMonth);
    if (branchFilter !== 'all') {
        monthSales = monthSales.filter(s => s.branch === branchFilter);
        monthQuick = monthQuick.filter(q => q.branch === branchFilter);
        monthExp = monthExp.filter(e => e.branch === branchFilter);
        monthFixed = monthFixed.filter(f => f.branch === branchFilter);
    }
    let totalRev = 0, totalExp = 0, totalFixed = 0;
    monthSales.forEach(s => { totalRev += s.paidAmount !== undefined ? s.paidAmount : s.total; });
    monthQuick.forEach(q => { totalRev += q.amount; }); 
    monthExp.forEach(e => { totalExp += e.amount; }); 
    monthFixed.forEach(f => { totalFixed += f.amount; });
    const netProfit = totalRev - totalExp - totalFixed;
    document.getElementById('dashGrossIncome').innerText = formatMoney(totalRev) + ' ETB';
    document.getElementById('dashTotalExpense').innerText = formatMoney(totalExp + totalFixed) + ' ETB';
    document.getElementById('dashNetProfit').innerText = formatMoney(netProfit) + ' ETB';
    document.getElementById('dashTotalSalesCount').innerText = formatNum(monthSales.length + monthQuick.length);
    renderCharts(selectedMonth, branchFilter);
    renderTopSellingTables(monthSales, branchFilter);
}

window.renderTopSellingTables = function(monthSales, branchFilter) {
    const sellingTbody = document.getElementById('topSellingTableBody');
    const revenueTbody = document.getElementById('topRevenueTableBody');
    if (!sellingTbody || !revenueTbody) return;

    let medStats = {};
    monthSales.forEach(sale => {
        if (branchFilter !== 'all' && sale.branch !== branchFilter) return;
        const name = sale.medicineName;
        const qty = sale.quantity || 0;
        const rev = sale.paidAmount !== undefined ? sale.paidAmount : sale.total;
        if (!medStats[name]) medStats[name] = { qty: 0, revenue: 0 };
        medStats[name].qty += qty;
        medStats[name].revenue += rev;
    });

    let statsArray = Object.keys(medStats).map(name => ({
        name: name, qty: medStats[name].qty, revenue: medStats[name].revenue
    }));

    let topSelling = [...statsArray].sort((a, b) => b.qty - a.qty).slice(0, 10);
    if (topSelling.length === 0) {
        sellingTbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color:gray;">No data</td></tr>';
    } else {
        sellingTbody.innerHTML = topSelling.map((item, index) => `
            <tr><td><strong>${index + 1}.</strong> ${item.name}</td><td style="color:var(--primary); font-weight:bold;">${formatNum(item.qty)}</td></tr>
        `).join('');
    }

    let topRevenue = [...statsArray].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
    if (topRevenue.length === 0) {
        revenueTbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color:gray;">No data</td></tr>';
    } else {
        revenueTbody.innerHTML = topRevenue.map((item, index) => `
            <tr><td><strong>${index + 1}.</strong> ${item.name}</td><td style="color:#f59e0b; font-weight:bold;">${formatMoney(item.revenue)} ETB</td></tr>
        `).join('');
    }
};

function renderCharts(selectedMonth, branchFilter) {
    const ctx = document.getElementById('dailyChartCanvas');
    if(ctx) {
        let labels = []; let data = [];
        let year = parseInt(selectedMonth.split('-')[0]); let month = parseInt(selectedMonth.split('-')[1]) - 1; let daysInMonth = new Date(year, month + 1, 0).getDate();
        for (let i = 1; i <= daysInMonth; i++) { 
            labels.push(i); 
            let dateStr = selectedMonth + '-' + (i<10?'0'+i:i); 
            let dayS = allSales.filter(s => s.date === dateStr && (branchFilter === 'all' || s.branch === branchFilter)).reduce((sum, s) => sum + (s.paidAmount !== undefined ? s.paidAmount : s.total), 0); 
            let dayQ = allQuickSales.filter(q => q.date === dateStr && (branchFilter === 'all' || q.branch === branchFilter)).reduce((sum, q) => sum + q.amount, 0); 
            data.push(dayS + dayQ); 
        }
        if(dailyChartInstance) dailyChartInstance.destroy();
        dailyChartInstance = new Chart(ctx, { type: 'line', data: { labels: labels, datasets: [{ label: 'Sales', data: data, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.1)', tension: 0.3, fill: true }] }, options: { responsive: true, maintainAspectRatio: false } });
    }
    const pieCtx = document.getElementById('expensePieChartCanvas'); 
    const legendEl = document.getElementById('expenseLegend');
    if(pieCtx) {
        let expenseCats = {};
        allExpenses.filter(e => e.date.startsWith(selectedMonth) && (branchFilter === 'all' || e.branch === branchFilter)).forEach(e => { if(!expenseCats[e.category]) expenseCats[e.category] = 0; expenseCats[e.category] += e.amount; });
        allFixed.filter(f => f.month === selectedMonth).forEach(f => { let catName = 'Fixed: ' + f.category; if(!expenseCats[catName]) expenseCats[catName] = 0; expenseCats[catName] += f.amount; });
        let pieLabels = Object.keys(expenseCats); let pieData = Object.values(expenseCats);
        if(pieLabels.length === 0) { pieLabels = ['No Expenses']; pieData = [1]; }
        if(expensePieChartInstance) expensePieChartInstance.destroy();
        expensePieChartInstance = new Chart(pieCtx, { type: 'doughnut', data: { labels: pieLabels, datasets: [{ data: pieData, backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899'] }] }, options: { responsive: true, maintainAspectRatio: false } });
        let legendHtml = '<table style="width:100%; border-collapse:collapse; font-size:13px;">';
        pieLabels.forEach((label, i) => { legendHtml += `<tr style="border-bottom:1px solid var(--border);"><td style="padding:8px 0;"><span style="display:inline-block;width:12px;height:12px;background:${expensePieChartInstance.data.datasets[0].backgroundColor[i]};margin-right:8px;border-radius:3px;"></span>${label}</td><td style="text-align:right;font-weight:bold;">${pieData[i].toFixed(2)} ETB</td></tr>`; });
        let totalExp = pieData.reduce((a,b)=>a+b,0); legendHtml += `<tr><td style="padding:8px 0;font-weight:bold;">Total</td><td style="text-align:right;font-weight:bold;color:#ef4444;">${totalExp.toFixed(2)} ETB</td></tr></table>`;
        if(legendEl) legendEl.innerHTML = legendHtml;
    }
}

// ==========================================
// 📄 REPORTS
// ==========================================
window.toggleReportDatePickers = function() {
    const type = document.getElementById('reportTypeSelect').value; const dateDiv = document.getElementById('repDateDiv'); const monthDiv = document.getElementById('repMonthDiv');
    if (type === 'daily' || type === 'weekly') { dateDiv.style.display = 'block'; monthDiv.style.display = 'none'; } else { dateDiv.style.display = 'none'; monthDiv.style.display = 'block'; }
    document.getElementById('reportDisplayArea').style.display = 'none';
};

window.generateReport = function() {
    const type = document.getElementById('reportTypeSelect').value; const displayArea = document.getElementById('reportDisplayArea');
    let startDate, endDate, title = '';
    if (type === 'daily') { let d = document.getElementById('repDateInput').value; if(!d) d = new Date().toISOString().split('T')[0]; startDate = new Date(d); endDate = new Date(d); title = `Daily Report (${d})`; } 
    else if (type === 'weekly') { let d = document.getElementById('repDateInput').value; if(!d) d = new Date().toISOString().split('T')[0]; endDate = new Date(d); startDate = new Date(d); startDate.setDate(startDate.getDate() - 7); title = `Weekly Report`; } 
    else { let m = document.getElementById('repMonthInput').value; if(!m) m = new Date().toISOString().slice(0, 7); if (type === 'monthly') { startDate = new Date(m + '-01'); endDate = new Date(new Date(m + '-01').getFullYear(), new Date(m + '-01').getMonth() + 1, 0); title = `Monthly Report (${m})`; } else if (type === 'quarterly') { endDate = new Date(new Date(m + '-01').getFullYear(), new Date(m + '-01').getMonth() + 1, 0); startDate = new Date(new Date(m + '-01').getFullYear(), new Date(m + '-01').getMonth() - 2, 1); title = `Quarterly Report`; } else if (type === 'semiannual') { endDate = new Date(new Date(m + '-01').getFullYear(), new Date(m + '-01').getMonth() + 1, 0); startDate = new Date(new Date(m + '-01').getFullYear(), new Date(m + '-01').getMonth() - 5, 1); title = `Semi-Annual Report`; } else if (type === 'yearly') { endDate = new Date(new Date(m + '-01').getFullYear(), new Date(m + '-01').getMonth() + 1, 0); startDate = new Date(new Date(m + '-01').getFullYear() - 1, new Date(m + '-01').getMonth() + 1, 1); title = `Yearly Report`; } }
    const sDateStr = startDate.toISOString().split('T')[0]; const eDateStr = endDate.toISOString().split('T')[0];
    let filteredSales = allSales.filter(s => s.date >= sDateStr && s.date <= eDateStr); 
    let filteredQuick = allQuickSales.filter(q => q.date >= sDateStr && q.date <= eDateStr);
    let filteredExpenses = allExpenses.filter(e => e.date >= sDateStr && e.date <= eDateStr); 
    let filteredFixed = allFixed.filter(f => f.month >= sDateStr.slice(0,7) && f.month <= eDateStr.slice(0,7));
    let branchFilter = document.getElementById('repBranchFilter')?.value || 'all';
    if (branchFilter !== 'all') {
        filteredSales = filteredSales.filter(s => s.branch === branchFilter);
        filteredQuick = filteredQuick.filter(q => q.branch === branchFilter);
        filteredExpenses = filteredExpenses.filter(e => e.branch === branchFilter);
        filteredFixed = filteredFixed.filter(f => f.branch === branchFilter);
    }
    let totalSales = 0; let totalQuick = 0; let totalExpenses = 0; let totalFixed = 0;
    let cash = 0, transfer = 0, credit = 0;
    filteredSales.forEach(s => {
        let amt = s.paidAmount !== undefined ? s.paidAmount : s.total;
        totalSales += amt; 
        if (s.paymentMethod === 'transfer') transfer += amt;
        else if (s.paymentMethod === 'credit') credit += amt;
        else cash += amt;
    }); 
    filteredQuick.forEach(q => { totalQuick += q.amount; cash += q.amount; }); 
    filteredExpenses.forEach(e => totalExpenses += e.amount); 
    filteredFixed.forEach(f => totalFixed += f.amount);
    let grandTotal = totalSales + totalQuick; 
    let grandExp = totalExpenses + totalFixed;
    let salesTableHtml = `<table class="rep-table"><thead><tr><th>Date</th><th>Item Name</th><th>Batch</th><th>Qty</th><th>Total</th><th>Payment</th></tr></thead><tbody>`;
    filteredSales.forEach(s => { 
        const pmLabel = s.paymentMethod === 'transfer' ? '🏦 Transfer' : (s.paymentMethod === 'credit' ? '📝 Credit' : '💵 Cash');
        const med = allMedicines.find(m => m.id === s.medicineId);
        const batchNo = med ? (med.batch || '-') : '-';
        salesTableHtml += `<tr><td>${s.date}</td><td>${s.medicineName}</td><td>${batchNo}</td><td>${s.quantity}</td><td>${(s.paidAmount !== undefined ? s.paidAmount : s.total).toFixed(2)}</td><td>${pmLabel}</td></tr>`; 
    });
    if(filteredSales.length === 0) salesTableHtml += `<tr><td colspan="6" style="text-align:center; color:#6b7280;">No sales</td></tr>`;
    salesTableHtml += `</tbody></table>`;
    let expTableHtml = `<table class="rep-table"><thead><tr><th>Date</th><th>Category</th><th>Note</th><th>Amount</th></tr></thead><tbody>`;
    filteredExpenses.forEach(e => { expTableHtml += `<tr><td>${e.date}</td><td>${e.category}</td><td>${e.note || '-'}</td><td>${e.amount.toFixed(2)}</td></tr>`; });
    filteredFixed.forEach(f => { expTableHtml += `<tr><td>${f.month}</td><td>${f.category}</td><td>${f.note || '-'}</td><td>${f.amount.toFixed(2)}</td></tr>`; });
    if(filteredExpenses.length === 0 && filteredFixed.length === 0) expTableHtml += `<tr><td colspan="4" style="text-align:center; color:#6b7280;">No expenses</td></tr>`;
    expTableHtml += `</tbody></table>`;
    let html = `
        <div class="modern-report">
            <div class="rep-header"><div><h2>💊 ${document.getElementById('hdrPharmacyName').innerText}</h2><p>${title} | Generated on ${new Date().toLocaleDateString()}</p></div></div>
            <div class="rep-grid">
                <div class="rep-card"><div class="lbl">Total Revenue</div><div class="val">${grandTotal.toFixed(2)} ETB</div></div>
                <div class="rep-card expense"><div class="lbl">Total Expenses</div><div class="val">${grandExp.toFixed(2)} ETB</div></div>
                <div class="rep-card profit"><div class="lbl">Net Profit</div><div class="val">${(grandTotal - grandExp).toFixed(2)} ETB</div></div>
                <div class="rep-card count"><div class="lbl">Transactions</div><div class="val">${filteredSales.length + filteredQuick.length}</div></div>
            </div>
            <div class="rep-section"><h3>Payment Breakdown</h3><div class="rep-payment-grid">
                <div class="rep-payment-box"><div style="font-size:12px; color:#6b7280;">💵 Cash</div><div style="font-size:18px; font-weight:800; color:#1e293b; margin-top:4px;">${cash.toFixed(2)} ETB</div></div>
                <div class="rep-payment-box"><div style="font-size:12px; color:#6b7280;">🏦 Transfer</div><div style="font-size:18px; font-weight:800; color:#1e293b; margin-top:4px;">${transfer.toFixed(2)} ETB</div></div>
                <div class="rep-payment-box"><div style="font-size:12px; color:#6b7280;">📝 Credit</div><div style="font-size:18px; font-weight:800; color:#1e293b; margin-top:4px;">${credit.toFixed(2)} ETB</div></div>
            </div></div>
            <div class="rep-section"><h3>Detailed Sales</h3>${salesTableHtml}</div>
            <div class="rep-section"><h3>Detailed Expenses</h3>${expTableHtml}</div>
        </div>
    `;
    displayArea.innerHTML = html;
    displayArea.style.display = 'block';
};

window.previewAndPrintReport = function() {
    generateReport(); 
    const displayArea = document.getElementById('reportDisplayArea');
    if (displayArea) {
        displayArea.style.display = 'block';
        setTimeout(() => {
            window.print(); 
            setTimeout(() => { displayArea.style.display = 'none'; }, 500);
        }, 150); 
    }
};

window.exportReportToCSV = function() {
    const displayArea = document.getElementById('reportDisplayArea');
    if (!displayArea || displayArea.innerHTML.trim() === '') {
        alert('⚠️ እባክህ መጀመሪያ "Preview Report" ተጫንና ሪፖርቱ እንዲዘጋጅ አድርግ።');
        return;
    }
    const tables = displayArea.querySelectorAll('.rep-table');
    if (tables.length === 0) {
        alert('⚠️ ምንም ዳታ አልተገኘም።');
        return;
    }

    let csvContent = "\uFEFF"; 
    tables.forEach(table => {
        const rows = table.querySelectorAll('tr');
        rows.forEach(row => {
            const cols = row.querySelectorAll('th, td');
            let rowData = [];
            cols.forEach(col => {
                let text = col.innerText.replace(/"/g, '""');
                rowData.push(`"${text}"`);
            });
            csvContent += rowData.join(",") + "\n";
        });
        csvContent += "\n"; 
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Pharmacy_Report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

window.renderSalesHistory = function() {
    const listEl = document.getElementById('salesHistoryList'); if (!listEl) return;
    const rowsPerPage = parseInt(document.getElementById('salesHistRowsPerPage').value) || 10;
    let combined = []; allSales.forEach(s => combined.push({ ...s, _type: 'sale' })); allQuickSales.forEach(q => combined.push({ ...q, _type: 'quick' }));
    const filter = document.getElementById('filterSalesHistory')?.value || 'all'; 
    const branchFilter = document.getElementById('filterBranchSalesHistory')?.value || 'all'; 
    const startDate = document.getElementById('filterStartDate')?.value;
    const endDate = document.getElementById('filterEndDate')?.value;
    if (filter === 'detail') combined = combined.filter(c => c._type === 'sale'); 
    if (filter === 'quick') combined = combined.filter(c => c._type === 'quick');
    if (branchFilter !== 'all') combined = combined.filter(c => c.branch === branchFilter);
    if (startDate) combined = combined.filter(c => c.date >= startDate);
    if (endDate) combined = combined.filter(c => c.date <= endDate);
    if (combined.length === 0) { listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">No sales history.</p>'; document.getElementById('salesHistPageInfo').innerText = `Page 1 of 1`; return; }
    combined.sort((a, b) => { const dateA = a.date || ''; const dateB = b.date || ''; if (dateA !== dateB) return dateB.localeCompare(dateA); return (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0); });
    const totalPages = Math.ceil(combined.length / rowsPerPage);
    if(salesHistPage > totalPages) salesHistPage = totalPages;
    if(salesHistPage < 1) salesHistPage = 1;
    const start = (salesHistPage - 1) * rowsPerPage;
    const paginated = combined.slice(start, start + rowsPerPage);
    let html = '';
    paginated.forEach(item => {
        const dateStr = item.date || 'Unknown';
        if (item._type === 'quick') { 
            html += `<div style="padding:16px; border-bottom:1px solid var(--border); border-left:4px solid #f59e0b;"><div style="display:flex; justify-content:space-between;"><strong style="color:var(--text-main);">⚡ Quick Sale (${item.type})</strong><span style="font-weight:bold; color:var(--primary);">${item.amount.toFixed(2)} ETB</span></div><div style="font-size:12px; color:var(--text-muted); margin-top:4px;">📅 ${dateStr} ${item.branch ? '| 🏢 '+item.branch : ''}</div></div>`; 
        } else {
            const total = item.total || 0; const paid = item.paidAmount !== undefined ? item.paidAmount : total; const pmLabel = item.paymentMethod === 'transfer' ? '🏦' : (item.paymentMethod === 'credit' ? '📝' : '💵');
            html += `<div style="padding:16px; border-bottom:1px solid var(--border);"><div style="display:flex; justify-content:space-between; margin-bottom:8px;"><div><strong style="color:var(--text-main);">${item.medicineName}</strong><div style="font-size:12px; color:var(--text-muted); margin-top:4px;">📅 ${dateStr} | 📦 Qty: ${item.quantity} | 🏷️ ${item.unitPrice} ETB</div></div><div style="text-align:right;"><strong style="color:var(--primary);">${paid.toFixed(2)} ETB</strong><div style="font-size:11px; color:var(--text-muted);">${pmLabel} ${item.paymentMethod || 'cash'} ${item.customer ? '| '+item.customer : ''}</div></div></div><div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; color:var(--text-muted); border-top:1px dashed var(--border); padding-top:8px;"><div>${item.branch ? `🏢 ${item.branch}` : ''} ${item.receipt ? `| 🧾 ${item.receipt}` : ''}</div><div style="display:flex; gap:5px;"><button onclick="printReceipt('${item.id}')" style="background: rgba(59, 130, 246, 0.1); color: #3b82f6; border: none; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer;">🖨️ Print</button><button onclick="deleteSale('${item.id}', '${item.medicineId}', ${item.quantity})" style="background: rgba(239, 68, 68, 0.1); color: #ef4444; border: none; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer;">🗑️ Delete</button></div></div></div>`;
        }
    });
    listEl.innerHTML = html;
    document.getElementById('salesHistPageInfo').innerText = `Page ${salesHistPage} of ${totalPages}`;
    document.getElementById('btnPrevSalesHist').disabled = salesHistPage === 1;
    document.getElementById('btnNextSalesHist').disabled = salesHistPage === totalPages;
};

window.changeSalesHistPage = function(dir) { salesHistPage += dir; renderSalesHistory(); };

window.deleteSale = async function(saleId, medicineId, quantity) {
    if (!confirm('Delete this sale? (Stock will be restored)')) return;
    try { if (medicineId && medicineId !== 'undefined') { await updateDoc(doc(db, 'medicines', medicineId), { quantity: increment(quantity) }); } await deleteDoc(doc(db, 'sales', saleId)); alert('✅ Deleted!'); } catch(e) { alert('Error: ' + e.message); }
};

async function loadDailyReport() {
    const dateInput = document.getElementById('dailyReportDate'); if(dateInput && !dateInput.value) dateInput.value = new Date().toISOString().split('T')[0];
    const selDate = dateInput ? dateInput.value : new Date().toISOString().split('T')[0]; 
    const branch = document.getElementById('dailyReportBranch')?.value || 'all'; 
    const searchDaily = (document.getElementById('searchDailySales')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('dailyRowsPerPage')?.value) || 10;
    let daySales = allSales.filter(s => s.date === selDate); let dayQuick = allQuickSales.filter(q => q.date === selDate); let dayExp = allExpenses.filter(e => e.date === selDate);
    if (branch !== 'all') { daySales = daySales.filter(s => s.branch === branch); dayQuick = dayQuick.filter(q => q.branch === branch); dayExp = dayExp.filter(e => e.branch === branch); } 
    let totalRev = 0, totalExp = 0; let cash = 0, transfer = 0, credit = 0; let salesHtml = '';
    let combinedSales = [];
    daySales.forEach(s => {
        let amt = s.paidAmount !== undefined ? s.paidAmount : s.total;
        totalRev += amt;
        if (s.paymentMethod === 'transfer') transfer += amt;
        else if (s.paymentMethod === 'credit') credit += amt;
        else cash += amt;
        combinedSales.push({ type: 'sale', ...s, amt });
    }); 
    dayQuick.forEach(q => { totalRev += q.amount; cash += q.amount; combinedSales.push({ type: 'quick', ...q, amt: q.amount }); });
    dayExp.forEach(e => { totalExp += e.amount; }); 
    if(document.getElementById('dailyTotalRevenue')) document.getElementById('dailyTotalRevenue').innerHTML = formatMoney(totalRev);
    if(document.getElementById('dailyTotalExpense')) document.getElementById('dailyTotalExpense').innerHTML = formatMoney(totalExp);
    if(document.getElementById('dailyNetProfit')) document.getElementById('dailyNetProfit').innerHTML = formatMoney(totalRev - totalExp);
    if(document.getElementById('dailyCash')) document.getElementById('dailyCash').innerHTML = formatMoney(cash);
    if(document.getElementById('dailyTransfer')) document.getElementById('dailyTransfer').innerHTML = formatMoney(transfer);
    if(document.getElementById('dailyCredit')) document.getElementById('dailyCredit').innerHTML = formatMoney(credit);
    let filteredCombined = combinedSales.filter(c => !searchDaily || (c.medicineName && c.medicineName.toLowerCase().includes(searchDaily)) || (c.type === 'quick' && 'quick'.includes(searchDaily)));
    filteredCombined.sort((a,b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
    if (filteredCombined.length === 0) { if(document.getElementById('dailySalesList')) document.getElementById('dailySalesList').innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">No sales</p>'; if(document.getElementById('dailyPageInfo')) document.getElementById('dailyPageInfo').innerText = `Page 1 of 1`; return; }
    const totalPages = Math.ceil(filteredCombined.length / rowsPerPage);
    if(dailyPage > totalPages) dailyPage = totalPages;
    if(dailyPage < 1) dailyPage = 1;
    const start = (dailyPage - 1) * rowsPerPage;
    filteredCombined.slice(start, start + rowsPerPage).forEach(c => {
        if (c.type === 'quick') { salesHtml += `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><span>⚡ Quick (${c.type}) 💵</span> <strong>${c.amt.toFixed(2)} ETB</strong></div>`; } 
        else { const pmLabel = c.paymentMethod === 'transfer' ? '🏦' : (c.paymentMethod === 'credit' ? '📝' : '💵'); salesHtml += `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><span>${c.medicineName} (x${c.quantity}) ${pmLabel}</span> <strong>${c.amt.toFixed(2)} ETB</strong></div>`; }
    });
    if(document.getElementById('dailySalesList')) document.getElementById('dailySalesList').innerHTML = salesHtml;
    if(document.getElementById('dailyPageInfo')) document.getElementById('dailyPageInfo').innerText = `Page ${dailyPage} of ${totalPages}`;
    if(document.getElementById('btnPrevDaily')) document.getElementById('btnPrevDaily').disabled = dailyPage === 1;
    if(document.getElementById('btnNextDaily')) document.getElementById('btnNextDaily').disabled = dailyPage === totalPages;
}

window.changeDailyPage = function(dir) { dailyPage += dir; loadDailyReport(); };

async function loadMonthlyReport() {
    const monthInput = document.getElementById('monthlyReportMonth'); if(monthInput && !monthInput.value) monthInput.value = new Date().toISOString().slice(0, 7);
    const selMonth = monthInput ? monthInput.value : new Date().toISOString().slice(0, 7); 
    const branch = document.getElementById('monthlyReportBranch')?.value || 'all'; 
    const searchMonthly = (document.getElementById('searchMonthlySales')?.value || '').toLowerCase();
    const rowsPerPage = parseInt(document.getElementById('monthlyRowsPerPage')?.value) || 10;
    let monthSales = allSales.filter(s => s.date.startsWith(selMonth)); let monthQuick = allQuickSales.filter(q => q.date.startsWith(selMonth)); let monthExp = allExpenses.filter(e => e.date.startsWith(selMonth)); let monthFixed = allFixed.filter(f => f.month === selMonth);
    if (branch !== 'all') { monthSales = monthSales.filter(s => s.branch === branch); monthQuick = monthQuick.filter(q => q.branch === branch); monthExp = monthExp.filter(e => e.branch === branch); }
    let totalRev = 0, totalExp = 0, totalFixed = 0; let cash = 0, transfer = 0, credit = 0; let salesHtml = '';
    let combinedSales = [];
    monthSales.forEach(s => { 
        let amt = s.paidAmount !== undefined ? s.paidAmount : s.total;
        totalRev += amt; 
        if (s.paymentMethod === 'transfer') transfer += amt;
        else if (s.paymentMethod === 'credit') credit += amt;
        else cash += amt;
        combinedSales.push({ type: 'sale', ...s, amt });
    });
    monthQuick.forEach(q => { totalRev += q.amount; cash += q.amount; combinedSales.push({ type: 'quick', ...q, amt: q.amount }); });
    monthExp.forEach(e => { totalExp += e.amount; }); monthFixed.forEach(f => { totalFixed += f.amount; });
    if(document.getElementById('monthlyTotalRevenue')) document.getElementById('monthlyTotalRevenue').innerHTML = formatMoney(totalRev);
    if(document.getElementById('monthlyTotalExpense')) document.getElementById('monthlyTotalExpense').innerHTML = formatMoney(totalExp + totalFixed);
    if(document.getElementById('monthlyNetProfit')) document.getElementById('monthlyNetProfit').innerHTML = formatMoney(totalRev - totalExp - totalFixed);
    if(document.getElementById('monthlyCash')) document.getElementById('monthlyCash').innerHTML = formatMoney(cash);
    if(document.getElementById('monthlyTransfer')) document.getElementById('monthlyTransfer').innerHTML = formatMoney(transfer);
    if(document.getElementById('monthlyCredit')) document.getElementById('monthlyCredit').innerHTML = formatMoney(credit);
    let filteredCombined = combinedSales.filter(c => !searchMonthly || (c.medicineName && c.medicineName.toLowerCase().includes(searchMonthly)) || (c.customer && c.customer.toLowerCase().includes(searchMonthly)) || (c.type === 'quick' && 'quick'.includes(searchMonthly)));
    filteredCombined.sort((a,b) => { const dateA = a.date || ''; const dateB = b.date || ''; if (dateA !== dateB) return dateB.localeCompare(dateA); return (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0); });
    if (filteredCombined.length === 0) { if(document.getElementById('monthlySalesList')) document.getElementById('monthlySalesList').innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:20px;">No sales</p>'; if(document.getElementById('monthlyPageInfo')) document.getElementById('monthlyPageInfo').innerText = `Page 1 of 1`; return; }
    const totalPages = Math.ceil(filteredCombined.length / rowsPerPage);
    if(monthlyPage > totalPages) monthlyPage = totalPages;
    if(monthlyPage < 1) monthlyPage = 1;
    const start = (monthlyPage - 1) * rowsPerPage;
    filteredCombined.slice(start, start + rowsPerPage).forEach(c => {
        if (c.type === 'quick') { salesHtml += `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><span>⚡ Quick (${c.type}) 💵</span> <strong>${c.amt.toFixed(2)} ETB</strong></div>`; } 
        else { const pmLabel = c.paymentMethod === 'transfer' ? '🏦' : (c.paymentMethod === 'credit' ? '📝' : '💵'); salesHtml += `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><span>${c.medicineName} (x${c.quantity}) ${pmLabel}</span> <strong>${c.amt.toFixed(2)} ETB</strong></div>`; }
    });
    if(document.getElementById('monthlySalesList')) document.getElementById('monthlySalesList').innerHTML = salesHtml;
    if(document.getElementById('monthlyPageInfo')) document.getElementById('monthlyPageInfo').innerText = `Page ${monthlyPage} of ${totalPages}`;
    if(document.getElementById('btnPrevMonthly')) document.getElementById('btnPrevMonthly').disabled = monthlyPage === 1;
    if(document.getElementById('btnNextMonthly')) document.getElementById('btnNextMonthly').disabled = monthlyPage === totalPages;
}

window.changeMonthlyPage = function(dir) { monthlyPage += dir; loadMonthlyReport(); };

// ==========================================
// 💳 CREDIT
// ==========================================
function populateCreditCustomerSelect() {
    const sel = document.getElementById('creditCustomerSelect'); if(!sel) return;
    sel.innerHTML = '<option value="">-- Select Customer --</option>'; allCustomers.forEach(c => { sel.innerHTML += `<option value="${c}">${c}</option>`; });
}

window.addCreditPayment = async function() {
    const customer = document.getElementById('creditCustomerSelect').value; 
    const branch = document.getElementById('creditBranchSelect').value;
    const amount = parseFloat(document.getElementById('creditAmount').value); 
    const date = document.getElementById('creditDate').value;
    if (!customer || isNaN(amount) || amount <= 0 || !date) { alert('Fill all fields correctly!'); return; }
    try { 
        await addDoc(collection(db, 'creditPayments'), { customer, branch, amount, date, timestamp: serverTimestamp(), pharmacyId: currentUserPharmacyId }); 
        alert('✅ Payment recorded!'); 
        document.getElementById('creditAmount').value = ''; 
        renderUnpaidCredits();
    } catch(e) { alert(e.message); }
};

function loadCreditPaymentHistory() {
    const listEl = document.getElementById('creditPaymentList'); if(!listEl) return;
    if(allCreditPayments.length === 0) { listEl.innerHTML = '<p style="text-align:center; color:#a0aec0; font-size:13px;">No payments yet.</p>'; return; }
    let html = ''; allCreditPayments.forEach(p => { html += `<div style="padding:12px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between;"><span>🏪 ${p.customer} ${p.branch ? '| 🏢 '+p.branch : ''}</span><span style="color:var(--primary); font-weight:bold;">+ ${p.amount.toFixed(2)} ETB</span></div>`; }); listEl.innerHTML = html;
}

window.renderUnpaidCredits = function() {
    const listEl = document.getElementById('unpaidCreditList'); if(!listEl) return;
    const searchVal = (document.getElementById('searchUnpaidCredit')?.value || '').toLowerCase();
    const branchFilter = document.getElementById('filterBranchCredit').value;
    const creditSales = allSales.filter(s => s.paymentMethod === 'credit');
    const customerDebts = {};
    creditSales.forEach(sale => { 
        if(branchFilter !== 'all' && sale.branch !== branchFilter) return;
        const customer = sale.customer || 'Unknown'; 
        const paidAmt = parseFloat(sale.paidAmount) || 0;
        const totalAmt = parseFloat(sale.total) || 0;
        const unpaid = totalAmt - paidAmt; 
        if(unpaid > 0.01) { if(!customerDebts[customer]) customerDebts[customer] = 0; customerDebts[customer] += unpaid; } 
    });
    allCreditPayments.forEach(payment => { 
        const customer = payment.customer; 
        if(customerDebts[customer] !== undefined) { 
            customerDebts[customer] -= parseFloat(payment.amount) || 0; 
            if(customerDebts[customer] <= 0.01) delete customerDebts[customer]; 
        } 
    });
    let customersWithDebt = Object.keys(customerDebts); 
    if (searchVal) customersWithDebt = customersWithDebt.filter(c => c.toLowerCase().includes(searchVal));
    let totalDebt = 0; let html = '';
    if(customersWithDebt.length === 0) { 
        listEl.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:13px;">No unpaid debts found.</p>'; 
        document.getElementById('totalUnpaidDebt').innerText = '0.00'; 
        return; 
    }
    customersWithDebt.forEach(customer => { 
        const debt = customerDebts[customer]; 
        if(debt > 0.01) { 
            totalDebt += debt; 
            html += `<div style="padding:12px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; background:rgba(239, 68, 68, 0.05); cursor:pointer;" onclick="showCustomerProfile('${customer}')">
                <span style="color:#ef4444; font-weight:bold;">${customer} <span style="font-size:10px; font-weight:normal; color:var(--text-muted);">(Click for profile)</span></span>
                <span style="color:#ef4444; font-weight:bold;">${debt.toFixed(2)} ETB</span>
            </div>`; 
        } 
    });
    listEl.innerHTML = html; 
    document.getElementById('totalUnpaidDebt').innerText = totalDebt.toFixed(2);
    renderCreditHistory();
};

window.renderCreditHistory = function() {
    const listEl = document.getElementById('creditHistoryListDisplay'); 
    if(!listEl) return;
    if(allCreditPayments.length === 0) { 
        listEl.innerHTML = '<p style="text-align:center; color:#a0aec0; font-size:13px;">No payments yet.</p>'; 
        return; 
    }
    let sorted = [...allCreditPayments].sort((a,b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
    let html = '<table class="data-table"><thead><tr><th>Date</th><th>Customer</th><th>Branch</th><th>Amount Paid</th></tr></thead><tbody>';
    sorted.forEach(p => { 
        html += `<tr>
            <td>${p.date}</td>
            <td>🏪 ${p.customer}</td>
            <td>${p.branch || '-'}</td>
            <td style="color:var(--primary); font-weight:bold;">+ ${parseFloat(p.amount).toFixed(2)} ETB</td>
        </tr>`; 
    }); 
    html += '</tbody></table>';
    listEl.innerHTML = html;
};

// ==========================================
// 📱 UNIVERSAL MOBILE COLLAPSE LOGIC
// ==========================================
let collapseTimeout = null;

window.applyUniversalMobileCollapse = function() {
    if (window.innerWidth > 768) return;
    if (!document.getElementById('mainApp').classList.contains('show')) return; 

    const listIds = ['medTableBody','salesHistoryList','allExpensesListDisplay','inventoryList',
        'expiryListDisplay','lowStockListDisplay','unpaidCreditList','dailySalesList',
        'monthlySalesList','auditTrailList','expCatListDisplay','branchListDisplay',
        'customerListDisplay','catTableBody','purchaseHistoryList',
        'topSellingWrapper', 'topRevenueWrapper', 'reorderTableWrapper', 'employeeListDisplay', 'creditHistoryListDisplay'];
    
    listIds.forEach(id => {
        const el = document.getElementById(id); 
        if (!el) return;
        const parent = el.parentElement; 
        
        if (parent.closest('.mobile-collapse-wrapper')) return;
        if (el.previousElementSibling && el.previousElementSibling.classList.contains('mobile-expand-btn')) return;

        const wrapper = document.createElement('div'); 
        wrapper.className = 'mobile-collapse-wrapper';
        const btn = document.createElement('div'); 
        btn.className = 'mobile-expand-btn';

        let btnText = '👁️ ዝርዝሩን አሳይ';
        if (id === 'medTableBody') btnText = '💊 የመድኃኒት ዝርዝር';
        if (id === 'salesHistoryList') btnText = '📜 የሽያጭ ታሪክ';
        if (id === 'allExpensesListDisplay') btnText = '💸 የወጪ ዝርዝር';
        if (id === 'inventoryList') btnText = '📦 የክምችት ዝርዝር';
        if (id === 'unpaidCreditList') btnText = '💳 ያልተከፈሉ ዕዳዎች';
        if (id === 'catTableBody') btnText = '🗂️ የምድብ ዝርዝር';
        if (id === 'auditTrailList') btnText = '📝 የእንቅስቃሴ መዝገብ';
        if (id === 'purchaseHistoryList') btnText = '📥 የግዢ ታሪክ (Purchase History)';
        if (id === 'topSellingWrapper') btnText = '🔥 በብዛት የተሸጡ 10';
        if (id === 'topRevenueWrapper') btnText = '💰 ከፍተኛ ገቢ ያስገኙ 10';
        if (id === 'reorderTableWrapper') btnText = '🛒 ማዘዝ የሚያስፈልጉ እቃዎች';
        if (id === 'employeeListDisplay') btnText = '👥 የሰራተኞች ዝርዝር';
        if (id === 'creditHistoryListDisplay') btnText = '📜 የክፍያ ታሪክ';

        btn.innerHTML = `${btnText} <span>▼</span>`; 
        const contentBox = document.createElement('div'); 
        contentBox.className = 'mobile-collapse-content';

        parent.insertBefore(wrapper, el); 
        contentBox.appendChild(el); 
        wrapper.appendChild(btn); 
        wrapper.appendChild(contentBox);

        btn.onclick = function(e) { 
            e.stopPropagation(); 
            btn.classList.toggle('open'); 
            contentBox.classList.toggle('open'); 
        };
    });
};

const observer = new MutationObserver(() => {
    if (window.innerWidth > 768) return;
    clearTimeout(collapseTimeout);
    collapseTimeout = setTimeout(() => {
        applyUniversalMobileCollapse();
    }, 300); 
});

observer.observe(document.body, { childList: true, subtree: true });

window.addEventListener('resize', () => {
    clearTimeout(collapseTimeout);
    collapseTimeout = setTimeout(() => {
        if (window.innerWidth > 768) {
            document.querySelectorAll('.mobile-collapse-wrapper').forEach(wrapper => {
                const content = wrapper.querySelector('.mobile-collapse-content');
                if (content && content.firstElementChild) {
                    wrapper.parentElement.insertBefore(content.firstElementChild, wrapper);
                }
                wrapper.remove();
            });
        } else {
            applyUniversalMobileCollapse();
        }
    }, 300);
});

// ==========================================
// 📌 INIT & EVENT LISTENERS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const dailyDate = document.getElementById('dailyReportDate'); const dailyBranch = document.getElementById('dailyReportBranch');
    if(dailyDate) dailyDate.addEventListener('change', () => { dailyPage = 1; loadDailyReport(); }); if(dailyBranch) dailyBranch.addEventListener('change', () => { dailyPage = 1; loadDailyReport(); });
    const monthlyMonth = document.getElementById('monthlyReportMonth'); const monthlyBranch = document.getElementById('monthlyReportBranch');
    if(monthlyMonth) monthlyMonth.addEventListener('change', () => { monthlyPage = 1; loadMonthlyReport(); }); if(monthlyBranch) monthlyBranch.addEventListener('change', () => { monthlyPage = 1; loadMonthlyReport(); });
    const repType = document.getElementById('reportTypeSelect'); if(repType) repType.addEventListener('change', () => { toggleReportDatePickers(); generateReport(); });
    const dashMonth = document.getElementById('dashMonthPicker'); const dashBranch = document.getElementById('dashBranchFilter');
    if(dashMonth) dashMonth.addEventListener('change', () => { loadDashboard(); }); if(dashBranch) dashBranch.addEventListener('change', () => { loadDashboard(); });
});

window.importCSV = async function() {
    const fileInput = document.getElementById('csvFileInput');
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        alert('⚠️ እባክህ CSV ፋይል ምረጥ።');
        return;
    }
    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const text = e.target.result;
            const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
            if (lines.length < 2) { alert('⚠️ CSV ፋይሉ ባዶ ነው።'); return; }
            function parseCSVLine(line) {
                const result = []; let cur = ''; let inQuotes = false;
                for (let i = 0; i < line.length; i++) {
                    const ch = line[i];
                    if (ch === '"') {
                        if (inQuotes && line[i+1] === '"') { cur += '"'; i++; }
                        else inQuotes = !inQuotes;
                    } else if (ch === ',' && !inQuotes) { result.push(cur); cur = ''; }
                    else { cur += ch; }
                }
                result.push(cur);
                return result;
            }
            const header = parseCSVLine(lines[0]).map(h => h.trim().toLowerCase());
            let colMap = {};
            header.forEach((h, i) => { colMap[h.replace(/[^a-z ]/g, '').trim()] = i; });
            function getVal(row, ...names) {
                for (const n of names) {
                    if (colMap[n] !== undefined && row[colMap[n]] !== undefined) return row[colMap[n]].trim();
                }
                return '';
            }
            const batchEntries = [];
            let errorCount = 0;
            for (let i = 1; i < lines.length; i++) {
                const row = parseCSVLine(lines[i]);
                if (row.length < 5) continue;
                const branch = getVal(row, 'branch') || 'Main';
                const category = getVal(row, 'category');
                const subcategory = getVal(row, 'subcategory', 'sub category') || '-';
                const name = getVal(row, 'item name', 'name');
                let type = getVal(row, 'type').toLowerCase() || 'medicine';
                const typeMap = {
                    'medicine': 'medicine', 'cosmetic': 'cosmetic', 'cosmetics': 'cosmetic',
                    'medical equipment': 'medical_equipment', 'medical_equipment': 'medical_equipment',
                    'supplements': 'supplements', 'supplement': 'supplements',
                    'baby care': 'baby_care', 'baby_care': 'baby_care',
                    'home personal care': 'home_personal_care', 'home_personal_care': 'home_personal_care',
                    'home & personal care': 'home_personal_care'
                };
                type = typeMap[type] || 'medicine';
                const batch = getVal(row, 'batch', 'batch no') || '-';
                const expiry = getVal(row, 'expiry', 'exp date', 'expiry date') || '-';
                const supplier = getVal(row, 'supplier') || '-';
                const costNum = parseFloat(getVal(row, 'cost', 'purchase price')) || 0;
                const priceNum = parseFloat(getVal(row, 'price', 'sell price')) || 0;
                const qtyNum = parseInt(getVal(row, 'qty', 'quantity')) || 0;
                if (!name || !category || qtyNum <= 0) { errorCount++; continue; }
                if (type === 'medicine' && (batch === '-' || expiry === '-')) { errorCount++; continue; }
                batchEntries.push({ type, category, subcategory, name, batch, expiry, supplier, cost: costNum, price: priceNum, quantity: qtyNum, branch });
            }
            if (batchEntries.length === 0) { alert('⚠️ ምንም ትክክለኛ መረጃ አልተገኘም።'); return; }
            const CHUNK = 400; let successCount = 0;
            for (let start = 0; start < batchEntries.length; start += CHUNK) {
                const chunk = batchEntries.slice(start, start + CHUNK);
                const wb = writeBatch(db);
                for (const item of chunk) {
                    const newRef = doc(collection(db, 'medicines'));
                    wb.set(newRef, { ...item, createdAt: serverTimestamp(), pharmacyId: currentUserPharmacyId });
                    successCount++;
                }
                await wb.commit();
            }
            const uniqueCats = [...new Set(batchEntries.map(b => b.category))];
            for (const cat of uniqueCats) {
                try { await setDoc(doc(db, 'categories', currentUserPharmacyId + '_' + cat), { name: cat, pharmacyId: currentUserPharmacyId }, { merge: true }); } catch(e) {}
            }
            const uniqueSubCats = [...new Set(batchEntries.map(b => b.category + '|' + b.subcategory))];
            for (const combo of uniqueSubCats) {
                const [cat, sub] = combo.split('|');
                if (sub && sub !== '-') {
                    try {
                        const existsQuery = query(collection(db, 'subcategories'), where('pharmacyId', '==', currentUserPharmacyId), where('categoryName', '==', cat), where('name', '==', sub));
                        const existsSnap = await getDocs(existsQuery);
                        if (existsSnap.empty) {
                            await addDoc(collection(db, 'subcategories'), { name: sub, categoryName: cat, pharmacyId: currentUserPharmacyId });
                        }
                    } catch(e) { console.log("Subcategory save error:", e); }
                }
            }
            logActivity(`imported ${successCount} items from CSV`);
            alert(`✅ Import ተጠናቅቋል!\n\n✔️ የተጨመሩ: ${successCount}\n❌ ያልተሳኩ: ${errorCount}`);
            fileInput.value = '';
            loadCategories();
        } catch (err) { console.error(err); alert('❌ Import ስህተት: ' + err.message); }
    };
    reader.readAsText(file);
};
window.clearAllSales = async function() { 
    if(!confirm('Delete ALL sales? This cannot be undone!')) return;
    try { const snap = await getDocs(query(collection(db, 'sales'), where('pharmacyId', '==', currentUserPharmacyId))); let batch = writeBatch(db); let count = 0; snap.forEach(d => { batch.delete(d.ref); count++; }); if(count > 0) await batch.commit(); alert(`✅ Deleted ${count} sales.`); } catch(e) { alert('Error: ' + e.message); }
};

// ==========================================
// 🚀 PWA SERVICE WORKER REGISTRATION & SHORTCUTS
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
        try {
            const reg = await navigator.serviceWorker.register('service-worker.js', { scope: './' });
            console.log('✅ SW registered:', reg.scope);
            reg.addEventListener('updatefound', () => {
                const newWorker = reg.installing;
                newWorker.addEventListener('statechange', () => {
                    if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        if (confirm('🔄 አዲስ ስሪት ዝግጁ ነው! አሁን ማዘመን ትፈልጋለህ?')) {
                            newWorker.postMessage({ type: 'SKIP_WAITING' });
                            window.location.reload();
                        }
                    }
                });
            });
            let refreshing = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (!refreshing) { refreshing = true; window.location.reload(); }
            });
        } catch (err) { console.error('❌ SW registration failed:', err); }
    });
}

window.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (!action) return;
    setTimeout(() => {
        if (!document.getElementById('mainApp').classList.contains('show')) return;
        switch (action) {
            case 'newsale':
                switchPage('panel2', 'sub2_1', null);
                document.getElementById('currentMobileTabTitle').innerText = 'New Sale';
                break;
            case 'dashboard':
                switchPage('panel7', null, null);
                document.getElementById('currentMobileTabTitle').innerText = 'Dashboard';
                break;
            case 'addmedicine':
                switchPage('panel1', 'sub1_2', null);
                document.getElementById('currentMobileTabTitle').innerText = 'Add Medicine';
                break;
        }
        window.history.replaceState({}, '', window.location.pathname);
    }, 3000);
});

console.log('✅ HaniTech Tracker loaded successfully!');
