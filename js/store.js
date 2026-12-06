// js/store.js - Handles localStorage, sessionStorage, seeding, and cross-tab sync
// Beginner-friendly plain JS (no complex frameworks)

const STORAGE_KEYS = {
  stores: "is_stores",
  products: "is_products",
  stock: "is_stock",
  levels: "is_levels",
  transfers: "is_transfers",
  movements: "is_movements",
  seeded: "is_seeded",
  session: "is_session"
};

// Hardcoded fallback copy of sample-data.json (used if opened via file:// or fetch fails)
const FALLBACK_SAMPLE_DATA = {"stores": [{"id": "KOTH", "name": "Kothrud"}, {"id": "BANR", "name": "Baner"}, {"id": "HADP", "name": "Hadapsar"}], "products": [{"sku": "DAI-BUT-500", "name": "Butter 500 g", "category": "Dairy", "unit": "pack"}, {"sku": "GRN-BAS-5K", "name": "Basmati rice 5 kg", "category": "Grains", "unit": "bag"}, {"sku": "DAI-MLK-1L", "name": "Toned Milk 1 L", "category": "Dairy", "unit": "pack"}, {"sku": "DAI-CRD-500", "name": "Curd 500 g", "category": "Dairy", "unit": "cup"}, {"sku": "DAI-PNR-200", "name": "Paneer 200 g", "category": "Dairy", "unit": "pack"}, {"sku": "GRN-ATA-5K", "name": "Whole Wheat Atta 5 kg", "category": "Grains", "unit": "bag"}, {"sku": "GRN-TOR-1K", "name": "Toor Dal 1 kg", "category": "Grains", "unit": "pack"}, {"sku": "GRN-MNG-1K", "name": "Moong Dal 1 kg", "category": "Grains", "unit": "pack"}, {"sku": "GRN-POH-500", "name": "Thick Poha 500 g", "category": "Grains", "unit": "pack"}, {"sku": "OIL-SUN-1L", "name": "Sunflower Oil 1 L", "category": "Oil & Ghee", "unit": "pouch"}, {"sku": "OIL-GHE-500", "name": "Cow Ghee 500 ml", "category": "Oil & Ghee", "unit": "jar"}, {"sku": "OIL-MST-1L", "name": "Mustard Oil 1 L", "category": "Oil & Ghee", "unit": "bottle"}, {"sku": "SPC-TRM-200", "name": "Turmeric Powder 200 g", "category": "Spices", "unit": "pack"}, {"sku": "SPC-CHL-200", "name": "Red Chilli Powder 200 g", "category": "Spices", "unit": "pack"}, {"sku": "SPC-SLT-1K", "name": "Iodised Salt 1 kg", "category": "Spices", "unit": "pack"}, {"sku": "SPC-SGR-1K", "name": "Refined Sugar 1 kg", "category": "Spices", "unit": "pack"}, {"sku": "BEV-TEA-500", "name": "Assam Tea 500 g", "category": "Beverages", "unit": "pack"}, {"sku": "BEV-COF-100", "name": "Instant Coffee 100 g", "category": "Beverages", "unit": "jar"}, {"sku": "SNK-BSC-200", "name": "Marie Biscuits 200 g", "category": "Snacks", "unit": "pack"}, {"sku": "SNK-NDL-280", "name": "Instant Noodles 4-pack", "category": "Snacks", "unit": "pack"}, {"sku": "SNK-CHP-50", "name": "Potato Chips 50 g", "category": "Snacks", "unit": "pack"}, {"sku": "HOM-DET-1K", "name": "Detergent Powder 1 kg", "category": "Household", "unit": "pack"}, {"sku": "HOM-DSH-500", "name": "Dishwash Gel 500 ml", "category": "Household", "unit": "bottle"}, {"sku": "PER-SOP-4P", "name": "Bath Soap 4-pack", "category": "Personal Care", "unit": "pack"}, {"sku": "PER-PST-200", "name": "Toothpaste 200 g", "category": "Personal Care", "unit": "tube"}], "stock": {"KOTH": {"DAI-BUT-500": 2, "GRN-BAS-5K": 14, "DAI-MLK-1L": 25, "DAI-CRD-500": 8, "DAI-PNR-200": 12, "GRN-ATA-5K": 18, "GRN-TOR-1K": 22, "GRN-MNG-1K": 15, "GRN-POH-500": 20, "OIL-SUN-1L": 4, "OIL-GHE-500": 11, "OIL-MST-1L": 14, "SPC-TRM-200": 30, "SPC-CHL-200": 24, "SPC-SLT-1K": 45, "SPC-SGR-1K": 32, "BEV-TEA-500": 19, "BEV-COF-100": 9, "SNK-BSC-200": 28, "SNK-NDL-280": 35, "SNK-CHP-50": 22, "HOM-DET-1K": 16, "HOM-DSH-500": 13, "PER-SOP-4P": 21, "PER-PST-200": 17}, "BANR": {"DAI-BUT-500": 40, "GRN-BAS-5K": 3, "DAI-MLK-1L": 30, "DAI-CRD-500": 15, "DAI-PNR-200": 16, "GRN-ATA-5K": 24, "GRN-TOR-1K": 28, "GRN-MNG-1K": 19, "GRN-POH-500": 25, "OIL-SUN-1L": 26, "OIL-GHE-500": 15, "OIL-MST-1L": 18, "SPC-TRM-200": 22, "SPC-CHL-200": 20, "SPC-SLT-1K": 50, "SPC-SGR-1K": 38, "BEV-TEA-500": 6, "BEV-COF-100": 14, "SNK-BSC-200": 34, "SNK-NDL-280": 42, "SNK-CHP-50": 30, "HOM-DET-1K": 20, "HOM-DSH-500": 18, "PER-SOP-4P": 25, "PER-PST-200": 23}, "HADP": {"DAI-BUT-500": 12, "GRN-BAS-5K": 9, "DAI-MLK-1L": 18, "DAI-CRD-500": 0, "DAI-PNR-200": 10, "GRN-ATA-5K": 15, "GRN-TOR-1K": 16, "GRN-MNG-1K": 12, "GRN-POH-500": 14, "OIL-SUN-1L": 19, "OIL-GHE-500": 8, "OIL-MST-1L": 11, "SPC-TRM-200": 26, "SPC-CHL-200": 18, "SPC-SLT-1K": 36, "SPC-SGR-1K": 27, "BEV-TEA-500": 15, "BEV-COF-100": 12, "SNK-BSC-200": 24, "SNK-NDL-280": 29, "SNK-CHP-50": 18, "HOM-DET-1K": 14, "HOM-DSH-500": 10, "PER-SOP-4P": 19, "PER-PST-200": 15}}, "levels": {"KOTH": {"DAI-BUT-500": 10, "GRN-BAS-5K": 5, "DAI-MLK-1L": 10, "DAI-CRD-500": 5, "DAI-PNR-200": 6, "GRN-ATA-5K": 8, "GRN-TOR-1K": 8, "GRN-MNG-1K": 6, "GRN-POH-500": 8, "OIL-SUN-1L": 8, "OIL-GHE-500": 5, "OIL-MST-1L": 5, "SPC-TRM-200": 10, "SPC-CHL-200": 10, "SPC-SLT-1K": 15, "SPC-SGR-1K": 10, "BEV-TEA-500": 8, "BEV-COF-100": 5, "SNK-BSC-200": 10, "SNK-NDL-280": 10, "SNK-CHP-50": 10, "HOM-DET-1K": 6, "HOM-DSH-500": 6, "PER-SOP-4P": 8, "PER-PST-200": 8}, "BANR": {"DAI-BUT-500": 10, "GRN-BAS-5K": 5, "DAI-MLK-1L": 10, "DAI-CRD-500": 6, "DAI-PNR-200": 6, "GRN-ATA-5K": 8, "GRN-TOR-1K": 8, "GRN-MNG-1K": 6, "GRN-POH-500": 8, "OIL-SUN-1L": 8, "OIL-GHE-500": 5, "OIL-MST-1L": 5, "SPC-TRM-200": 10, "SPC-CHL-200": 10, "SPC-SLT-1K": 15, "SPC-SGR-1K": 10, "BEV-TEA-500": 10, "BEV-COF-100": 5, "SNK-BSC-200": 10, "SNK-NDL-280": 10, "SNK-CHP-50": 10, "HOM-DET-1K": 6, "HOM-DSH-500": 6, "PER-SOP-4P": 8, "PER-PST-200": 8}, "HADP": {"DAI-BUT-500": 8, "GRN-BAS-5K": 5, "DAI-MLK-1L": 8, "DAI-CRD-500": 5, "DAI-PNR-200": 5, "GRN-ATA-5K": 6, "GRN-TOR-1K": 6, "GRN-MNG-1K": 5, "GRN-POH-500": 6, "OIL-SUN-1L": 6, "OIL-GHE-500": 4, "OIL-MST-1L": 4, "SPC-TRM-200": 8, "SPC-CHL-200": 8, "SPC-SLT-1K": 12, "SPC-SGR-1K": 8, "BEV-TEA-500": 6, "BEV-COF-100": 4, "SNK-BSC-200": 8, "SNK-NDL-280": 8, "HOM-DET-1K": 5, "HOM-DSH-500": 5, "PER-SOP-4P": 6, "PER-PST-200": 6}}, "transfers": []};

let storageBlocked = false;

// Read a JSON key safely from localStorage
function readLocal(key, defaultValue) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return JSON.parse(raw);
  } catch (err) {
    storageBlocked = true;
    console.warn("Could not read localStorage key:", key, err);
    return defaultValue;
  }
}

// Write a JSON key safely to localStorage
function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    storageBlocked = true;
    console.warn("Could not write localStorage key:", key, err);
    return false;
  }
}

// Per-tab session (kept in sessionStorage so Tab 1 can be Baner and Tab 2 can be Kothrud)
function getSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.session);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn("sessionStorage read error:", err);
  }
  // Default session: Store Manager at Baner (for Journey 1)
  const defaultSession = { role: "manager", storeId: "BANR" };
  setSession(defaultSession);
  return defaultSession;
}

function setSession(sessionObj) {
  try {
    sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify(sessionObj));
  } catch (err) {
    console.warn("sessionStorage write error:", err);
  }
}

// Helper to load full app state from localStorage
function loadState() {
  return {
    stores: readLocal(STORAGE_KEYS.stores, []),
    products: readLocal(STORAGE_KEYS.products, []),
    stock: readLocal(STORAGE_KEYS.stock, {}),
    levels: readLocal(STORAGE_KEYS.levels, {}),
    transfers: readLocal(STORAGE_KEYS.transfers, []),
    movements: readLocal(STORAGE_KEYS.movements, [])
  };
}

// Seed localStorage once from sample-data.json (and write opening movements)
async function seedIfNeeded(forceReset) {
  const alreadySeeded = readLocal(STORAGE_KEYS.seeded, false);
  if (alreadySeeded && !forceReset) {
    return { ok: true, usedFallback: false };
  }

  let data = null;
  let usedFallback = false;

  try {
    const response = await fetch("sample-data.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    data = await response.json();
  } catch (err) {
    console.warn("Fetch sample-data.json failed, using built-in sample data:", err);
    data = JSON.parse(JSON.stringify(FALLBACK_SAMPLE_DATA));
    usedFallback = true;
  }

  // Create one opening movement per store x product so activity log always matches is_stock
  const movements = [];
  const nowIso = new Date().toISOString();
  let counter = 1;

  for (let i = 0; i < data.stores.length; i++) {
    const storeId = data.stores[i].id;
    for (let j = 0; j < data.products.length; j++) {
      const sku = data.products[j].sku;
      const qty = (data.stock[storeId] && data.stock[storeId][sku]) || 0;
      movements.push({
        id: "M" + String(counter).padStart(4, "0"),
        time: nowIso,
        type: "opening",
        storeId: storeId,
        sku: sku,
        delta: qty,
        role: "system",
        ref: "SEED"
      });
      counter++;
    }
  }

  writeLocal(STORAGE_KEYS.stores, data.stores);
  writeLocal(STORAGE_KEYS.products, data.products);
  writeLocal(STORAGE_KEYS.stock, data.stock);
  writeLocal(STORAGE_KEYS.levels, data.levels);
  writeLocal(STORAGE_KEYS.transfers, data.transfers || []);
  writeLocal(STORAGE_KEYS.movements, movements);
  writeLocal(STORAGE_KEYS.seeded, true);

  return { ok: !storageBlocked, usedFallback: usedFallback };
}

// Reset everything back to clean demo seed data
async function resetDemoData() {
  try {
    localStorage.removeItem(STORAGE_KEYS.seeded);
  } catch (err) {
    console.warn(err);
  }
  return await seedIfNeeded(true);
}

// Listen for changes from other browser tabs (cross-tab sync)
function listenForCrossTabSync(onSyncCallback) {
  const watchedKeys = [
    STORAGE_KEYS.stock,
    STORAGE_KEYS.transfers,
    STORAGE_KEYS.movements,
    STORAGE_KEYS.levels,
    STORAGE_KEYS.products
  ];

  window.addEventListener("storage", function (event) {
    if (watchedKeys.indexOf(event.key) !== -1) {
      onSyncCallback(event.key);
    }
  });
}