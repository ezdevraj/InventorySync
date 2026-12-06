// js/app.js - Controls UI rendering, navigation, filters, CSV export, and events for S1-S6
// this is to check the change
// Simple UI-only variables (kept in memory, not stored)
let activeScreen = "dashboard";
let selectedStockStore = "KOTH";
let stockSearchText = "";
let stockStatusFilter = "ALL";
let dashboardMatrixFilter = "ALL";
let checkoutSearchText = "";
let cart = []; // [{ sku, qty }]
let cartErrorSku = null;
let logStoreFilter = "ALL";
let lastSaleMessage = "";

// HTML-escape helper so user input never breaks the page
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Show a small Bootstrap toast notification (auto-hides after 3 seconds)
function showToast(message, type) {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const bgClass = type === "danger" ? "text-bg-danger"
    : type === "warning" ? "text-bg-warning"
    : type === "info" ? "text-bg-primary"
    : "text-bg-success";

  const toastEl = document.createElement("div");
  toastEl.className = "toast align-items-center border-0 show mb-2 " + bgClass;
  toastEl.setAttribute("role", "status");
  toastEl.setAttribute("aria-live", "polite");
  toastEl.innerHTML =
    '<div class="d-flex">' +
      '<div class="toast-body">' + escapeHtml(message) + '</div>' +
      '<button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Close"></button>' +
    '</div>';

  toastEl.querySelector("button").addEventListener("click", function () {
    toastEl.remove();
  });

  container.appendChild(toastEl);
  setTimeout(function () {
    toastEl.remove();
  }, 3000);
}

// Switch visible screen (S1-S6)
function switchScreen(screenName) {
  const session = getSession();

  // Role guard on screens
  if (screenName === "checkout" && session.role !== "manager") {
    showToast("Checkout is only for Store Managers.", "warning");
    screenName = "dashboard";
  }
  if (screenName === "products" && session.role !== "buyer") {
    showToast("Products & Reorder Levels is only for the Inventory Buyer.", "warning");
    screenName = "dashboard";
  }

  activeScreen = screenName;

  // Hide all sections, show selected section
  const sections = document.querySelectorAll(".app-screen");
  for (let i = 0; i < sections.length; i++) {
    sections[i].classList.add("d-none");
  }
  const target = document.getElementById("screen-" + screenName);
  if (target) target.classList.remove("d-none");

  // Highlight active nav tab
  const navLinks = document.querySelectorAll("[data-screen]");
  for (let i = 0; i < navLinks.length; i++) {
    if (navLinks[i].getAttribute("data-screen") === screenName) {
      navLinks[i].classList.add("active");
    } else {
      navLinks[i].classList.remove("active");
    }
  }

  renderActiveScreen();
}

// Update navbar Role & Store controls and hide/show role-specific tabs
function syncHeaderControls() {
  const session = getSession();
  const state = loadState();

  const roleSelect = document.getElementById("roleSelect");
  const storeSelect = document.getElementById("storeSelect");
  const storeSelectWrap = document.getElementById("storeSelectWrap");

  roleSelect.value = session.role;

  // Fill store dropdown once
  if (storeSelect.options.length === 0) {
    for (let i = 0; i < state.stores.length; i++) {
      const opt = document.createElement("option");
      opt.value = state.stores[i].id;
      opt.textContent = state.stores[i].name;
      storeSelect.appendChild(opt);
    }
  }
  storeSelect.value = session.storeId;

  // Store selector only matters for Store Manager
  if (session.role === "buyer") {
    storeSelectWrap.classList.add("d-none");
  } else {
    storeSelectWrap.classList.remove("d-none");
  }

  // Show/hide tabs based on role
  const tabCheckout = document.getElementById("nav-checkout");
  const tabProducts = document.getElementById("nav-products");
  if (session.role === "manager") {
    tabCheckout.classList.remove("d-none");
    tabProducts.classList.add("d-none");
  } else {
    tabCheckout.classList.add("d-none");
    tabProducts.classList.remove("d-none");
  }

  // Update active role badge text
  const badge = document.getElementById("activeUserBadge");
  if (session.role === "buyer") {
    badge.textContent = "Rohit (Inventory Buyer - Head Office)";
  } else {
    const sName = getStoreName(state.stores, session.storeId);
    const mgrName = session.storeId === "BANR" ? "Anjali" : session.storeId === "KOTH" ? "Sunil" : "Store Manager";
    badge.textContent = mgrName + " (Store Manager - " + sName + ")";
  }
}

// Master render function for the currently open screen
function renderActiveScreen() {
  syncHeaderControls();
  if (activeScreen === "dashboard") renderDashboard();
  else if (activeScreen === "stock") renderStoreStock();
  else if (activeScreen === "checkout") renderCheckout();
  else if (activeScreen === "transfers") renderTransfers();
  else if (activeScreen === "products") renderProductsScreen();
  else if (activeScreen === "log") renderActivityLog();
}

/* ===========================
   S1: DASHBOARD
   =========================== */
function renderDashboard() {
  const state = loadState();
  const alerts = getLowStockAlerts(state.stores, state.products, state.stock, state.levels);

  let lowCount = 0;
  let outCount = 0;
  for (let i = 0; i < alerts.length; i++) {
    if (alerts[i].status === "Out") outCount++;
    else lowCount++;
  }

  let pendingTransfers = 0;
  for (let i = 0; i < state.transfers.length; i++) {
    if (state.transfers[i].status === "Pending") pendingTransfers++;
  }

  const salesToday = getSalesTodayCount(state.movements, null);

  document.getElementById("kpiLowStock").textContent = lowCount;
  document.getElementById("kpiOutStock").textContent = outCount;
  document.getElementById("kpiPendingTransfers").textContent = pendingTransfers;
  document.getElementById("kpiSalesToday").textContent = salesToday;

  // Store alert chips (Partial state: e.g., Kothrud 2, Baner 1, Hadapsar 1)
  const chipsDiv = document.getElementById("storeAlertChips");
  let chipsHtml = "";
  for (let i = 0; i < state.stores.length; i++) {
    const st = state.stores[i];
    let c = 0;
    for (let j = 0; j < alerts.length; j++) {
      if (alerts[j].storeId === st.id) c++;
    }
    const chipColor = c > 0 ? "bg-warning-subtle text-dark border border-warning" : "bg-success-subtle text-success border border-success";
    chipsHtml += '<span class="badge ' + chipColor + ' me-2 mb-1 px-2 py-1">' + escapeHtml(st.name) + ': ' + c + '</span>';
  }
  chipsDiv.innerHTML = chipsHtml;

  // Alert list
  const alertListEl = document.getElementById("dashboardAlertList");
  if (alerts.length === 0) {
    alertListEl.innerHTML =
      '<div class="alert alert-success mb-0">All stores are well stocked.</div>';
  } else {
    let html = "";
    for (let i = 0; i < alerts.length; i++) {
      const a = alerts[i];
      const itemClass = a.status === "Out" ? "alert-item-out" : "alert-item-low";

      // Show other stores' stock right inside the alert card so manager decides in < 30 seconds!
      let otherStoresText = [];
      let bestSourceStore = "";
      let bestSourceQty = 0;
      for (let s = 0; s < state.stores.length; s++) {
        const sid = state.stores[s].id;
        if (sid !== a.storeId) {
          const oQty = (state.stock[sid] && state.stock[sid][a.sku]) || 0;
          otherStoresText.push(state.stores[s].name + ": " + oQty);
          if (oQty > bestSourceQty) {
            bestSourceQty = oQty;
            bestSourceStore = sid;
          }
        }
      }

      const levelText = a.reorderLevel !== null ? " (reorder at " + a.reorderLevel + ")" : "";
      html +=
        '<div class="p-3 mb-2 rounded ' + itemClass + '">' +
          '<div class="d-flex justify-content-between align-items-start gap-2">' +
            '<div>' +
              '<div class="fw-semibold">' + escapeHtml(a.productName) + ' &mdash; ' + escapeHtml(a.storeName) + ': ' + a.qty + ' left' + levelText + '</div>' +
              '<div class="small text-muted mt-1">Other stores: ' + escapeHtml(otherStoresText.join(" | ")) + '</div>' +
            '</div>' +
            '<div class="text-end">' +
              renderStatusBadge(a.qty, a.reorderLevel) +
              (bestSourceQty > 0
                ? '<div class="mt-2"><button class="btn btn-sm btn-is-primary" onclick="quickTransferFromAlert(\'' + a.sku + '\', \'' + bestSourceStore + '\', \'' + a.storeId + '\')">Request transfer</button></div>'
                : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }
    alertListEl.innerHTML = html;
  }

  // Product x Store Matrix
  const matrixFilterEl = document.getElementById("dashboardMatrixFilter");
  matrixFilterEl.value = dashboardMatrixFilter;

  const tbody = document.getElementById("dashboardMatrixBody");
  let rowsHtml = "";
  let visibleCount = 0;

  for (let i = 0; i < state.products.length; i++) {
    const p = state.products[i];
    const kQty = (state.stock.KOTH && state.stock.KOTH[p.sku]) || 0;
    const bQty = (state.stock.BANR && state.stock.BANR[p.sku]) || 0;
    const hQty = (state.stock.HADP && state.stock.HADP[p.sku]) || 0;

    const kSt = statusOf(kQty, state.levels.KOTH ? state.levels.KOTH[p.sku] : null);
    const bSt = statusOf(bQty, state.levels.BANR ? state.levels.BANR[p.sku] : null);
    const hSt = statusOf(hQty, state.levels.HADP ? state.levels.HADP[p.sku] : null);

    if (dashboardMatrixFilter === "LOW") {
      if (kSt !== "Low" && bSt !== "Low" && hSt !== "Low" && kSt !== "Out" && bSt !== "Out" && hSt !== "Out") {
        continue;
      }
    } else if (dashboardMatrixFilter === "OUT") {
      if (kSt !== "Out" && bSt !== "Out" && hSt !== "Out") continue;
    }

    visibleCount++;
    const total = kQty + bQty + hQty;

    rowsHtml +=
      '<tr>' +
        '<td><div class="fw-medium">' + escapeHtml(p.name) + '</div><div class="small text-muted">' + escapeHtml(p.sku) + '</div></td>' +
        '<td class="num-col">' + kQty + ' ' + renderStatusBadge(kQty, state.levels.KOTH ? state.levels.KOTH[p.sku] : null) + '</td>' +
        '<td class="num-col">' + bQty + ' ' + renderStatusBadge(bQty, state.levels.BANR ? state.levels.BANR[p.sku] : null) + '</td>' +
        '<td class="num-col">' + hQty + ' ' + renderStatusBadge(hQty, state.levels.HADP ? state.levels.HADP[p.sku] : null) + '</td>' +
        '<td class="num-col fw-bold">' + total + '</td>' +
      '</tr>';
  }

  if (visibleCount === 0) {
    rowsHtml = '<tr><td colspan="5" class="text-center text-muted py-4">No products match this filter.</td></tr>';
  }
  tbody.innerHTML = rowsHtml;
}

// Jump from a Dashboard alert straight to Transfers form pre-filled (under 30 sec promise!)
function quickTransferFromAlert(sku, fromStore, toStore) {
  switchScreen("transfers");
  document.getElementById("transferProduct").value = sku;
  document.getElementById("transferFrom").value = fromStore;
  document.getElementById("transferTo").value = toStore;
  document.getElementById("transferQty").value = 20;
  updateTransferHelper();
  document.getElementById("transferQty").focus();
}

/* ===========================
   S2: STORE STOCK
   =========================== */
function renderStoreStock() {
  const state = loadState();
  const session = getSession();

  // Store tabs
  const tabsEl = document.getElementById("stockStoreTabs");
  let tabsHtml = "";
  for (let i = 0; i < state.stores.length; i++) {
    const s = state.stores[i];
    const activeCls = s.id === selectedStockStore ? "btn-is-primary" : "btn-outline-secondary";
    tabsHtml += '<button class="btn btn-sm ' + activeCls + ' me-2 mb-1" onclick="selectStockStore(\'' + s.id + '\')">' + escapeHtml(s.name) + '</button>';
  }
  tabsEl.innerHTML = tabsHtml;

  const tbody = document.getElementById("storeStockBody");
  const mobileCards = document.getElementById("storeStockMobileCards");
  const query = stockSearchText.trim().toLowerCase();

  let tableHtml = "";
  let cardsHtml = "";
  let count = 0;

  for (let i = 0; i < state.products.length; i++) {
    const p = state.products[i];
    const qty = (state.stock[selectedStockStore] && state.stock[selectedStockStore][p.sku]) || 0;
    const level = (state.levels[selectedStockStore] && state.levels[selectedStockStore][p.sku] !== undefined)
      ? state.levels[selectedStockStore][p.sku]
      : null;
    const st = statusOf(qty, level);

    // Apply search & status filters
    if (query) {
      const hay = (p.name + " " + p.sku + " " + p.category).toLowerCase();
      if (hay.indexOf(query) === -1) continue;
    }
    if (stockStatusFilter !== "ALL" && st !== stockStatusFilter) {
      continue;
    }

    count++;
    const canReceive = session.role === "buyer" || (session.role === "manager" && session.storeId === selectedStockStore);
    const levelDisplay = level !== null ? level : "&mdash;";

    const actionBtns =
      (canReceive
        ? '<button class="btn btn-sm btn-outline-primary me-1 mb-1" onclick="openReceiveModal(\'' + selectedStockStore + '\', \'' + p.sku + '\')">Receive</button>'
        : '') +
      '<button class="btn btn-sm btn-outline-secondary mb-1" onclick="quickTransferFromAlert(\'' + p.sku + '\', \'' + (selectedStockStore === "BANR" ? "KOTH" : "BANR") + '\', \'' + selectedStockStore + '\')">Transfer</button>';

    tableHtml +=
      '<tr>' +
        '<td><div class="fw-medium">' + escapeHtml(p.name) + '</div><div class="small text-muted">' + escapeHtml(p.sku) + '</div></td>' +
        '<td class="d-none d-lg-table-cell">' + escapeHtml(p.category) + '</td>' +
        '<td class="num-col fw-semibold">' + qty + '</td>' +
        '<td class="num-col">' + levelDisplay + '</td>' +
        '<td>' + renderStatusBadge(qty, level) + '</td>' +
        '<td class="text-end no-print">' + actionBtns + '</td>' +
      '</tr>';

    cardsHtml +=
      '<div class="card mb-2">' +
        '<div class="card-body py-2 px-3">' +
          '<div class="d-flex justify-content-between align-items-start">' +
            '<div><div class="fw-semibold">' + escapeHtml(p.name) + '</div><div class="small text-muted">' + escapeHtml(p.sku) + ' &bull; ' + escapeHtml(p.category) + '</div></div>' +
            renderStatusBadge(qty, level) +
          '</div>' +
          '<div class="d-flex justify-content-between align-items-center mt-2">' +
            '<div>Qty: <strong>' + qty + '</strong> <span class="text-muted small">(Reorder: ' + levelDisplay + ')</span></div>' +
            '<div>' + actionBtns + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  if (count === 0) {
    const emptyMsg = query
      ? 'No products match "' + escapeHtml(stockSearchText) + '".'
      : 'No products match this status filter.';
    tableHtml = '<tr><td colspan="6" class="text-center text-muted py-4">' + emptyMsg + '</td></tr>';
    cardsHtml = '<div class="alert alert-light border text-center text-muted">' + emptyMsg + '</div>';
  }

  tbody.innerHTML = tableHtml;
  mobileCards.innerHTML = cardsHtml;
}

function selectStockStore(storeId) {
  selectedStockStore = storeId;
  renderStoreStock();
}

// Receive Stock modal handlers
function openReceiveModal(storeId, sku) {
  const state = loadState();
  const prod = getProductBySku(state.products, sku);
  const storeName = getStoreName(state.stores, storeId);

  document.getElementById("receiveStoreId").value = storeId;
  document.getElementById("receiveSku").value = sku;
  document.getElementById("receiveModalLabel").textContent = "Receive Stock - " + (prod ? prod.name : sku);
  document.getElementById("receiveStoreInfo").textContent = "Store: " + storeName;
  document.getElementById("receiveQtyInput").value = "";
  document.getElementById("receiveError").textContent = "";

  const modalEl = document.getElementById("receiveModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  modal.show();
}

function submitReceiveStock(e) {
  e.preventDefault();
  const storeId = document.getElementById("receiveStoreId").value;
  const sku = document.getElementById("receiveSku").value;
  const qty = document.getElementById("receiveQtyInput").value;
  const errEl = document.getElementById("receiveError");

  const res = receiveStock(storeId, sku, qty);
  if (!res.ok) {
    errEl.textContent = res.error;
    return;
  }

  errEl.textContent = "";
  const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById("receiveModal"));
  modal.hide();
  showToast(res.message, "success");
  renderActiveScreen();
}

/* ===========================
   S3: CHECKOUT (STORE MANAGER)
   =========================== */
function renderCheckout() {
  const state = loadState();
  const session = getSession();
  const storeId = session.storeId;
  const storeName = getStoreName(state.stores, storeId);

  document.getElementById("checkoutStoreTitle").textContent = "Billing Counter - " + storeName;

  const listEl = document.getElementById("checkoutProductList");
  const query = checkoutSearchText.trim().toLowerCase();
  let listHtml = "";
  let visibleCount = 0;

  for (let i = 0; i < state.products.length; i++) {
    const p = state.products[i];
    if (query) {
      const hay = (p.name + " " + p.sku).toLowerCase();
      if (hay.indexOf(query) === -1) continue;
    }

    visibleCount++;
    const qtyLeft = (state.stock[storeId] && state.stock[storeId][p.sku]) || 0;
    const level = (state.levels[storeId] && state.levels[storeId][p.sku] !== undefined)
      ? state.levels[storeId][p.sku]
      : null;

    listHtml +=
      '<div class="d-flex justify-content-between align-items-center p-2 border-bottom">' +
        '<div>' +
          '<div class="fw-medium">' + escapeHtml(p.name) + '</div>' +
          '<div class="small text-muted">' + escapeHtml(p.sku) + ' &bull; Stock left: <strong>' + qtyLeft + '</strong> ' + renderStatusBadge(qtyLeft, level) + '</div>' +
        '</div>' +
        '<button class="btn btn-sm btn-is-primary" ' + (qtyLeft <= 0 ? 'disabled' : '') + ' onclick="addToCart(\'' + p.sku + '\')">+ Add</button>' +
      '</div>';
  }

  if (visibleCount === 0) {
    listHtml = '<div class="p-3 text-center text-muted">No products match "' + escapeHtml(checkoutSearchText) + '".</div>';
  }
  listEl.innerHTML = listHtml;

  // Render Cart
  const cartEl = document.getElementById("checkoutCartList");
  const errBox = document.getElementById("checkoutErrorBox");
  const lastSaleBox = document.getElementById("lastSaleSummary");
  const completeBtn = document.getElementById("completeSaleBtn");

  if (lastSaleMessage) {
    lastSaleBox.textContent = lastSaleMessage;
    lastSaleBox.classList.remove("d-none");
  } else {
    lastSaleBox.classList.add("d-none");
  }

  if (cart.length === 0) {
    cartEl.innerHTML = '<div class="text-muted text-center py-4">Search a product to start a sale.</div>';
    completeBtn.disabled = true;
    errBox.classList.add("d-none");
    return;
  }

  completeBtn.disabled = false;
  let cartHtml = "";
  for (let i = 0; i < cart.length; i++) {
    const item = cart[i];
    const prod = getProductBySku(state.products, item.sku);
    const prodName = prod ? prod.name : item.sku;
    const available = (state.stock[storeId] && state.stock[storeId][item.sku]) || 0;
    const isShort = item.qty > available || available === 0 || cartErrorSku === item.sku;

    cartHtml +=
      '<div class="p-2 mb-2 border-bottom ' + (isShort ? 'cart-line-error' : '') + '">' +
        '<div class="d-flex justify-content-between align-items-center mb-2">' +
          '<div>' +
            '<div class="fw-semibold">' + escapeHtml(prodName) + '</div>' +
            '<div class="small ' + (isShort ? 'text-danger fw-semibold' : 'text-muted') + '">' + available + ' left at ' + escapeHtml(storeName) + '</div>' +
          '</div>' +
          '<button class="btn btn-sm btn-outline-danger" aria-label="Remove ' + escapeHtml(prodName) + '" onclick="removeFromCart(\'' + item.sku + '\')">&times;</button>' +
        '</div>' +
        '<div class="d-flex align-items-center gap-2">' +
          '<button class="btn btn-outline-secondary qty-btn" aria-label="Decrease quantity of ' + escapeHtml(prodName) + '" onclick="changeCartQty(\'' + item.sku + '\', ' + (item.qty - 1) + ')">-</button>' +
          '<input type="number" class="form-control qty-input" min="1" max="' + Math.max(1, available) + '" aria-label="Quantity of ' + escapeHtml(prodName) + ' (' + available + ' left)" value="' + item.qty + '" onchange="changeCartQty(\'' + item.sku + '\', this.value)">' +
          '<button class="btn btn-outline-secondary qty-btn" aria-label="Increase quantity of ' + escapeHtml(prodName) + '" onclick="changeCartQty(\'' + item.sku + '\', ' + (item.qty + 1) + ')">+</button>' +
        '</div>' +
      '</div>';
  }
  cartEl.innerHTML = cartHtml;
}

function addToCart(sku) {
  const state = loadState();
  const session = getSession();
  const available = (state.stock[session.storeId] && state.stock[session.storeId][sku]) || 0;
  const storeName = getStoreName(state.stores, session.storeId);

  if (available <= 0) {
    showCheckoutError("Only 0 left at " + storeName + ". Request a transfer instead.");
    return;
  }

  for (let i = 0; i < cart.length; i++) {
    if (cart[i].sku === sku) {
      changeCartQty(sku, cart[i].qty + 1);
      return;
    }
  }

  cart.push({ sku: sku, qty: 1 });
  cartErrorSku = null;
  hideCheckoutError();
  renderCheckout();
}

function changeCartQty(sku, rawVal) {
  const state = loadState();
  const session = getSession();
  const available = (state.stock[session.storeId] && state.stock[session.storeId][sku]) || 0;
  const storeName = getStoreName(state.stores, session.storeId);
  let newQty = parseInt(rawVal, 10);

  if (isNaN(newQty) || newQty < 1) {
    newQty = 1;
  }

  if (newQty > available) {
    newQty = available > 0 ? available : 1;
    cartErrorSku = sku;
    showCheckoutError("Only " + available + " left at " + storeName + ". Reduce the quantity or request a transfer.");
  } else {
    cartErrorSku = null;
    hideCheckoutError();
  }

  for (let i = 0; i < cart.length; i++) {
    if (cart[i].sku === sku) {
      cart[i].qty = newQty;
      break;
    }
  }
  renderCheckout();
}

function removeFromCart(sku) {
  cart = cart.filter(function (line) { return line.sku !== sku; });
  cartErrorSku = null;
  hideCheckoutError();
  renderCheckout();
}

function showCheckoutError(msg) {
  const errBox = document.getElementById("checkoutErrorBox");
  errBox.textContent = msg;
  errBox.classList.remove("d-none");
}

function hideCheckoutError() {
  const errBox = document.getElementById("checkoutErrorBox");
  errBox.classList.add("d-none");
}

function handleCompleteSale() {
  const session = getSession();
  const res = checkout(session.storeId, cart);

  if (!res.ok) {
    cartErrorSku = res.shortSku || null;
    showCheckoutError(res.error);
    renderCheckout();
    return;
  }

  lastSaleMessage = "Last sale (" + res.ref + "): " + res.totalItems + " item(s) billed successfully.";
  cart = [];
  cartErrorSku = null;
  hideCheckoutError();
  showToast("Sale completed. " + res.totalItems + " item(s).", "success");
  renderCheckout();
}

/* ===========================
   S4: TRANSFERS
   =========================== */
function renderTransfers() {
  const state = loadState();
  const session = getSession();

  // Populate dropdowns if empty
  const prodSel = document.getElementById("transferProduct");
  const fromSel = document.getElementById("transferFrom");
  const toSel = document.getElementById("transferTo");

  const prevProd = prodSel.value;
  prodSel.innerHTML = "";
  for (let i = 0; i < state.products.length; i++) {
    const p = state.products[i];
    const opt = document.createElement("option");
    opt.value = p.sku;
    opt.textContent = p.name + " (" + p.sku + ")";
    prodSel.appendChild(opt);
  }
  if (prevProd) prodSel.value = prevProd;

  if (fromSel.options.length === 0) {
    for (let i = 0; i < state.stores.length; i++) {
      const s = state.stores[i];
      const o1 = document.createElement("option");
      o1.value = s.id;
      o1.textContent = s.name;
      fromSel.appendChild(o1);

      const o2 = document.createElement("option");
      o2.value = s.id;
      o2.textContent = s.name;
      toSel.appendChild(o2);
    }
    fromSel.value = "BANR";
    toSel.value = "KOTH";
  }

  // If Store Manager, default "To store" to their own store
  if (session.role === "manager") {
    toSel.value = session.storeId;
    if (fromSel.value === session.storeId) {
      fromSel.value = session.storeId === "BANR" ? "KOTH" : "BANR";
    }
  }

  updateTransferHelper();

  // Render Transfers list (Pending pinned on top)
  const listEl = document.getElementById("transfersList");
  if (state.transfers.length === 0) {
    listEl.innerHTML = '<div class="alert alert-light border text-center text-muted">No transfer requests yet.</div>';
    return;
  }

  const sorted = state.transfers.slice().sort(function (a, b) {
    if (a.status === "Pending" && b.status !== "Pending") return -1;
    if (a.status !== "Pending" && b.status === "Pending") return 1;
    return b.requestedAt.localeCompare(a.requestedAt);
  });

  let html = "";
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    const prod = getProductBySku(state.products, t.sku);
    const fromName = getStoreName(state.stores, t.from);
    const toName = getStoreName(state.stores, t.to);

    const badgeCls = t.status === "Approved" ? "status-ok"
      : t.status === "Rejected" ? "status-out"
      : "status-low";

    const buyerButtons = (session.role === "buyer" && t.status === "Pending")
      ? '<div class="mt-2 d-flex gap-2">' +
          '<button class="btn btn-sm btn-success" onclick="handleDecideTransfer(\'' + t.id + '\', true)">Approve</button>' +
          '<button class="btn btn-sm btn-outline-danger" onclick="handleDecideTransfer(\'' + t.id + '\', false)">Reject</button>' +
        '</div>'
      : '';

    html +=
      '<div class="card mb-2">' +
        '<div class="card-body py-2 px-3">' +
          '<div class="d-flex justify-content-between align-items-start gap-2">' +
            '<div>' +
              '<div class="fw-semibold">' + escapeHtml(t.id) + ': ' + t.qty + ' &times; ' + escapeHtml(prod ? prod.name : t.sku) + '</div>' +
              '<div class="small text-muted">From <strong>' + escapeHtml(fromName) + '</strong> &rarr; To <strong>' + escapeHtml(toName) + '</strong></div>' +
              '<div class="small text-muted">Requested: ' + new Date(t.requestedAt).toLocaleString() + '</div>' +
            '</div>' +
            '<span class="status-badge ' + badgeCls + '">' + escapeHtml(t.status) + '</span>' +
          '</div>' +
          buyerButtons +
        '</div>' +
      '</div>';
  }
  listEl.innerHTML = html;
}

function updateTransferHelper() {
  const state = loadState();
  const sku = document.getElementById("transferProduct").value;
  const fromId = document.getElementById("transferFrom").value;
  const helper = document.getElementById("transferAvailableHelper");
  if (!sku || !fromId) return;
  const avail = (state.stock[fromId] && state.stock[fromId][sku]) || 0;
  helper.textContent = "Available at " + getStoreName(state.stores, fromId) + ": " + avail;
}

function submitTransferRequest(e) {
  e.preventDefault();
  const sku = document.getElementById("transferProduct").value;
  const fromStore = document.getElementById("transferFrom").value;
  const toStore = document.getElementById("transferTo").value;
  const qty = document.getElementById("transferQty").value;
  const errEl = document.getElementById("transferFormError");

  const res = requestTransfer(sku, fromStore, toStore, qty);
  if (!res.ok) {
    errEl.textContent = res.error;
    return;
  }

  errEl.textContent = "";
  document.getElementById("transferQty").value = "";
  showToast(res.message, "success");
  renderTransfers();
}

function handleDecideTransfer(id, approve) {
  const res = decideTransfer(id, approve);
  if (!res.ok) {
    showToast(res.error, "danger");
    return;
  }
  showToast(res.message, approve ? "success" : "warning");
  renderTransfers();
}

/* ===========================
   S5: PRODUCTS & REORDER LEVELS (BUYER)
   =========================== */
function renderProductsScreen() {
  const state = loadState();
  const tbody = document.getElementById("productsLevelsBody");

  if (state.products.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Add your first product.</td></tr>';
    return;
  }

  let html = "";
  for (let i = 0; i < state.products.length; i++) {
    const p = state.products[i];
    const kLvl = (state.levels.KOTH && state.levels.KOTH[p.sku] !== undefined) ? state.levels.KOTH[p.sku] : "";
    const bLvl = (state.levels.BANR && state.levels.BANR[p.sku] !== undefined) ? state.levels.BANR[p.sku] : "";
    const hLvl = (state.levels.HADP && state.levels.HADP[p.sku] !== undefined) ? state.levels.HADP[p.sku] : "";

    html +=
      '<tr>' +
        '<td><div class="fw-medium">' + escapeHtml(p.name) + '</div><div class="small text-muted">' + escapeHtml(p.sku) + ' &bull; ' + escapeHtml(p.category) + '</div></td>' +
        '<td><input type="number" min="0" class="form-control form-control-sm" id="lvl-KOTH-' + p.sku + '" value="' + kLvl + '" placeholder="Not set"></td>' +
        '<td><input type="number" min="0" class="form-control form-control-sm" id="lvl-BANR-' + p.sku + '" value="' + bLvl + '" placeholder="Not set"></td>' +
        '<td><input type="number" min="0" class="form-control form-control-sm" id="lvl-HADP-' + p.sku + '" value="' + hLvl + '" placeholder="Not set"></td>' +
        '<td class="text-end"><button class="btn btn-sm btn-is-primary" onclick="saveRowLevels(\'' + p.sku + '\')">Save</button></td>' +
      '</tr>';
  }
  tbody.innerHTML = html;
}

function saveRowLevels(sku) {
  const levelsObj = {
    KOTH: document.getElementById("lvl-KOTH-" + sku).value,
    BANR: document.getElementById("lvl-BANR-" + sku).value,
    HADP: document.getElementById("lvl-HADP-" + sku).value
  };
  const res = updateReorderLevels(sku, levelsObj);
  if (!res.ok) {
    showToast(res.error, "danger");
    return;
  }
  showToast(res.message, "success");
  renderProductsScreen();
}

function submitAddProduct(e) {
  e.preventDefault();
  const sku = document.getElementById("newProdSku").value;
  const name = document.getElementById("newProdName").value;
  const cat = document.getElementById("newProdCat").value;
  const unit = document.getElementById("newProdUnit").value;
  const levelsObj = {
    KOTH: document.getElementById("newProdLvlKoth").value,
    BANR: document.getElementById("newProdLvlBanr").value,
    HADP: document.getElementById("newProdLvlHadp").value
  };
  const errEl = document.getElementById("addProductError");

  const res = addProduct(sku, name, cat, unit, levelsObj);
  if (!res.ok) {
    errEl.textContent = res.error;
    return;
  }

  errEl.textContent = "";
  e.target.reset();
  showToast(res.message, "success");
  renderProductsScreen();
}

/* ===========================
   S6: ACTIVITY LOG
   =========================== */
function renderActivityLog() {
  const state = loadState();
  const tbody = document.getElementById("activityLogBody");

  const filtered = state.movements.slice().reverse().filter(function (m) {
    if (logStoreFilter !== "ALL" && m.storeId !== logStoreFilter) return false;
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No stock changes for this filter yet.</td></tr>';
    return;
  }

  let html = "";
  for (let i = 0; i < filtered.length; i++) {
    const m = filtered[i];
    const prod = getProductBySku(state.products, m.sku);
    const storeName = getStoreName(state.stores, m.storeId);
    const deltaText = m.delta >= 0 ? "+" + m.delta : String(m.delta);
    const deltaCls = m.delta < 0 ? "text-danger fw-semibold" : "text-success fw-semibold";

    html +=
      '<tr>' +
        '<td class="small text-muted">' + new Date(m.time).toLocaleString() + '</td>' +
        '<td><span class="badge text-bg-light border">' + escapeHtml(m.type) + '</span></td>' +
        '<td>' + escapeHtml(storeName) + '</td>' +
        '<td>' + escapeHtml(prod ? prod.name : m.sku) + '</td>' +
        '<td class="num-col ' + deltaCls + '">' + deltaText + '</td>' +
        '<td class="small">' + escapeHtml(m.role) + '</td>' +
      '</tr>';
  }
  tbody.innerHTML = html;

  // Show audit verification badge
  const check = verifyLogMatchesStock();
  const auditEl = document.getElementById("logAuditStatus");
  if (check.ok) {
    auditEl.className = "badge bg-success-subtle text-success border border-success";
    auditEl.textContent = "Audit OK: Log matches stock";
  } else {
    auditEl.className = "badge bg-danger-subtle text-danger border border-danger";
    auditEl.textContent = "Mismatch: " + check.mismatch;
  }
}

/* ===========================
   CSV EXPORT (UTF-8 BOM)
   =========================== */
function exportStockMatrixCSV() {
  const state = loadState();
  const rows = [["SKU", "Product", "Category", "Kothrud", "Baner", "Hadapsar", "Total", "Alert Status"]];

  for (let i = 0; i < state.products.length; i++) {
    const p = state.products[i];
    const kQty = (state.stock.KOTH && state.stock.KOTH[p.sku]) || 0;
    const bQty = (state.stock.BANR && state.stock.BANR[p.sku]) || 0;
    const hQty = (state.stock.HADP && state.stock.HADP[p.sku]) || 0;

    const kSt = statusOf(kQty, state.levels.KOTH ? state.levels.KOTH[p.sku] : null);
    const bSt = statusOf(bQty, state.levels.BANR ? state.levels.BANR[p.sku] : null);
    const hSt = statusOf(hQty, state.levels.HADP ? state.levels.HADP[p.sku] : null);

    if (dashboardMatrixFilter === "LOW") {
      if (kSt !== "Low" && bSt !== "Low" && hSt !== "Low" && kSt !== "Out" && bSt !== "Out" && hSt !== "Out") continue;
    } else if (dashboardMatrixFilter === "OUT") {
      if (kSt !== "Out" && bSt !== "Out" && hSt !== "Out") continue;
    }

    const overall = (kSt === "Out" || bSt === "Out" || hSt === "Out") ? "Out"
      : (kSt === "Low" || bSt === "Low" || hSt === "Low") ? "Low" : "OK";

    rows.push([p.sku, p.name, p.category, kQty, bQty, hQty, kQty + bQty + hQty, overall]);
  }

  const csvLines = rows.map(function (r) {
    return r.map(function (cell) {
      const s = String(cell).replace(/"/g, '""');
      return '"' + s + '"';
    }).join(",");
  });

  // Add UTF-8 BOM so Excel opens cleanly
  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "inventorysync-stock-report.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("CSV exported successfully.", "success");
}

/* ===========================
   APP INITIALIZATION
   =========================== */
async function initApp() {
  await seedIfNeeded(false);

  if (storageBlocked) {
    document.getElementById("storageErrorBanner").classList.remove("d-none");
  }

  // Default S2 tab to current session store
  selectedStockStore = getSession().storeId || "KOTH";

  // Bind Role & Store Switcher
  document.getElementById("roleSelect").addEventListener("change", function (e) {
    const s = getSession();
    s.role = e.target.value;
    setSession(s);
    cart = [];
    switchScreen(activeScreen);
  });

  document.getElementById("storeSelect").addEventListener("change", function (e) {
    const s = getSession();
    s.storeId = e.target.value;
    setSession(s);
    selectedStockStore = s.storeId;
    cart = [];
    renderActiveScreen();
  });

  // Bind Nav Links
  const navLinks = document.querySelectorAll("[data-screen]");
  for (let i = 0; i < navLinks.length; i++) {
    navLinks[i].addEventListener("click", function (e) {
      e.preventDefault();
      switchScreen(this.getAttribute("data-screen"));
    });
  }

  // Bind Dashboard filters
  document.getElementById("dashboardMatrixFilter").addEventListener("change", function (e) {
    dashboardMatrixFilter = e.target.value;
    renderDashboard();
  });

  // Bind S2 Search & Filter
  document.getElementById("stockSearchInput").addEventListener("input", function (e) {
    stockSearchText = e.target.value;
    renderStoreStock();
  });
  document.getElementById("stockStatusFilter").addEventListener("change", function (e) {
    stockStatusFilter = e.target.value;
    renderStoreStock();
  });

  // Bind S3 Checkout Search + Enter key shortcut
  const checkoutSearch = document.getElementById("checkoutSearchInput");
  checkoutSearch.addEventListener("input", function (e) {
    checkoutSearchText = e.target.value;
    renderCheckout();
  });
  checkoutSearch.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      const firstBtn = document.querySelector("#checkoutProductList button:not([disabled])");
      if (firstBtn) firstBtn.click();
    }
  });
  document.getElementById("completeSaleBtn").addEventListener("click", handleCompleteSale);

  // Bind Forms
  document.getElementById("receiveForm").addEventListener("submit", submitReceiveStock);
  document.getElementById("transferForm").addEventListener("submit", submitTransferRequest);
  document.getElementById("transferProduct").addEventListener("change", updateTransferHelper);
  document.getElementById("transferFrom").addEventListener("change", updateTransferHelper);
  document.getElementById("addProductForm").addEventListener("submit", submitAddProduct);

  // Bind S6 Log Filter
  document.getElementById("logStoreFilter").addEventListener("change", function (e) {
    logStoreFilter = e.target.value;
    renderActivityLog();
  });

  // Bind Reset Demo Data button
  document.getElementById("resetDemoBtn").addEventListener("click", async function () {
    if (!confirm("Reset all stock, transfers, and activity logs back to sample data?")) return;
    await resetDemoData();
    cart = [];
    lastSaleMessage = "";
    showToast("Sample data restored.", "info");
    renderActiveScreen();
  });

  // Cross-tab sync listener
  listenForCrossTabSync(function () {
    renderActiveScreen();
    showToast("Stock updated from another counter.", "info");
  });

  switchScreen("dashboard");
}

document.addEventListener("DOMContentLoaded", initApp);
