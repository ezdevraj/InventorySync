// js/alerts.js - Pure helper functions for stock status, alerts, and KPIs

// PRD rule: qty === 0 -> "Out"; else if no level -> "Not set"; else if qty <= level -> "Low"; else "OK"
function statusOf(qty, reorderLevel) {
  if (qty <= 0) {
    return "Out";
  }
  if (reorderLevel === undefined || reorderLevel === null || reorderLevel === "") {
    return "Not set";
  }
  if (qty <= Number(reorderLevel)) {
    return "Low";
  }
  return "OK";
}

// Return CSS class for each status badge
function badgeClassOf(status) {
  if (status === "Out") return "status-out";
  if (status === "Low") return "status-low";
  if (status === "OK") return "status-ok";
  return "status-notset";
}

// Return HTML string for an accessible status badge
function renderStatusBadge(qty, reorderLevel) {
  const st = statusOf(qty, reorderLevel);
  return '<span class="status-badge ' + badgeClassOf(st) + '">' + st + '</span>';
}

// Return all Low and Out alerts across all stores (sorted: Out first, then lowest qty)
function getLowStockAlerts(stores, products, stock, levels) {
  const alerts = [];

  for (let i = 0; i < stores.length; i++) {
    const store = stores[i];
    for (let j = 0; j < products.length; j++) {
      const product = products[j];
      const qty = (stock[store.id] && stock[store.id][product.sku] !== undefined)
        ? stock[store.id][product.sku]
        : 0;
      const level = (levels[store.id] && levels[store.id][product.sku] !== undefined)
        ? levels[store.id][product.sku]
        : null;

      const st = statusOf(qty, level);
      if (st === "Out" || st === "Low") {
        alerts.push({
          storeId: store.id,
          storeName: store.name,
          sku: product.sku,
          productName: product.name,
          unit: product.unit,
          qty: qty,
          reorderLevel: level,
          status: st
        });
      }
    }
  }

  // Sort Out first, then by lowest quantity
  alerts.sort(function (a, b) {
    if (a.status === "Out" && b.status !== "Out") return -1;
    if (a.status !== "Out" && b.status === "Out") return 1;
    return a.qty - b.qty;
  });

  return alerts;
}

// Compute total stock of one SKU across all stores
function getTotalStockForSku(sku, stores, stock) {
  let total = 0;
  for (let i = 0; i < stores.length; i++) {
    const sid = stores[i].id;
    total += (stock[sid] && stock[sid][sku]) ? stock[sid][sku] : 0;
  }
  return total;
}

// Count distinct sales today (by sale ref) across all stores or a specific store
function getSalesTodayCount(movements, storeId) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const saleRefs = {};

  for (let i = 0; i < movements.length; i++) {
    const m = movements[i];
    if (m.type === "sale" && m.time && m.time.slice(0, 10) === todayStr) {
      if (!storeId || m.storeId === storeId) {
        saleRefs[m.ref || m.id] = true;
      }
    }
  }
  return Object.keys(saleRefs).length;
}