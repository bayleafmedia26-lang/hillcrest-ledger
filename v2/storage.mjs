// IndexedDB schema 3. Keep v1/v2 inline revisions readable until they rotate out.
export async function openLedger(name = "hillcrest-v2-preview") {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 3);
    r.onupgradeneeded = (e) => {
      if (!e.oldVersion) {
        r.result.createObjectStore("ledger");
        r.result.createObjectStore("snapshots", { autoIncrement: true });
      }
      r.result.createObjectStore("files");
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () =>
      reject(Error("Database upgrade blocked. Close older tabs."));
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      resolve(r.result);
    };
  });
}
const encoder = new TextEncoder();
const bytes = (x) => encoder.encode(JSON.stringify(x));
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const sessions = new WeakMap();
const hasFiles = (db) => db.objectStoreNames?.contains("files");
const locked = (db) => db.name === "hillcrest-v2-vault";
function request(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function vaultHeader(db) {
  return request(db.transaction("ledger").objectStore("ledger").get("vault"));
}
async function encrypt(key, value, label) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: bytes(label) },
    key,
    bytes(value),
  );
  return { iv, box };
}
async function decrypt(key, value, label) {
  const clear = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: value.iv, additionalData: bytes(label) },
    key,
    value.box,
  );
  return JSON.parse(new TextDecoder().decode(clear));
}
export async function openVault(db, password, create = false) {
  if (!locked(db)) throw Error("Wrong database");
  const header = await vaultHeader(db);
  if (create === !!header) throw Error("Vault changed. Reload first.");
  if (create && password.trim().length < 12)
    throw Error("Use at least 12 characters");
  const salt = header?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    512,
  );
  const key = await crypto.subtle.importKey(
    "raw",
    bits.slice(0, 32),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const auth = await crypto.subtle.importKey(
    "raw",
    bits.slice(32),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  if (create) {
    const proof = await encrypt(key, "Hillcrest", "vault/1");
    await new Promise((resolve, reject) => {
      const t = db.transaction(["ledger", "snapshots", "files"], "readwrite");
      for (const store of ["ledger", "snapshots", "files"]) {
        const count = t.objectStore(store).count();
        count.onsuccess = () => {
          if (count.result) t.abort();
        };
      }
      t.objectStore("ledger").add({ proof, salt }, "vault");
      t.oncomplete = resolve;
      t.onabort = () =>
        reject(Error("Existing storage detected. Cannot create vault."));
    });
  } else {
    try {
      if ((await decrypt(key, header.proof, "vault/1")) !== "Hillcrest")
        throw Error();
    } catch {
      throw Error("Incorrect passphrase or damaged vault");
    }
  }
  sessions.set(db, { key, auth });
}
function session(db) {
  const keys = sessions.get(db);
  if (locked(db) && !keys) throw Error("Unlock the vault first");
  return keys;
}
async function encode(db, next) {
  const keys = session(db);
  const files = new Map(),
    body = structuredClone(next);
  if (!hasFiles(db)) return { record: next, files };
  async function split(value) {
    const id = hex(
      await (keys
        ? crypto.subtle.sign("HMAC", keys.auth, bytes(value))
        : crypto.subtle.digest("SHA-256", bytes(value))),
    );
    if (!files.has(id))
      files.set(id, keys ? await encrypt(keys.key, value, id) : value);
    return id;
  }
  for (const doc of body.docs ?? []) doc.data = await split(doc.data);
  if (body.raw) body.raw = await split(body.raw);
  const revision = next.revision,
    refs = [...files.keys()];
  return {
    record: {
      revision,
      refs,
      format: keys ? "vault/1" : "inline-index/1",
      body: keys ? await encrypt(keys.key, body, [revision, refs]) : body,
    },
    files,
  };
}
async function decode(db, record, files) {
  const keys = session(db);
  if (record === undefined) return null;
  if (!record) throw Error("Corrupt empty record");
  if (!keys && record.format !== "inline-index/1") return record;
  const body = keys
    ? await decrypt(keys.key, record.body, [record.revision, record.refs])
    : record.body;
  if (body.revision !== record.revision) throw Error("Revision mismatch");
  async function join(id) {
    const item = files.get(id);
    if (item === undefined) throw Error("Stored document missing");
    if (keys) return decrypt(keys.key, item, id);
    if (hex(await crypto.subtle.digest("SHA-256", bytes(item))) !== id)
      throw Error("Stored file checksum failed");
    return item;
  }
  for (const doc of body.docs ?? []) doc.data = await join(doc.data);
  if (body.raw) body.raw = await join(body.raw);
  return body;
}
function read(db, history, key) {
  const many = history && key === undefined;
  const store = history ? "snapshots" : "ledger";
  return new Promise((resolve, reject) => {
    const t = db.transaction(
      hasFiles(db) ? [store, "files"] : [store],
      "readonly",
    );
    const r = many
      ? t.objectStore(store).getAll()
      : t.objectStore(store).get(history ? key : "current");
    const files = new Map();
    r.onsuccess = () => {
      for (const row of many ? r.result : [r.result]) {
        if (!Array.isArray(row?.refs) || !hasFiles(db)) continue;
        for (const id of row.refs)
          if (typeof id === "string" && !files.has(id)) {
            files.set(id, undefined);
            const file = t.objectStore("files").get(id);
            file.onsuccess = () => files.set(id, file.result);
          }
      }
    };
    t.onabort = () => reject(t.error || Error("Read aborted"));
    t.oncomplete = async () => {
      try {
        if (!many) return resolve(await decode(db, r.result, files));
        const out = [];
        for (const record of r.result.reverse()) {
          try {
            out.push(await decode(db, record, files));
          } catch {
            out.push({
              revision: record?.revision,
              audit: ["Unreadable revision"],
              damaged: true,
            });
          }
        }
        resolve(out);
      } catch (e) {
        reject(e);
      }
    };
  });
}
// List revision metadata without loading every retained file.
export function snapshotIndex(db) {
  session(db);
  return new Promise((resolve, reject) => {
    const t = db.transaction("snapshots", "readonly");
    const cursor = t.objectStore("snapshots").openCursor(null, "prev"),
      list = [];
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      list.push({ key: c.key, revision: c.value?.revision });
      c.continue();
    };
    t.oncomplete = () => resolve(list);
    t.onabort = () => reject(t.error || Error("Snapshot index unavailable"));
  });
}
export async function readSnapshot(db, entry) {
  const row = await read(db, true, entry.key);
  if (!row || row.revision !== entry.revision)
    throw Error("Snapshot unavailable. Reload the snapshot list.");
  return row;
}
export const snapshots = (db) => read(db, true);
export const readLedger = (db) => read(db, false);
export async function saveLedger(db, data, expectedRevision) {
  const next = structuredClone(data);
  next.revision = expectedRevision + 1;
  const { record, files } = await encode(db, next);
  await new Promise((resolve, reject) => {
    const stores = ["ledger", "snapshots"];
    if (hasFiles(db)) stores.push("files");
    const t = db.transaction(stores, "readwrite", { durability: "strict" }),
      s = t.objectStore("ledger"),
      r = s.get("current");
    let failure;
    r.onsuccess = () => {
      try {
        const old = r.result;
        if (
          (old?.revision ?? 0) !== expectedRevision ||
          (old !== undefined && !expectedRevision)
        )
          throw Error("Concurrent update: reload before saving");
        const history = t.objectStore("snapshots");
        if (old) history.add(old);
        if (hasFiles(db)) {
          const pool = t.objectStore("files");
          for (const [id, value] of files) {
            const count = pool.count(id);
            count.onsuccess = () => {
              if (!count.result) pool.add(value, id);
            };
          }
        }
        const keys = history.getAllKeys();
        keys.onsuccess = () => {
          if (keys.result.length <= 10) return;
          for (const key of keys.result.slice(0, -10)) history.delete(key);
          if (!hasFiles(db)) return;
          // Only reclaim files after all retained manifests have been read in this transaction.
          const retained = history.getAll();
          retained.onsuccess = () => {
            const keep = new Set(record.refs ?? []);
            for (const row of retained.result)
              for (const id of row.refs ?? []) keep.add(id);
            const pool = t.objectStore("files"),
              ids = pool.getAllKeys();
            ids.onsuccess = () => {
              for (const id of ids.result) if (!keep.has(id)) pool.delete(id);
            };
          };
        };
        s.put(record, "current");
      } catch (e) {
        failure = e;
        t.abort();
      }
    };
    t.oncomplete = resolve;
    t.onabort = () => reject(failure || t.error || Error("Write aborted"));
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
  const orphans = [];
  async function discover(key) {
    if (/^hl_doc_[0-9]+$/.test(key) && !found[key]) {
      await inspect(key);
      if (found[key]) orphans.push(key);
    }
  }
  try {
    for (let i = 0; i < localStorage.length; i++)
      await discover(localStorage.key(i));
  } catch (e) {
    errors.push({ source: "localStorage", error: String(e) });
  }
  if (typeof window.storage?.list === "function")
    try {
      const result = await window.storage.list("hl_doc_", false);
      for (const key of result?.keys ?? []) await discover(key);
    } catch (e) {
      errors.push({ source: "window.storage", error: String(e) });
    }
  return {
    orphans,
    found,
    errors,
    legacyApiAvailable: typeof window.storage?.get === "function",
  };
}
