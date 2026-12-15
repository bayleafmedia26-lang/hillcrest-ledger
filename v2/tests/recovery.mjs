import { test } from "node:test";
import assert from "node:assert/strict";
import { csv, migrate, pack, unpack, seal, validate } from "../records.mjs";
import { readFileSync } from "node:fs";
const data = readFileSync(new URL("../192.png", import.meta.url));
const f = {
  app: "hillcrest-ledger",
  v: 2,
  settings: { startDate: "2024-01-31", buyer: "Demo", seller: "Example" },
  payments: [{ id: 1, date: "2024-01-31", amount: 397.39, lateFee: true }],
  docIndex: [
    { id: 2, name: "icon.png", size: data.length, date: "2024-02-01" },
  ],
};
const found = {
  hl_settings: [{ raw: JSON.stringify(f.settings) }],
  hl_payments: [{ raw: JSON.stringify(f.payments) }],
  hl_doc_index: [{ raw: JSON.stringify(f.docIndex) }],
  hl_doc_2: [{ raw: "data:image/png;base64," + data.toString("base64") }],
};
const { x } = migrate({ found });
test("original incomplete export", () =>
  assert.deepEqual(migrate(f).missing, ["icon.png"]));
test("read-only legacy conversion", () => {
  assert.equal(x.events.length, 2);
  assert.equal(x.events[0].kind, "Fee");
  assert.deepEqual(x.raw, { found });
});
test("byte exact backup", async () =>
  assert.deepEqual(await unpack(await pack(x)), x));
test("corrupt backup", async () =>
  assert.rejects(unpack((await pack(x)).replace("Demo", "Changed"))));
test("checksum covers audit", async () =>
  assert.notEqual(await seal(x), await seal({ ...x, audit: ["new"] })));
test("duplicate ID", () =>
  assert.throws(() =>
    migrate({ ...f, payments: [...f.payments, ...f.payments] }),
  ));
test("conflict", () =>
  assert.throws(() =>
    migrate({
      found: { ...found, hl_settings: [...found.hl_settings, { raw: "{}" }] },
    }),
  ));
test("bad date", () =>
  assert.throws(() =>
    migrate({ ...f, settings: { startDate: "2025-02-29" } }),
  ));
test("document mismatch", () =>
  assert.throws(() =>
    validate({
      ...x,
      docs: [{ name: "x", data: "data:image/png;base64,YQ==" }],
    }),
  ));
test("CSV formula neutralization and quoting", () =>
  assert.equal(csv([[" =1", 'a"b']]), '"\' =1","a""b"'));
test("schema version", () =>
  assert.throws(() => validate({ ...x, version: 2 })));
test("malformed settings", () =>
  assert.throws(() => validate({ ...x, a: { ...x.a, principal: 0 } })));
test("negative cash exports as a number while formula text stays guarded", () => {
  assert.equal(csv([[-20, "-2+3"]]), '"-20.00","\'-2+3"');
});
import { protect, unlock } from "../records.mjs";
test("encrypted backup, wrong password and tamper detection", async () => {
  const key = "fictional test key";
  const file = JSON.parse(await protect(x, key));
  assert.equal(JSON.stringify(file).includes("icon.png"), false);
  assert.deepEqual(await unlock(file, key), x);
  await assert.rejects(unlock(file, "different passphrase"));
  file.data = (file.data[0] === "A" ? "B" : "A") + file.data.slice(1);
  await assert.rejects(unlock(file, key));
  await assert.rejects(protect(x, "short"));
});
