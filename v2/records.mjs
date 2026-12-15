import { check, terms, replay, cents, validDate } from "./finance.mjs";
export const legacyTerms = {
  mode: "Sale",
  price: 3500000,
  down: 400000,
  principal: 3100000,
  apr: 12,
  months: 180,
  installment: 37239,
  fee: 2500,
  grace: 10,
};
export const blank = (a) => ({
  version: 1,
  a,
  events: [],
  docs: [],
  audit: [],
  raw: null,
});
export function documentCheck(d) {
  check(
    typeof d.name === "string" &&
      d.name.length > 0 &&
      d.name.length <= 255 &&
      typeof d.data === "string" &&
      d.data.length < 7000000,
    "Invalid document or over 5 MB",
  );
  const match =
    /^data:(application\/pdf|image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(
      d.data,
    );
  check(match, "Use PDF, JPEG or PNG");
  const bytes = atob(match[2]);
  check(
    bytes.length <= 5000000 &&
      bytes.startsWith(
        {
          "application/pdf": "%PDF-",
          "image/png": "\x89PNG\r\n\x1a\n",
          "image/jpeg": "\xff\xd8\xff",
        }[match[1]],
      ),
    "File signature mismatch",
  );
  return match[1];
}
export function validate(x) {
  check(
    x.version === 1 &&
      Array.isArray(x.events) &&
      x.events.length <= 10000 &&
      Array.isArray(x.docs) &&
      Array.isArray(x.audit),
    "Unsupported or incomplete ledger",
  );
  terms(x.a);
  for (const s of [x.a.buyer, x.a.seller, ...x.audit])
    check(typeof s === "string");
  const ids = new Set();
  for (const e of x.events) {
    check(
      typeof e.id === "string" &&
        e.id.length > 0 &&
        !ids.has(e.id) &&
        typeof e.note === "string" &&
        (!("distinct" in e) || typeof e.distinct === "boolean") &&
        (!("void" in e) || typeof e.void === "boolean"),
      "Missing or duplicate ID",
    );
    ids.add(e.id);
    validDate(e.date);
    check(
      Number.isSafeInteger(e.amount) &&
        e.amount > 0 &&
        e.amount <= 1e10 &&
        ["Payment", "Fee", "Extra", "Apply credit", "Refund"].includes(e.kind),
    );
  }
  const names = new Set();
  for (const d of x.docs) {
    documentCheck(d);
    check(!names.has(d.name), "Duplicate file name");
    names.add(d.name);
  }
  replay(x.a, x.events, "2299-12-31");
  return x;
}
async function digest(x) {
  const bytes = new TextEncoder().encode(JSON.stringify(x));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function pack(x) {
  validate(x);
  return JSON.stringify({
    format: "Hillcrest/1",
    sha256: await digest(x),
    ledger: x,
  });
}
export async function unpack(s) {
  const b = JSON.parse(s);
  check(
    b.format === "Hillcrest/1" && b.sha256 === (await digest(b.ledger)),
    "Wrong format or checksum mismatch",
  );
  return validate(b.ledger);
}
export function migrate(raw) {
  const missing = [];
  let settings, payments, docs;
  if (raw.found) {
    const values = Object.create(null);
    for (const [key, list] of Object.entries(raw.found)) {
      check(
        new Set(list.map((i) => i.raw)).size === 1,
        "Conflicting sources for " + key,
      );
      values[key] = list[0].raw;
    }
    settings = JSON.parse(values.hl_settings);
    payments = JSON.parse(values.hl_payments);
    docs = JSON.parse(values.hl_doc_index ?? "[]");
  } else {
    check(
      raw.app === "hillcrest-ledger" && raw.v === 2,
      "Unknown legacy export",
    );
    ({ settings, payments, docIndex: docs = [] } = raw);
  }
  check(Array.isArray(payments) && Array.isArray(docs));
  const x = blank({
    ...legacyTerms,
    start: settings.startDate,
    buyer: settings.buyer ?? "",
    seller: settings.seller ?? "",
  });
  x.raw = raw;
  const ids = new Set();
  for (const d of docs) {
    check(
      Number.isSafeInteger(d.id) &&
        d.id > 0 &&
        !ids.has(d.id) &&
        typeof d.name === "string",
    );
    ids.add(d.id);
    validDate(d.date);
    const data = raw.found?.["hl_doc_" + d.id]?.[0].raw;
    if (data) {
      check(
        atob(data.split(",")[1]).length === d.size,
        "Document size mismatch",
      );
      x.docs.push({ name: d.name, data });
    } else missing.push(d.name);
  }
  for (const p of [...payments].sort((a, b) => a.id - b.id)) {
    check(
      Number.isSafeInteger(p.id) &&
        p.id > 0 &&
        typeof p.lateFee === "boolean" &&
        typeof p.amount === "number",
      "Invalid legacy payment",
    );
    const e = {
      id: String(p.id),
      date: p.date,
      kind: "Payment",
      amount: cents(p.amount),
      note: p.note ?? "",
    };
    if (p.lateFee)
      x.events.push({ ...e, kind: "Fee", id: "fee" + e.id, amount: 2500 });
    x.events.push(e);
  }
  return { x: validate(x), missing };
}
export function csv(rows) {
  return rows
    .map((row) =>
      row
        .map((v) =>
          typeof v === "number" && Number.isFinite(v)
            ? '"' + v.toFixed(2) + '"'
            : '"' +
              String(v)
                .replace(/^([\s\u0000]*[=+@-]|[\t\r\n])/, "'$1")
                .replaceAll('"', '""') +
              '"',
        )
        .join(","),
    )
    .join("\r\n");
}
export function seal({ revision, seal, ...body }) {
  return digest(body);
}

// Format 1 fixes all KDF parameters so untrusted files cannot select their cost.
async function backupKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
function encodeBytes(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 32768)
    raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(raw);
}
export async function protect(x, password) {
  check(
    password.trim().length >= 12,
    "Use a passphrase of at least 12 characters",
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(await pack(x));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await backupKey(password, salt),
    payload,
  );
  return JSON.stringify({
    format: "Hillcrest/locked/1",
    salt: encodeBytes(salt),
    iv: encodeBytes(iv),
    data: encodeBytes(new Uint8Array(ciphertext)),
  });
}
export async function unlock(file, password) {
  let clear;
  try {
    const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const salt = decode(file.salt),
      iv = decode(file.iv);
    check(
      file.format === "Hillcrest/locked/1" &&
        salt.length === 16 &&
        iv.length === 12,
    );
    clear = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await backupKey(password, salt),
      decode(file.data),
    );
  } catch {
    throw Error("Incorrect passphrase or damaged encrypted backup");
  }
  return unpack(new TextDecoder().decode(clear));
}
