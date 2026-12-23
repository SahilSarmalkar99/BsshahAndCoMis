const DB_NAME = "bssco-mis-billing-pdfs";
const STORE_NAME = "merged-pdfs";
const DB_VERSION = 1;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Unable to open local PDF storage."));
  });
}

export async function saveMergedBillingPdf({ name, blob, documentCount = 0 }) {
  const db = await openDatabase();
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    blob,
    size: blob.size,
    documentCount,
    createdAt: new Date().toISOString()
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("Unable to save merged PDF."));
    tx.onabort = () => reject(tx.error || new Error("Saving merged PDF was cancelled."));
  });
  db.close();
  return record;
}

export async function getMergedBillingPdfs() {
  const db = await openDatabase();
  const records = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("Unable to load merged PDFs."));
  });
  db.close();
  return records.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function deleteMergedBillingPdf(id) {
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("Unable to delete merged PDF."));
  });
  db.close();
}
