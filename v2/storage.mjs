// Local-first storage. No network calls. Separate preview namespace.
export async function openLedger(name = "hillcrest-v2-preview") {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 2);
    r.onupgradeneeded = (e) => {
      if (e.oldVersion) return;
      r.result.createObjectStore("ledger");
      r.result.createObjectStore("snapshots", { autoIncrement: true });
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(Error("Database upgrade blocked"));
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      resolve(r.result);
    };
  });
}
export function readLedger(db) {
  return new Promise((resolve, reject) => {
    const t = db.transaction("ledger", "readonly"),
      r = t.objectStore("ledger").get("current");
    t.oncomplete = () =>
      r.result === null
        ? reject(Error("Corrupt empty record"))
        : resolve(r.result ?? null);
    t.onabort = () => reject(t.error || Error("Read aborted"));
    t.onerror = () => reject(t.error);
  });
}
export async function saveLedger(db, data, expectedRevision) {
  const next = structuredClone(data);
  next.revision = expectedRevision + 1;
  await new Promise((resolve, reject) => {
    const t = db.transaction(["ledger", "snapshots"], "readwrite"),
      s = t.objectStore("ledger"),
      r = s.get("current");
    let failure;
    r.onsuccess = () => {
      const old = r.result;
      if (
        (old?.revision ?? 0) !== expectedRevision ||
        (old !== undefined && !expectedRevision)
      ) {
        failure = Error("Concurrent update: reload before saving");
        t.abort();
        return;
      }
      if (old) {
        const history = t.objectStore("snapshots");
        history.add(old);
        const keys = history.getAllKeys();
        keys.onsuccess = () => {
          for (const key of keys.result.slice(0, -10)) history.delete(key);
        };
      }
      s.put(next, "current");
    };
    t.oncomplete = resolve;
    t.onabort = () => reject(failure || t.error || Error("Write aborted"));
    t.onerror = () => reject(t.error);
  });
  const verified = await readLedger(db);
  if (JSON.stringify(verified) !== JSON.stringify(next))
    throw Error("Write verification failed; reload before retrying");
  return verified;
}
export async function inspectLegacy() {
  const found = {},
    errors = [];
  const keys = ["hl_settings", "hl_payments", "hl_doc_index"];
  async function inspect(key) {
    const candidates = [];
    try {
      const v = localStorage.getItem(key);
      if (v !== null) candidates.push({ source: "localStorage", raw: v });
    } catch (e) {
      errors.push({ key, source: "localStorage", error: String(e) });
    }
    if (typeof window.storage?.get === "function")
      try {
        const v = await window.storage.get(key, false);
        if (v?.value != null)
          candidates.push({ source: "window.storage", raw: v.value });
      } catch (e) {
        errors.push({ key, source: "window.storage", error: String(e) });
      }
    if (candidates.length) found[key] = candidates;
  }
  for (const key of keys) await inspect(key);
  for (const item of found.hl_doc_index || [])
    try {
      const docs = JSON.parse(item.raw);
      if (Array.isArray(docs))
        for (const d of docs)
          if (Number.isSafeInteger(d.id)) await inspect("hl_doc_" + d.id);
    } catch (e) {
      errors.push({ key: "hl_doc_index", error: String(e) });
    }
  return {
    found,
    errors,
    legacyApiAvailable: typeof window.storage?.get === "function",
  };
}
export function snapshots(db) {
  return new Promise((resolve, reject) => {
    const t = db.transaction("snapshots"),
      r = t.objectStore("snapshots").getAll();
    t.oncomplete = () => resolve(r.result.reverse());
    t.onabort = () => reject(t.error || Error("Snapshot read failed"));
  });
}
