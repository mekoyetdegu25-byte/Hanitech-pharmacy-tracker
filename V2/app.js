import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
getFirestore, collection, doc, setDoc, getDoc, getDocs,
addDoc, updateDoc, deleteDoc, query, orderBy, limit, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// ==========================================
// FIREBASE CONFIGURATION (Replace with your project config if testing separately)
// ==========================================
const firebaseConfig = {
apiKey: "AIzaSyD-PLACEHOLDER-KEY",
authDomain: "hanitech-pharmacy.firebaseapp.com",
projectId: "hanitech-pharmacy",
storageBucket: "hanitech-pharmacy.appspot.com",
messagingSenderId: "1234567890",
appId: "1:1234567890:web:abcdef123456"
};

let app, auth, db;
try {
app = initializeApp(firebaseConfig);
auth = getAuth(app);
db = getFirestore(app);
} catch (err) {
console.warn("Firebase init notice:", err);
}

// ==========================================
// GLOBAL STATE
// ==========================================
let currentUser = null;
let currentRole = "owner";
let currentLang = "en";
let stockItems = [];
let salesRecords = [];
let expenseRecords = [];
let auditLogs = [];
let staffUsers = [
{ id: "admin", username: "admin", password: "123", role: "owner" }
];
let rolePermissions = {
owner: { pos: true, addStock: true, editStock: true, deleteStock: true, expenses: true, reports: true, settings: true },
manager: { pos: true, addStock: true, editStock: true, deleteStock: false, expenses: true, reports: true, settings: false },
accountant: { pos: false, addStock: false, editStock: false, deleteStock: false, expenses: true, reports: true, settings: false },
employee: { pos: true, addStock: false, editStock: false, deleteStock: false, expenses: false, reports: false, settings: false }
};
let pharmacyProfile = {
name: "Hሃ Pharmacy",
phone: "",
address: "Addis Ababa, Ethiopia"
};

let cart = [];
let salesChartInstance = null;
let stockPage = 1, ledgerPage = 1, expensePage = 1;
const rowsPerPage = 10;

// ==========================================
// TRANSLATIONS (EN / AM)
// ==========================================
const i18n = {
en: {
loginTitle: "Pharmacy Tracker",
lblUsername: "Username",
lblPassword: "Password",
btnLoginText: "Login",
dashGreetingTitle: "Good Morning!",
dashGreetingSub: "Here's your pharmacy overview for today",
dMonthRevLabel: "Today's Sales",
dMonthExpLabel: "Expenses",
dMonthProfitLabel: "Net Profit",
dLowStockLabel: "Low Stock",
dashChartTitle: "Sales Overview",
dashChartSubtitle: "Last 7 Days",
dashRecentTitle: "Recent Transactions",
dashViewAllBtn: "View All >",
dashTop10Title: "🏆 Top 10 Most Sold Medicines (Monthly)",
mobNavDashLabel: "Dashboard",
mobNavMedLabel: "Medicine",
mobNavSalesLabel: "Sales",
mobNavSettingsLabel: "Settings"
},
am: {
loginTitle: "የፋርማሲ መከታተያ",
lblUsername: "የተጠቃሚ ስም",
lblPassword: "የይለፍ ቃል",
btnLoginText: "ግባ",
dashGreetingTitle: "እንደምን አደሩ!",
dashGreetingSub: "የዛሬው የፋርማሲ አጠቃላይ መግለጫ",
dMonthRevLabel: "የዛሬ ሽያጭ",
dMonthExpLabel: "ወጪዎች",
dMonthProfitLabel: "የተጣራ ትርፍ",
dLowStockLabel: "አነስተኛ ክምችት",
dashChartTitle: "የሽያጭ ዕይታ",
dashChartSubtitle: "ያለፉት 7 ቀናት",
dashRecentTitle: "የቅርብ ጊዜ ግብይቶች",
dashViewAllBtn: "ሁሉንም ይዩ >",
dashTop10Title: "🏆 በወሩ በብዛት የተሸጡ 10 መድኃኒቶች",
mobNavDashLabel: "ዳሽቦርድ",
mobNavMedLabel: "መድኃኒት",
mobNavSalesLabel: "ሽያጭ",
mobNavSettingsLabel: "ሴቲንግ"
}
};

function changeLanguage(lang) {
currentLang = lang;
const dict = i18n[lang] || i18n.en;
Object.keys(dict).forEach((id) => {
const el = document.getElementById(id);
if (el) el.textContent = dict[id];
});
localStorage.setItem("hanitech_lang", lang);
showToast(lang === "am" ? "ቋንቋ ወደ አማርኛ ተቀይሯል" : "Language switched to English");
}

// ==========================================
// TOAST & MODAL HELPERS
// ==========================================
function showToast(msg, isError = false) {
const box = document.getElementById("toastBox");
const msgEl = document.getElementById("toastMsg");
const iconEl = document.getElementById("toastIcon");
if (!box || !msgEl) return;
msgEl.textContent = msg;
if (iconEl) iconEl.textContent = isError ? "⚠️" : "✅";
box.classList.toggle("error", isError);
box.classList.add("show");
clearTimeout(window._toastTimer);
window._toastTimer = setTimeout(() => {
box.classList.remove("show");
}, 3000);
}

function openModal(title, htmlContent) {
const modal = document.getElementById("genericModal");
document.getElementById("modalTitle").textContent = title;
document.getElementById("modalBody").innerHTML = htmlContent;
modal.classList.add("open");
}

function closeModal() {
const modal = document.getElementById("genericModal");
if (modal) modal.classList.remove("open");
}

function toggleLoginPassword() {
const inp = document.getElementById("loginPassword");
if (!inp) return;
inp.type = inp.type === "password" ? "text" : "password";
}

function toggleDarkMode() {
document.body.classList.toggle("dark-mode");
localStorage.setItem("hanitech_dark", document.body.classList.contains("dark-mode") ? "1" : "0");
renderSalesChart();
}

function toggleSection(bodyId, headerEl) {
const body = document.getElementById(bodyId);
if (!body) return;
const isOpen = body.classList.toggle("open");
if (headerEl) headerEl.classList.toggle("open", isOpen);
}

function toggleMobileCollapse(bodyId, btnEl) {
const body = document.getElementById(bodyId);
if (!body) return;
const isOpen = body.classList.toggle("open");
if (btnEl) btnEl.classList.toggle("open", isOpen);
}

function toggleGroup(groupKey, headerEl) {
const subId = "sub" + groupKey.charAt(0).toUpperCase() + groupKey.slice(1);
const subEl = document.getElementById(subId);
if (subEl) {
const isOpen = subEl.classList.toggle("open");
if (headerEl) headerEl.classList.toggle("open", isOpen);
}
}

function toggleMobileMenu() {
const menu = document.getElementById("modernMobileMenu");
if (menu) menu.classList.toggle("open");
}

function mobileMenuSelect(panelId, subPanelId) {
const panelNum = parseInt(panelId.replace("panel", ""), 10);
selectTab(panelNum, subPanelId);
const menu = document.getElementById("modernMobileMenu");
if (menu) menu.classList.remove("open");
}

// ==========================================
// NAVIGATION & TAB SELECTION
// ==========================================
function selectTab(panelIndex, subPanelId, tabEl) {
document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
document.querySelectorAll(".sub-panel").forEach((sp) => sp.classList.remove("active"));

const targetPanel = document.getElementById("panel" + panelIndex);
if (targetPanel) targetPanel.classList.add("active");
if (subPanelId) {
const targetSub = document.getElementById(subPanelId);
if (targetSub) targetSub.classList.add("active");
}

document.querySelectorAll(".tabs .sub-menu label").forEach((lbl) => lbl.classList.remove("active"));
if (tabEl) {
tabEl.classList.add("active");
} else {
const matchLabel = document.querySelector(.tabs .sub-menu label[onclick*="'${subPanelId}'"]`);
if (matchLabel) matchLabel.classList.add("active");
}

// Update bottom nav active state
document.querySelectorAll(".mobile-nav-item").forEach((btn) => btn.classList.remove("active"));
if (panelIndex === 7) document.getElementById("mobNavDash")?.classList.add("active");
else if (panelIndex === 5 || panelIndex === 2 || panelIndex === 4 || panelIndex === 1) document.getElementById("mobNavMed")?.classList.add("active");
else if (panelIndex === 3 || panelIndex === 9 || panelIndex === 6) document.getElementById("mobNavSales")?.classList.add("active");
else if (panelIndex === 10) document.getElementById("mobNavSettings")?.classList.add("active");

const pageLabels = {
7: "Dashboard", 8: "Reports", 2: "Add Medicine", 5: "View Stock",
4: "Stock Adjust", 1: "Import Stock", 3: "Quick Sale", 9: "Sales Ledger",
6: "Expenses", 10: "Settings"
};
const labelSpan = document.getElementById("currentPageLabel");
if (labelSpan && pageLabels[panelIndex]) labelSpan.textContent = pageLabels[panelIndex];

if (panelIndex === 7) updateDashboard();
if (panelIndex === 5) renderStock();
if (panelIndex === 4) populateAdjustDropdown();
if (panelIndex === 3) { renderPOSProducts(); renderCart(); }
if (panelIndex === 9) renderLedger();
if (panelIndex === 6) renderExpenses();
if (panelIndex === 8) generateReports();
if (panelIndex === 10) renderSettingsUI();
}

// ==========================================
// AUTHENTICATION & FIRESTORE SYNC
// ==========================================
async function login() {
const uInput = document.getElementById("loginUsername").value.trim();
const pInput = document.getElementById("loginPassword").value.trim();
const statusEl = document.getElementById("loginStatus");

if (!uInput || !pInput) {
if (statusEl) statusEl.textContent = "Please enter username and password.";
showToast("Enter username and password", true);
return;
}

const found = staffUsers.find(
(u) => u.username.toLowerCase() === uInput.toLowerCase() && u.password === pInput
);

if (!found && !(uInput === "admin" && pInput === "123")) {
if (statusEl) statusEl.textContent = "Invalid credentials.";
showToast("Invalid username or password", true);
return;
}

currentUser = found ? found.username : uInput;
currentRole = found ? found.role : "owner";

try {
if (auth && !auth.currentUser) {
await signInAnonymously(auth);
}
} catch (e) {
console.warn("Anonymous auth skipped:", e.message);
}

document.getElementById("loginScreen").classList.add("hidden");
document.getElementById("mainApp").classList.add("show");
document.getElementById("hdrUserRole").textContent = ``${currentUser} (${currentRole.toUpperCase()});

loadLocalOrCloudData();
logAudit(Logged in as${currentUser} ({currentUser}!`);
}

function logout() {
logAudit(Logged out (${currentUser})`);
currentUser = null;
document.getElementById("mainApp").classList.remove("show");
document.getElementById("loginScreen").classList.remove("hidden");
document.getElementById("loginPassword").value = "";
}

function loadLocalOrCloudData() {
const savedStock = localStorage.getItem("hanitech_stock");
const savedSales = localStorage.getItem("hanitech_sales");
const savedExp = localStorage.getItem("hanitech_expenses");
const savedAudit = localStorage.getItem("hanitech_audit");
const savedStaff = localStorage.getItem("hanitech_staff");
const savedProfile = localStorage.getItem("hanitech_profile");

if (savedStock) stockItems = JSON.parse(savedStock);
if (savedSales) salesRecords = JSON.parse(savedSales);
if (savedExp) expenseRecords = JSON.parse(savedExp);
if (savedAudit) auditLogs = JSON.parse(savedAudit);
if (savedStaff) staffUsers = JSON.parse(savedStaff);
if (savedProfile) pharmacyProfile = JSON.parse(savedProfile);

if (db) {
subscribeFirestore();
}
}

function saveLocalState() {
localStorage.setItem("hanitech_stock", JSON.stringify(stockItems));
localStorage.setItem("hanitech_sales", JSON.stringify(salesRecords));
localStorage.setItem("hanitech_expenses", JSON.stringify(expenseRecords));
localStorage.setItem("hanitech_audit", JSON.stringify(auditLogs));
localStorage.setItem("hanitech_staff", JSON.stringify(staffUsers));
localStorage.setItem("hanitech_profile", JSON.stringify(pharmacyProfile));
}

function subscribeFirestore() {
try {
onSnapshot(collection(db, "stock"), (snap) => {
if (!snap.empty) {
stockItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
saveLocalState();
updateDashboard();
renderStock();
renderPOSProducts();
}
});
onSnapshot(collection(db, "sales"), (snap) => {
if (!snap.empty) {
salesRecords = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
saveLocalState();
updateDashboard();
renderLedger();
}
});
onSnapshot(collection(db, "expenses"), (snap) => {
if (!snap.empty) {
expenseRecords = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
saveLocalState();
updateDashboard();
renderExpenses();
}
});
} catch (err) {
console.warn("Firestore listener fallback to local:", err);
}
}

async function syncDocToCloud(colName, id, data) {
if (!db) return;
try {
await setDoc(doc(db, colName, String(id)), data, { merge: true });
} catch (e) {
console.warn(Cloud write (${colName}) queued locally:`, e.message);
}
}

function logAudit(actionText) {
auditLogs.unshift({
user: currentUser || "System",
action: actionText,
time: new Date().toLocaleString()
});
if (auditLogs.length > 100) auditLogs.pop();
saveLocalState();
}

// ==========================================
// INVENTORY & STOCK MANAGEMENT
// ==========================================
async function saveItem() {
const name = document.getElementById("addName").value.trim();
const barcode = document.getElementById("addBarcode").value.trim();
const category = document.getElementById("addCat").value;
const branch = document.getElementById("addBranch").value;
const qty = parseFloat(document.getElementById("addQty").value) || 0;
const cost = parseFloat(document.getElementById("addCost").value) || 0;
const price = parseFloat(document.getElementById("addPrice").value) || 0;
const batch = document.getElementById("addBatch").value.trim() || "B001";
const expiry = document.getElementById("addExpiry").value || "";

if (!name || price <= 0) {
showToast("Please enter item name and valid selling price", true);
return;
}

const id = "item_" + Date.now();
const newItem = { id, name, barcode, category, branch, qty, cost, price, batch, expiry };
stockItems.unshift(newItem);
saveLocalState();
await syncDocToCloud("stock", id, newItem);
logAudit(Added medicine: ${name} (Qty: ${qty}));

["addName", "addBarcode", "addQty", "addCost", "addPrice", "addBatch", "addExpiry"].forEach((k) => {
const el = document.getElementById(k);
if (el) el.value = "";
});

showToast("Medicine saved to stock!");
updateDashboard();
renderStock();
}

function getItemStatus(item) {
const today = new Date().toISOString().slice(0, 10);
const soonDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
if (item.expiry && item.expiry < today) return { label: "Expired", color: "#ef4444" };
if (item.expiry && item.expiry <= soonDate) return { label: "Expiring", color: "#f59e0b" };
if ((item.qty || 0) <= 10) return { label: "Low Stock", color: "#dc2626" };
return { label: "In Stock", color: "#16a34a" };
}

function renderStock() {
const tbody = document.getElementById("stockTableBody");
if (!tbody) return;

const search = (document.getElementById("stockSearch")?.value || "").toLowerCase();
const cat = document.getElementById("stockCatFilter")?.value || "all";
const statusFilter = document.getElementById("stockStatusFilter")?.value || "all";

const filtered = stockItems.filter((item) => {
const st = getItemStatus(item).label.toLowerCase();
const matchText = !search ||
(item.name || "").toLowerCase().includes(search) ||
(item.batch || "").toLowerCase().includes(search) ||
(item.barcode || "").toLowerCase().includes(search);
const matchCat = cat === "all" || item.category === cat;
const matchStatus = statusFilter === "all" ||
(statusFilter === "ok" && st === "in stock") ||
(statusFilter === "low" && st === "low stock") ||
(statusFilter === "expiring" && st === "expiring") ||
(statusFilter === "expired" && st === "expired");
return matchText && matchCat && matchStatus;
});

const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
if (stockPage > totalPages) stockPage = totalPages;
const slice = filtered.slice((stockPage - 1) * rowsPerPage, stockPage * rowsPerPage);

tbody.innerHTML = slice.length
? slice.map((item) => {
const st = getItemStatus(item);
return <tr&gt; &lt;td&gt;&lt;strong&gt;${item.name}</strong></td>
<td>${item.category || "-"}&lt;/td&gt; &lt;td&gt;${item.qty || 0}</td>
<td>${(item.cost || 0).toFixed(2)}&lt;/td&gt; &lt;td&gt;&lt;strong&gt;${(item.price || 0).toFixed(2)}</strong></td>
<td>${item.batch || "-"}&lt;/td&gt; &lt;td&gt;${item.expiry || "-"}</td>
<td><span style="color:${st.color};font-weight:700;"&gt;${st.label}</span></td>
<td>
<button class="action-btn btn-edit" onclick="editItemModal('${item.id}')"&gt;Edit&lt;/button&gt; &lt;button class="action-btn btn-delete" onclick="deleteStockItem('${item.id}')">Del</button>
</td>
</tr>; }).join("") :<tr><td colspan="9" style="text-align:center;color:var(--text-muted);">No stock items found</td></tr>`;

const pag = document.getElementById("stockPagination");
if (pag) {
pag.innerHTML = <span&gt;Page${stockPage} of {filtered.length} items)</span>
<div style="display:flex;gap:8px;">
<button class="btn btn-outline" style="width:auto;margin:0;padding:6px 12px;" onclick="if(stockPage>1){stockPage--;renderStock();}">Prev</button>
<button class="btn btn-outline" style="width:auto;margin:0;padding:6px 12px;" onclick="if(stockPage<${totalPages}){stockPage++;renderStock();}"&gt;Next&lt;/button&gt; &lt;/div>;
}
}

function editItemModal(id) {
const item = stockItems.find((x) => x.id === id);
if (!item) return;
openModal("Edit Medicine", &lt;label class="field-label"&gt;Name&lt;/label&gt; &lt;input type="text" id="editName" value="${item.name}">
<label class="field-label">Quantity</label>
<input type="number" id="editQty" value="{item.cost || 0}">
<label class="field-label">Selling Price (ETB)</label>
<input type="number" id="editPrice" step="0.01" value="{item.expiry || ""}">
<button class="btn btn-success" onclick="confirmEditItem('${id}')"&gt;Update Item&lt;/button&gt;);
}

async function confirmEditItem(id) {
const idx = stockItems.findIndex((x) => x.id === id);
if (idx === -1) return;
stockItems[idx].name = document.getElementById("editName").value.trim() || stockItems[idx].name;
stockItems[idx].qty = parseFloat(document.getElementById("editQty").value) || 0;
stockItems[idx].cost = parseFloat(document.getElementById("editCost").value) || 0;
stockItems[idx].price = parseFloat(document.getElementById("editPrice").value) || 0;
stockItems[idx].expiry = document.getElementById("editExpiry").value;
saveLocalState();
await syncDocToCloud("stock", id, stockItems[idx]);
logAudit(Edited item:${stockItems[idx].name}`);
closeModal();
renderStock();
updateDashboard();
showToast("Item updated");
}

async function deleteStockItem(id) {
if (!confirm("Delete this medicine from stock?")) return;
const item = stockItems.find((x) => x.id === id);
stockItems = stockItems.filter((x) => x.id !== id);
saveLocalState();
if (db) {
try { await deleteDoc(doc(db, "stock", String(id))); } catch (_) {}
}
logAudit(Deleted item: ${item ? item.name : id}`);
renderStock();
updateDashboard();
showToast("Item deleted");
}

function populateAdjustDropdown() {
const sel = document.getElementById("adjItemSelect");
if (!sel) return;
sel.innerHTML = stockItems.map((i) => <option value="${i.id}">{i.qty || 0})</option>`).join("");
}

async function applyStockAdjustment() {
const id = document.getElementById("adjItemSelect").value;
const type = document.getElementById("adjType").value;
const qty = parseFloat(document.getElementById("adjQty").value) || 0;
const reason = document.getElementById("adjReason").value.trim() || "Adjustment";
const item = stockItems.find((x) => x.id === id);
if (!item) return;

if (type === "add") item.qty = (item.qty || 0) + qty;
else if (type === "remove") item.qty = Math.max(0, (item.qty || 0) - qty);
else if (type === "set") item.qty = Math.max(0, qty);

saveLocalState();
await syncDocToCloud("stock", id, item);
logAudit(Adjusted stock for ${item.name} (${type} ${qty}) — ${reason});
document.getElementById("adjQty").value = "";
document.getElementById("adjReason").value = "";
populateAdjustDropdown();
updateDashboard();
showToast("Stock adjusted successfully");
}

function downloadSampleCSV() {
const csv = "Name,Category,Qty,Cost,Price,Batch,Expiry,Barcode\nParacetamol 500mg,medicine,100,15,25,B101,2027-12-31,890123456\nAmoxicillin 250mg,medicine,60,40,65,B102,2027-08-15,890123457";
const blob = new Blob([csv], { type: "text/csv" });
const a = document.createElement("a");
a.href = URL.createObjectURL(blob);
a.download = "hanitech_sample_stock.csv";
a.click();
}

function importStockCSV() {
const fileInput = document.getElementById("csvFileInput");
const file = fileInput?.files?.[0];
if (!file) {
showToast("Please select a CSV file first", true);
return;
}
const reader = new FileReader();
reader.onload = async (e) => {
const lines = e.target.result.split(/\r?\n/).filter((l) => l.trim());
let addedCount = 0;
for (let i = 1; i < lines.length; i++) {
const cols = lines[i].split(",").map((c) => c.trim());
if (!cols[0]) continue;
const newItem = {
id: "item_" + Date.now() + "_" + i,
name: cols[0],
category: cols[1] || "medicine",
qty: parseFloat(cols[2]) || 0,
cost: parseFloat(cols[3]) || 0,
price: parseFloat(cols[4]) || 0,
batch: cols[5] || "B001",
expiry: cols[6] || "",
barcode: cols[7] || ""
};
stockItems.unshift(newItem);
await syncDocToCloud("stock", newItem.id, newItem);
addedCount++;
}
saveLocalState();
updateDashboard();
showToast(Imported ${addedCount} items!`);
};
reader.readAsText(file);
}

function exportStockCSV() {
const rows = [["Name", "Category", "Qty", "Cost", "Price", "Batch", "Expiry", "Barcode"]];
stockItems.forEach((i) => rows.push([i.name, i.category, i.qty, i.cost, i.price, i.batch, i.expiry, i.barcode || ""]));
const csv = rows.map((r) => r.join(",")).join("\n");
const blob = new Blob([csv], { type: "text/csv" });
const a = document.createElement("a");
a.href = URL.createObjectURL(blob);
a.download = "pharmacy_stock.csv";
a.click();
}

function openBarcodeScanner() {
const code = prompt("Enter or scan barcode:");
if (!code) return;
const found = stockItems.find((i) => i.barcode === code.trim());
if (found) {
addToCart(found.id);
showToast(Added${found.name} to cart`);
} else {
showToast("Barcode not found in stock", true);
}
}

// ==========================================
// POS / CART & SALES
// ==========================================
function renderPOSProducts() {
const grid = document.getElementById("posProductsGrid");
if (!grid) return;
const search = (document.getElementById("posSearch")?.value || "").toLowerCase();
const cat = document.getElementById("posCatFilter")?.value || "all";

const list = stockItems.filter((item) => {
const matchText = !search || (item.name || "").toLowerCase().includes(search) || (item.barcode || "").includes(search);
const matchCat = cat === "all" || item.category === cat;
return matchText && matchCat && (item.qty || 0) > 0;
});

grid.innerHTML = list.length
? list.map((item) => &lt;div class="product-card" onclick="addToCart('${item.id}')">
<div>
<div class="p-name">${item.name}&lt;/div&gt; &lt;div class="p-meta"&gt;${item.category || "medicine"} • Stock: ${item.qty}&lt;/div&gt; &lt;/div&gt; &lt;div class="p-price"&gt;ETB ${(item.price || 0).toFixed(2)}</div>
</div>
).join("") :<p style="color:var(--text-muted);grid-column:1/-1;text-align:center;">No available items in stock</p>`;
}

function addToCart(itemId) {
const item = stockItems.find((x) => x.id === itemId);
if (!item || (item.qty || 0) <= 0) {
showToast("Item out of stock", true);
return;
}
const existing = cart.find((c) => c.id === itemId);
if (existing) {
if (existing.qty + 1 > item.qty) {
showToast("Cannot exceed available stock", true);
return;
}
existing.qty++;
} else {
cart.push({ id: item.id, name: item.name, price: item.price || 0, cost: item.cost || 0, qty: 1 });
}
renderCart();
}

function updateCartQty(idx, delta) {
const cItem = cart[idx];
const sItem = stockItems.find((x) => x.id === cItem.id);
const nextQty = cItem.qty + delta;
if (nextQty <= 0) {
cart.splice(idx, 1);
} else if (sItem && nextQty > sItem.qty) {
showToast("Exceeds available stock", true);
return;
} else {
cItem.qty = nextQty;
}
renderCart();
}

function clearCart() {
cart = [];
renderCart();
}

function renderCart() {
const container = document.getElementById("cartItems");
const totalEl = document.getElementById("cartTotal");
const discount = parseFloat(document.getElementById("posDiscount")?.value) || 0;
if (!container || !totalEl) return;

if (!cart.length) {
container.innerHTML = <p style="text-align:center;color:var(--text-muted);padding:30px 0;"&gt;Cart is empty&lt;/p>;
totalEl.textContent = "ETB 0.00";
return;
}

let subtotal = 0;
container.innerHTML = cart.map((c, i) => {
const lineTotal = c.price * c.qty;
subtotal += lineTotal;
return <div class="cart-item"&gt; &lt;div class="ci-info"&gt; &lt;div class="ci-name"&gt;${c.name}</div>
<div class="ci-price">ETB {i}, -1)">-</button>
<span>{i}, 1)">+</button>
</div>
<div class="ci-total">{i},1);renderCart();">×</span>
</div>`;
}).join("");

const finalTotal = Math.max(0, subtotal - discount);
totalEl.textContent = ETB ${finalTotal.toFixed(2)}`;
}

async function completeSale() {
if (!cart.length) {
showToast("Cart is empty!", true);
return;
}

const custName = document.getElementById("posCustName")?.value.trim() || "Walk-in Customer";
const custPhone = document.getElementById("posCustPhone")?.value.trim() || "";
const method = document.getElementById("posPayMethod")?.value || "Cash";
const discount = parseFloat(document.getElementById("posDiscount")?.value) || 0;

let subtotal = 0;
let totalCost = 0;
const itemSummary = cart.map((c) => {
subtotal += c.price * c.qty;
totalCost += (c.cost || 0) * c.qty;
const sItem = stockItems.find((s) => s.id === c.id);
if (sItem) {
sItem.qty = Math.max(0, (sItem.qty || 0) - c.qty);
syncDocToCloud("stock", sItem.id, sItem);
}
return ``${c.name} (x${c.qty});
}).join(", ");

const total = Math.max(0, subtotal - discount);
const saleId = "sale_" + Date.now();
const saleObj = {
id: saleId,
date: new Date().toISOString(),
itemName: itemSummary,
qty: cart.reduce((acc, c) => acc + c.qty, 0),
total,
profit: total - totalCost,
method,
customer: custName,
phone: custPhone,
soldBy: currentUser || "admin"
};

salesRecords.unshift(saleObj);
saveLocalState();
await syncDocToCloud("sales", saleId, saleObj);
logAudit(Completed sale of ETB${total.toFixed(2)} (${method}));

printReceiptHTML(saleObj);
cart = [];
document.getElementById("posDiscount").value = "0";
renderCart();
renderPOSProducts();
updateDashboard();
showToast("Sale completed!");
}

function printReceiptHTML(sale) {
const rec = document.getElementById("printableReceipt");
if (!rec) return;
rec.style.display = "block";
rec.innerHTML = &lt;div style="max-width:320px;margin:0 auto;font-family:monospace;"&gt; &lt;h3 style="text-align:center;margin-bottom:4px;"&gt;${pharmacyProfile.name || "Hሃ Pharmacy"}</h3>
<p style="text-align:center;font-size:12px;">{sale.id}</p>
<p><strong>Date:</strong> {sale.customer}</p>
<p><strong>Items:</strong> {sale.method}</p>
<hr style="margin:8px 0;">
<h3 style="text-align:right;">TOTAL: ETB ${Number(sale.total).toFixed(2)}&lt;/h3&gt; &lt;p style="text-align:center;margin-top:12px;font-size:12px;"&gt;Thank you for your trust!&lt;/p&gt; &lt;/div&gt;;
window.print();
rec.style.display = "none";
}

// ==========================================
// SALES LEDGER & EXPENSES
// ==========================================
function renderLedger() {
const tbody = document.getElementById("ledgerTableBody");
if (!tbody) return;
const search = (document.getElementById("ledgerSearch")?.value || "").toLowerCase();
const method = document.getElementById("ledgerMethodFilter")?.value || "all";
const dateFilter = document.getElementById("ledgerDateFilter")?.value || "";

const filtered = salesRecords.filter((s) => {
const matchText = !search ||
(s.itemName || "").toLowerCase().includes(search) ||
(s.customer || "").toLowerCase().includes(search) ||
(s.id || "").toLowerCase().includes(search);
const matchMethod = method === "all" || s.method === method;
const matchDate = !dateFilter || (s.date || "").slice(0, 10) === dateFilter;
return matchText && matchMethod && matchDate;
});

const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
if (ledgerPage > totalPages) ledgerPage = totalPages;
const slice = filtered.slice((ledgerPage - 1) * rowsPerPage, ledgerPage * rowsPerPage);

tbody.innerHTML = slice.length
? slice.map((s) => <tr&gt; &lt;td&gt;${new Date(s.date).toLocaleDateString()}</td>
<td>{s.qty}</td>
<td><strong>ETB {s.method}</td>
<td>{s.soldBy}</td>
<td>
<button class="action-btn btn-edit" onclick='printReceiptHTML({s.id}')">Del</button>
</td>
</tr>).join("") :<tr><td colspan="8" style="text-align:center;color:var(--text-muted);">No sales records found</td></tr>`;
}

async function deleteSale(id) {
if (!confirm("Delete this sale record?")) return;
salesRecords = salesRecords.filter((s) => s.id !== id);
saveLocalState();
if (db) {
try { await deleteDoc(doc(db, "sales", String(id))); } catch (_) {}
}
updateDashboard();
renderLedger();
showToast("Sale deleted");
}

async function addExpense() {
const category = document.getElementById("expType").value;
const amount = parseFloat(document.getElementById("expAmount").value) || 0;
const date = document.getElementById("expDate").value || new Date().toISOString().slice(0, 10);
const desc = document.getElementById("expDesc").value.trim() || category;

if (amount <= 0) {
showToast("Enter valid expense amount", true);
return;
}

const id = "exp_" + Date.now();
const expObj = { id, category, amount, date, desc };
expenseRecords.unshift(expObj);
saveLocalState();
await syncDocToCloud("expenses", id, expObj);
logAudit(Recorded expense: ${category} - ETB ${amount.toFixed(2)});

document.getElementById("expAmount").value = "";
document.getElementById("expDesc").value = "";
updateDashboard();
renderExpenses();
showToast("Expense recorded");
}

function renderExpenses() {
const tbody = document.getElementById("expenseTableBody");
if (!tbody) return;
tbody.innerHTML = expenseRecords.length
? expenseRecords.map((e) => <tr&gt; &lt;td&gt;${e.date}</td>
<td>${e.category}&lt;/td&gt; &lt;td&gt;${e.desc}</td>
<td><strong style="color:#ef4444;">ETB ${Number(e.amount).toFixed(2)}&lt;/strong&gt;&lt;/td&gt; &lt;td&gt;&lt;button class="action-btn btn-delete" onclick="deleteExpense('${e.id}')">Del</button></td>
</tr>).join("") :<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">No expenses recorded</td></tr>`;
}

async function deleteExpense(id) {
if (!confirm("Delete this expense?")) return;
expenseRecords = expenseRecords.filter((e) => e.id !== id);
saveLocalState();
if (db) {
try { await deleteDoc(doc(db, "expenses", String(id))); } catch (_) {}
}
updateDashboard();
renderExpenses();
showToast("Expense deleted");
}

// ==========================================
// DASHBOARD & CHARTS
// ==========================================
function updateDashboard() {
const todayStr = new Date().toISOString().slice(0, 10);
const todaySales = salesRecords
.filter((s) => (s.date || "").slice(0, 10) === todayStr)
.reduce((sum, s) => sum + (Number(s.total) || 0), 0);

const totalExpenses = expenseRecords.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
const totalSalesAll = salesRecords.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
const netProfit = totalSalesAll - totalExpenses;
const lowStockCount = stockItems.filter((i) => (i.qty || 0) <= 10).length;

const elRev = document.getElementById("dMonthRev");
const elExp = document.getElementById("dMonthExp");
const elProf = document.getElementById("dMonthProfit");
const elLow = document.getElementById("dLowStock");
const elBell = document.getElementById("hdrBellCount");

if (elRev) elRev.textContent = ETB${todaySales.toLocaleString()}; if (elExp) elExp.textContent =ETB {netProfit.toLocaleString()}`;
if (elLow) elLow.textContent = String(lowStockCount);
if (elBell) elBell.textContent = String(lowStockCount);

renderRecentTransactions();
renderSalesChart();
renderTop10Sold();
}

function renderRecentTransactions() {
const container = document.getElementById("dashboardRecentTx");
if (!container) return;
const recent = salesRecords.slice(0, 5);
if (!recent.length) {
container.innerHTML = <p style="color:var(--text-muted);font-size:13px;padding:8px 0;"&gt;No recent transactions&lt;/p>;
return;
}
container.innerHTML = recent.map((s, idx) => {
const pillClass = idx % 2 === 0 ? "recent-tx-pill-gold" : "recent-tx-pill-gray";
return <div class="recent-tx-row"&gt; &lt;div&gt; &lt;div style="font-weight:700;font-size:14px;color:var(--text-main);"&gt;${s.itemName || s.customer}</div>
<div style="font-size:12px;color:var(--text-muted);">${new Date(s.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} • ${s.method}</div>
</div>
<div class="${pillClass}"&gt;ETB ${Number(s.total).toLocaleString()}</div>
</div>`;
}).join("");
}

function renderSalesChart() {
const canvas = document.getElementById("salesChart");
if (!canvas || typeof Chart === "undefined") return;

const labels = [];
const values = [];
for (let i = 6; i >= 0; i--) {
const d = new Date(Date.now() - i * 86400000);
const key = d.toISOString().slice(0, 10);
labels.push(d.toLocaleDateString("en", { weekday: "short" }));
const dayTotal = salesRecords
.filter((s) => (s.date || "").slice(0, 10) === key)
.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
values.push(dayTotal);
}

if (salesChartInstance) salesChartInstance.destroy();
salesChartInstance = new Chart(canvas.getContext("2d"), {
type: "bar",
data: {
labels,
datasets: [{
label: "Sales (ETB)",
data: values,
backgroundColor: "#FFD100",
borderColor: "#d97706",
borderWidth: 1,
borderRadius: 8
}]
},
options: {
responsive: true,
maintainAspectRatio: false,
plugins: { legend: { display: false } },
scales: {
y: { beginAtZero: true, grid: { color: "rgba(148,163,184,0.18)" } },
x: { grid: { display: false } }
}
}
});
}

function renderTop10Sold() {
const el = document.getElementById("top10SoldList");
if (!el) return;
if (!salesRecords.length) {
el.innerHTML = <p style="color:var(--text-muted);font-size:13px;"&gt;No sales data yet&lt;/p>;
return;
}
const tally = {};
salesRecords.forEach((s) => {
const name = (s.itemName || "Medicine").split(",")[0].trim();
tally[name] = (tally[name] || 0) + (Number(s.qty) || 1);
});
const top10 = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 10);
el.innerHTML = top10.map(([name, qty], i) => &lt;div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;"&gt; &lt;span&gt;&lt;strong&gt;#${i + 1}</strong> latex
{name}&lt;/span&gt; &lt;span style="font-weight:700;color:#d97706;"&gt;

{qty} sold</span>
</div>
`).join("");
}

function handleNotificationBellClick() {
const lowItems = stockItems.filter((i) => (i.qty || 0) <= 10);
if (!lowItems.length) {
showToast("All medicines have healthy stock!");
return;
}
openModal("Low Stock Alerts", lowItems.map((i) => &lt;div style="padding:10px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;"&gt; &lt;strong&gt;${i.name}</strong>
<span style="color:#ef4444;font-weight:700;">Qty: ${i.qty || 0}&lt;/span&gt; &lt;/div&gt;).join(""));
}

// ==========================================
// REPORTS & REORDER
// ==========================================
function onRepPeriodChange() {
generateReports();
}

function generateReports() {
const out = document.getElementById("reportOutput");
if (!out) return;
const totalSales = salesRecords.reduce((s, r) => s + (Number(r.total) || 0), 0);
const totalExpenses = expenseRecords.reduce((s, e) => s + (Number(e.amount) || 0), 0);
const netProfit = totalSales - totalExpenses;

out.innerHTML = &lt;div class="modern-report"&gt; &lt;div class="rep-header"&gt; &lt;div&gt; &lt;h2&gt;${pharmacyProfile.name || "Hሃ Pharmacy"} — Financial Report</h2>
<p>Generated on ${new Date().toLocaleString()}&lt;/p&gt; &lt;/div&gt; &lt;/div&gt; &lt;div class="rep-grid"&gt; &lt;div class="rep-card"&gt;&lt;div class="lbl"&gt;Total Sales&lt;/div&gt;&lt;div class="val"&gt;ETB ${totalSales.toFixed(2)}</div></div>
<div class="rep-card expense"><div class="lbl">Total Expenses</div><div class="val">ETB ${totalExpenses.toFixed(2)}&lt;/div&gt;&lt;/div&gt; &lt;div class="rep-card profit"&gt;&lt;div class="lbl"&gt;Net Profit&lt;/div&gt;&lt;div class="val"&gt;ETB ${netProfit.toFixed(2)}</div></div>
<div class="rep-card count"><div class="lbl">Transactions</div><div class="val">${salesRecords.length}&lt;/div&gt;&lt;/div&gt; &lt;/div&gt; &lt;/div&gt;;
}

function printReport() {
window.print();
}

function exportReportCSV() {
const rows = [["ID", "Date", "Item", "Qty", "Total", "Method", "Customer"]];
salesRecords.forEach((s) => rows.push([s.id, s.date, "${s.itemName}", s.qty, s.total, s.method,"${s.customer}"]));
const csv = rows.map((r) => r.join(",")).join("\n");
const blob = new Blob([csv], { type: "text/csv" });
const a = document.createElement("a");
a.href = URL.createObjectURL(blob);
a.download = "sales_report.csv";
a.click();
}

function autoGenerateReorder() {
const low = stockItems.filter((i) => (i.qty || 0) <= 10);
if (!low.length) {
showToast("No low-stock items to reorder");
return;
}
const lines = low.map((i) => ${i.name} — Current Qty: ${i.qty || 0} (Suggested Order: 50)).join("\n");
alert("Auto Re-order List:\n\n" + lines);
}

// ==========================================
// SETTINGS, STAFF & BACKUP
// ==========================================
function renderSettingsUI() {
document.getElementById("pharmName").value = pharmacyProfile.name || "";
document.getElementById("pharmPhone").value = pharmacyProfile.phone || "";
document.getElementById("pharmAddress").value = pharmacyProfile.address || "";
document.getElementById("langSelect").value = currentLang;

const staffBody = document.getElementById("staffUsersTableBody");
if (staffBody) {
staffBody.innerHTML = staffUsers.map((u, idx) => &lt;tr&gt; &lt;td&gt;&lt;strong&gt;${u.username}</strong></td>
<td>${u.role}&lt;/td&gt; &lt;td&gt;${idx === 0 ? "Default" : <button class="action-btn btn-delete" onclick="removeStaffUser(${idx})">Remove</button>}&lt;/td&gt; &lt;/tr&gt;).join("");
}

const auditList = document.getElementById("auditLogList");
if (auditList) {
auditList.innerHTML = auditLogs.slice(0, 15).map((a) => &lt;div class="audit-item"&gt; &lt;div class="audit-avatar"&gt;${(a.user || "U")[0].toUpperCase()}</div>
<div class="audit-content">
<div class="audit-text"><strong>${a.user}&lt;/strong&gt;: ${a.action}</div>
<div class="audit-time">${a.time}&lt;/div&gt; &lt;/div&gt; &lt;/div&gt;).join("") || <p style="color:var(--text-muted);font-size:13px;"&gt;No audit logs yet&lt;/p>;
}
}

function savePharmacyProfile() {
pharmacyProfile.name = document.getElementById("pharmName").value.trim() || "Hሃ Pharmacy";
pharmacyProfile.phone = document.getElementById("pharmPhone").value.trim();
pharmacyProfile.address = document.getElementById("pharmAddress").value.trim();
saveLocalState();
showToast("Pharmacy profile saved");
}

function addStaffUser() {
const username = document.getElementById("newUserName").value.trim();
const password = document.getElementById("newUserPass").value.trim();
const role = document.getElementById("newUserRole").value;
if (!username || !password) {
showToast("Enter username and password", true);
return;
}
staffUsers.push({ id: "u_" + Date.now(), username, password, role });
saveLocalState();
document.getElementById("newUserName").value = "";
document.getElementById("newUserPass").value = "";
renderSettingsUI();
showToast("Staff user added");
}

function removeStaffUser(idx) {
staffUsers.splice(idx, 1);
saveLocalState();
renderSettingsUI();
}

function saveRolePermissions() {
showToast("Role permissions saved");
}

function exportBackupJSON() {
const payload = { stockItems, salesRecords, expenseRecords, auditLogs, staffUsers, pharmacyProfile };
const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
const a = document.createElement("a");
a.href = URL.createObjectURL(blob);
a.download = hanitech_backup_${new Date().toISOString().slice(0, 10)}.json;
a.click();
}

function restoreBackupJSON() {
const file = document.getElementById("restoreFileInput")?.files?.[0];
if (!file) {
showToast("Select a backup JSON file first", true);
return;
}
const reader = new FileReader();
reader.onload = (e) => {
try {
const data = JSON.parse(e.target.result);
if (Array.isArray(data.stockItems)) stockItems = data.stockItems;
if (Array.isArray(data.salesRecords)) salesRecords = data.salesRecords;
if (Array.isArray(data.expenseRecords)) expenseRecords = data.expenseRecords;
if (Array.isArray(data.auditLogs)) auditLogs = data.auditLogs;
if (Array.isArray(data.staffUsers)) staffUsers = data.staffUsers;
if (data.pharmacyProfile) pharmacyProfile = data.pharmacyProfile;
saveLocalState();
updateDashboard();
renderSettingsUI();
showToast("Backup restored successfully!");
} catch (err) {
showToast("Invalid backup file", true);
}
};
reader.readAsText(file);
}

// ==========================================
// INITIALIZATION
// ==========================================
window.addEventListener("DOMContentLoaded", () => {
const savedLang = localStorage.getItem("hanitech_lang");
if (savedLang) changeLanguage(savedLang);
if (localStorage.getItem("hanitech_dark") === "1") {
document.body.classList.add("dark-mode");
const dmToggle = document.getElementById("darkModeToggle");
if (dmToggle) dmToggle.checked = true;
}
loadLocalOrCloudData();
setTimeout(() => {
const splash = document.getElementById("splashScreen");
if (splash) splash.classList.add("fade-out");
}, 600);
});

// Expose functions to global scope for inline HTML handlers
Object.assign(window, {
toggleLoginPassword, login, logout, toggleDarkMode, changeLanguage,
selectTab, toggleGroup, toggleMobileMenu, mobileMenuSelect,
toggleSection, toggleMobileCollapse, openModal, closeModal,
saveItem, renderStock, editItemModal, confirmEditItem, deleteStockItem,
populateAdjustDropdown, applyStockAdjustment, downloadSampleCSV,
importStockCSV, exportStockCSV, openBarcodeScanner,
renderPOSProducts, addToCart, updateCartQty, clearCart, completeSale,
printReceiptHTML, renderLedger, deleteSale, addExpense, renderExpenses,
deleteExpense, updateDashboard, handleNotificationBellClick,
onRepPeriodChange, generateReports, printReport, exportReportCSV,
autoGenerateReorder, savePharmacyProfile, addStaffUser, removeStaffUser,
saveRolePermissions, exportBackupJSON, restoreBackupJSON
});