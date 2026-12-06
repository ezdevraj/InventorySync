// js/inventory.js - Core business rules (never-negative checkout, transfers, role checks)
// Every stock change passes through applyMovement() so is_stock and is_movements always match.

function getCurrentRole() {
  return getSession().role;
}

function isBuyer() {
  return getCurrentRole() === "buyer";
}

function isManager() {
  return getCurrentRole() === "manager";
}

function getStoreName(stores, storeId) {
  for (let i = 0; i < stores.length; i++) {
    if (stores[i].id === storeId) return stores[i].name;
  }
  return storeId;
}

function getProductBySku(products, sku) {
  for (let i = 0; i < products.length; i++) {
    if (products[i].sku === sku) return products[i];
  }
  return null;
}

// Single source of truth for changing stock and writing a Movement
function applyMovement(stockObj, movementsArr, type, storeId, sku, delta, role, ref) {
  if (!stockObj[storeId]) {
    stockObj[storeId] = {};
  }
  const currentQty = stockObj[storeId][sku] || 0;
  const newQty = currentQty + delta;

  if (newQty < 0) {
    throw new Error("Stock cannot go below 0 for " + sku + " at " + storeId);
  }

  stockObj[storeId][sku] = newQty;

  const nextNum = movementsArr.length + 1;
  const movement = {
    id: "M" + String(nextNum).padStart(4, "0"),
    time: new Date().toISOString(),
    type: type,
    storeId: storeId,
    sku: sku,
    delta: delta,
    role: role,
    ref: ref
  };
  movementsArr.push(movement);
  return movement;
}

// 1. Sequential Checkout (Store Manager only, all-or-nothing, re-reads latest stock right before saving)
function checkout(storeId, cartLines) {
  const session = getSession();
  if (session.role !== "manager") {
    return { ok: false, error: "Only a Store Manager can complete a checkout sale." };
  }
  if (session.storeId !== storeId) {
    return { ok: false, error: "You can only sell stock from your own store." };
  }
  if (!cartLines || cartLines.length === 0) {
    return { ok: false, error: "Your cart is empty. Add a product first." };
  }

  // Always re-read fresh stock from localStorage in case another tab sold the last unit!
  const state = loadState();
  const storeName = getStoreName(state.stores, storeId);

  // Step A: Validate every single line BEFORE changing anything
  for (let i = 0; i < cartLines.length; i++) {
    const line = cartLines[i];
    const qty = Number(line.qty);
    if (!Number.isInteger(qty) || qty <= 0) {
      return { ok: false, error: "Quantity must be a whole number greater than 0." };
    }
    const available = (state.stock[storeId] && state.stock[storeId][line.sku]) || 0;
    const prod = getProductBySku(state.products, line.sku);
    const prodName = prod ? prod.name : line.sku;

    if (qty > available) {
      return {
        ok: false,
        error: "Only " + available + " " + prodName + " left at " + storeName + ". Reduce the quantity or request a transfer.",
        shortSku: line.sku,
        available: available
      };
    }
  }

  // Step B: All lines passed -> apply all movements together
  const saleRef = "S" + String(Date.now()).slice(-5);
  let totalItems = 0;
  for (let i = 0; i < cartLines.length; i++) {
    const line = cartLines[i];
    applyMovement(state.stock, state.movements, "sale", storeId, line.sku, -line.qty, session.role, saleRef);
    totalItems += line.qty;
  }

  writeLocal(STORAGE_KEYS.stock, state.stock);
  writeLocal(STORAGE_KEYS.movements, state.movements);

  return { ok: true, ref: saleRef, totalItems: totalItems };
}

// 2. Receive Stock from Supplier (Store Manager for own store, or Inventory Buyer)
function receiveStock(storeId, sku, qty) {
  const session = getSession();
  const numQty = Number(qty);

  if (session.role === "manager" && session.storeId !== storeId) {
    return { ok: false, error: "Store Managers can only receive stock in their own store." };
  }
  if (!Number.isInteger(numQty) || numQty <= 0) {
    return { ok: false, error: "Enter a whole number greater than 0." };
  }

  const state = loadState();
  const ref = "R" + String(Date.now()).slice(-5);
  applyMovement(state.stock, state.movements, "receive", storeId, sku, numQty, session.role, ref);

  writeLocal(STORAGE_KEYS.stock, state.stock);
  writeLocal(STORAGE_KEYS.movements, state.movements);

  const prod = getProductBySku(state.products, sku);
  const storeName = getStoreName(state.stores, storeId);
  return {
    ok: true,
    message: "Received " + numQty + " " + (prod ? prod.name : sku) + " at " + storeName + "."
  };
}

// 3. Request Stock Transfer (Pending request does not reserve stock)
function requestTransfer(sku, fromStore, toStore, qty) {
  const session = getSession();
  const numQty = Number(qty);

  if (!sku) return { ok: false, error: "Please select a product." };
  if (!fromStore || !toStore) return { ok: false, error: "Please select both stores." };
  if (fromStore === toStore) return { ok: false, error: "From store and To store cannot be the same." };
  if (!Number.isInteger(numQty) || numQty <= 0) {
    return { ok: false, error: "Transfer quantity must be a whole number greater than 0." };
  }

  const state = loadState();
  const fromStock = (state.stock[fromStore] && state.stock[fromStore][sku]) || 0;
  const fromName = getStoreName(state.stores, fromStore);
  const toName = getStoreName(state.stores, toStore);
  const prod = getProductBySku(state.products, sku);

  if (numQty > fromStock) {
    return { ok: false, error: fromName + " only has " + fromStock + " left." };
  }

  const newTransfer = {
    id: "T" + String(state.transfers.length + 1).padStart(4, "0"),
    sku: sku,
    from: fromStore,
    to: toStore,
    qty: numQty,
    status: "Pending",
    requestedAt: new Date().toISOString(),
    decidedAt: null,
    requestedBy: session.role
  };

  state.transfers.push(newTransfer);
  writeLocal(STORAGE_KEYS.transfers, state.transfers);

  return {
    ok: true,
    transfer: newTransfer,
    message: "Request sent: " + numQty + " x " + (prod ? prod.name : sku) + " from " + fromName + " to " + toName + "."
  };
}

// 4. Approve or Reject Transfer (Inventory Buyer ONLY)
function decideTransfer(transferId, approve) {
  const session = getSession();
  if (session.role !== "buyer") {
    return { ok: false, error: "Access denied: only the Inventory Buyer can approve or reject transfers." };
  }

  const state = loadState();
  let transfer = null;
  for (let i = 0; i < state.transfers.length; i++) {
    if (state.transfers[i].id === transferId) {
      transfer = state.transfers[i];
      break;
    }
  }

  if (!transfer) return { ok: false, error: "Transfer not found." };
  if (transfer.status !== "Pending") return { ok: false, error: "This transfer is already " + transfer.status + "." };

  if (!approve) {
    transfer.status = "Rejected";
    transfer.decidedAt = new Date().toISOString();
    writeLocal(STORAGE_KEYS.transfers, state.transfers);
    return { ok: true, message: "Transfer " + transfer.id + " rejected." };
  }

  // Re-check fresh stock in from-store before approving
  const available = (state.stock[transfer.from] && state.stock[transfer.from][transfer.sku]) || 0;
  const fromName = getStoreName(state.stores, transfer.from);
  if (transfer.qty > available) {
    return { ok: false, error: fromName + " now has only " + available + ". Cannot approve." };
  }

  // Write both transfer_out and transfer_in movements together (total chain stock stays unchanged)
  applyMovement(state.stock, state.movements, "transfer_out", transfer.from, transfer.sku, -transfer.qty, session.role, transfer.id);
  applyMovement(state.stock, state.movements, "transfer_in", transfer.to, transfer.sku, transfer.qty, session.role, transfer.id);

  transfer.status = "Approved";
  transfer.decidedAt = new Date().toISOString();

  writeLocal(STORAGE_KEYS.stock, state.stock);
  writeLocal(STORAGE_KEYS.movements, state.movements);
  writeLocal(STORAGE_KEYS.transfers, state.transfers);

  return { ok: true, message: "Transfer approved." };
}

// 5. Update Reorder Levels for one product (Inventory Buyer ONLY)
function updateReorderLevels(sku, levelsByStore) {
  const session = getSession();
  if (session.role !== "buyer") {
    return { ok: false, error: "Access denied: only the Inventory Buyer can edit reorder levels." };
  }

  const state = loadState();
  for (let i = 0; i < state.stores.length; i++) {
    const sid = state.stores[i].id;
    const rawVal = levelsByStore[sid];
    if (!state.levels[sid]) state.levels[sid] = {};

    if (rawVal === "" || rawVal === null || rawVal === undefined) {
      delete state.levels[sid][sku];
    } else {
      const num = Number(rawVal);
      if (!Number.isInteger(num) || num < 0) {
        return { ok: false, error: "Reorder level must be 0 or a positive whole number." };
      }
      state.levels[sid][sku] = num;
    }
  }

  writeLocal(STORAGE_KEYS.levels, state.levels);
  return { ok: true, message: "Reorder levels saved." };
}

// 6. Add a New Product (Inventory Buyer ONLY)
function addProduct(sku, name, category, unit, levelsByStore) {
  const session = getSession();
  if (session.role !== "buyer") {
    return { ok: false, error: "Access denied: only the Inventory Buyer can add products." };
  }

  const cleanSku = String(sku || "").trim().toUpperCase();
  const cleanName = String(name || "").trim();
  const cleanCat = String(category || "").trim() || "General";
  const cleanUnit = String(unit || "").trim() || "pack";

  if (!cleanSku || !cleanName) {
    return { ok: false, error: "SKU and Product Name are required." };
  }

  const state = loadState();
  if (getProductBySku(state.products, cleanSku)) {
    return { ok: false, error: "SKU " + cleanSku + " already exists." };
  }

  // Validate reorder levels first
  for (let i = 0; i < state.stores.length; i++) {
    const sid = state.stores[i].id;
    const val = levelsByStore ? levelsByStore[sid] : "";
    if (val !== "" && val !== null && val !== undefined) {
      const num = Number(val);
      if (!Number.isInteger(num) || num < 0) {
        return { ok: false, error: "Reorder levels cannot be negative." };
      }
    }
  }

  state.products.push({
    sku: cleanSku,
    name: cleanName,
    category: cleanCat,
    unit: cleanUnit
  });

  // Initialize stock = 0 and write opening movement for every store
  for (let i = 0; i < state.stores.length; i++) {
    const sid = state.stores[i].id;
    if (!state.stock[sid]) state.stock[sid] = {};
    state.stock[sid][cleanSku] = 0;
    applyMovement(state.stock, state.movements, "opening", sid, cleanSku, 0, session.role, "NEW_SKU");

    if (!state.levels[sid]) state.levels[sid] = {};
    const val = levelsByStore ? levelsByStore[sid] : "";
    if (val !== "" && val !== null && val !== undefined) {
      state.levels[sid][cleanSku] = Number(val);
    }
  }

  writeLocal(STORAGE_KEYS.products, state.products);
  writeLocal(STORAGE_KEYS.stock, state.stock);
  writeLocal(STORAGE_KEYS.levels, state.levels);
  writeLocal(STORAGE_KEYS.movements, state.movements);

  return { ok: true, message: "Product " + cleanName + " added across all stores." };
}

// 7. Audit check: rebuild stock from activity log and verify it equals is_stock
function verifyLogMatchesStock() {
  const state = loadState();
  const rebuilt = {};

  for (let i = 0; i < state.movements.length; i++) {
    const m = state.movements[i];
    if (!rebuilt[m.storeId]) rebuilt[m.storeId] = {};
    rebuilt[m.storeId][m.sku] = (rebuilt[m.storeId][m.sku] || 0) + m.delta;
  }

  for (let i = 0; i < state.stores.length; i++) {
    const sid = state.stores[i].id;
    for (let j = 0; j < state.products.length; j++) {
      const sku = state.products[j].sku;
      const expected = (state.stock[sid] && state.stock[sid][sku]) || 0;
      const actual = (rebuilt[sid] && rebuilt[sid][sku]) || 0;
      if (expected !== actual) {
        return { ok: false, mismatch: sid + "/" + sku + ": stock=" + expected + ", log=" + actual };
      }
    }
  }
  return { ok: true };
}