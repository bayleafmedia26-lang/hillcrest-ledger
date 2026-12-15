import test from "node:test";
import assert from "node:assert/strict";
import {
  schedule,
  scheduledPayment,
  replay,
  month,
  cents,
} from "../finance.mjs";
const a = {
  mode: "Sale",
  start: "2024-01-31",
  principal: 3100000,
  price: 3500000,
  down: 400000,
  apr: 12,
  months: 180,
  installment: 37239,
  fee: 2500,
  grace: 10,
};
const p = (amount, kind = "Payment", date = a.start) => ({
  amount,
  kind,
  date,
});
const run = (events, d = a.start, terms = a) => replay(terms, events, d);
const eq = (n, x, y) => test(n, () => assert.deepEqual(x, y));
eq("formula", scheduledPayment(a.principal, 12, 180), 37205);
eq("final", schedule(a).at(-1).payment, 20360);
eq("first principal", schedule(a)[0].principal, 6239);
eq("zero", schedule({ ...a, apr: 0 })[0].interest, 0);
eq("partial", run([p(10000)]).interestDue, 21000);
eq("split", run([p(10000), p(27239)]).balance, 3093761);
eq("missed", run([], "2024-02-29").interestDue, 62000);
eq("fee", run([p(2500, "Fee"), p(2600)]).interestDue, 30900);
eq("extra", run([p(37239), p(5000, "Extra")]).balance, 3088761);
eq("early payoff", run([p(3131000)]).forecast, []);
eq("credit", run([p(3131001)]).receipts[0].unapplied, 1);
eq("leap", month(a.start, 1), "2024-02-29");
eq("anchor", month(a.start, 2), "2024-03-31");
eq("reversal", run([{ ...p(100), void: true }]).total, 0);
eq(
  "backdate",
  run([p(200, "Payment", "2024-02-01"), p(100)], "2024-02-01").receipts[0]
    .amount,
  100,
);
eq(
  "rent",
  run([p(200)], a.start, {
    ...a,
    mode: "Rent",
    price: 0,
    down: 0,
    principal: 0,
    apr: 0,
  }).due,
  37039,
);
test("reject duplicates and precision", () => {
  assert.throws(() => run([p(100), p(100)]));
  assert.throws(() => cents("0.001"));
});
test("independent BigInt schedule and replay", () => {
  for (let rate of [0, 1, 777, 1200, 1225]) {
    const t = { ...a, apr: rate / 100 },
      events = [];
    let b = 3100000n;
    for (const r of schedule(t)) {
      const interest = (b * BigInt(rate) + 60000n) / 120000n;
      b += interest;
      const pay = b < 37239n || r.period === 180 ? b : 37239n;
      b -= pay;
      assert.equal(BigInt(r.balance), b);
      events.push(p(Number(pay), "Payment", month(a.start, r.period - 1)));
      assert.equal(run(events, events.at(-1).date, t).balance, Number(b));
    }
  }
});
test("maturity is not payoff", () => {
  const m = run([], "2040-01-01");
  assert.equal(m.balance, a.principal);
  assert.equal(m.due, a.principal + 180 * 31000);
  assert.equal(m.forecast.length, 0);
});
test("many receipts are not payoff", () => {
  const m = run(Array.from({ length: 180 }, (_, i) => p(i + 1)));
  assert.equal(m.balance, a.principal);
  assert.ok(m.interestDue > 0);
});
test("missed interest stays separate and noncompounding", () => {
  const m = run([p(20000)], "2024-02-29");
  assert.equal(m.interestDue, 42000);
  assert.equal(m.due, 54478);
  assert.equal(m.forecast[0].payment, 91717);
});
test("early principal changes future charges", () => {
  const m = run([p(10000, "Extra", "2024-01-01")]);
  assert.equal(m.interestDue, 30900);
  assert.throws(() => run([p(10000, "Extra")]));
});
test("rental credit stays separate", () => {
  const m = run([p(40000)], "2024-02-29", {
    ...a,
    mode: "Rent",
    price: 0,
    down: 0,
    principal: 0,
    apr: 0,
  });
  assert.equal(m.due, 37239);
  assert.equal(m.interestDue, 0);
  assert.equal(m.receipts[0].unapplied, 2761);
});
test("half cent rounds up", () =>
  assert.equal(
    schedule({ principal: 50, apr: 12, months: 1, installment: 50 })[0]
      .interest,
    1,
  ));
const rental = {
  ...a,
  mode: "Rent",
  price: 0,
  down: 0,
  principal: 0,
  apr: 0,
  installment: 10000,
};
const creditEvents = [
  p(18000),
  { ...p(5000, "Apply credit", "2024-02-29"), note: "invoice two" },
  { ...p(2000, "Refund", "2024-03-01"), note: "return A" },
];
test("credit application does not inflate cash", () => {
  const m = run(creditEvents, "2024-03-01", rental);
  assert.deepEqual(
    [m.total, m.credit, m.refunded, m.due],
    [18000, 1000, 2000, 5000],
  );
  assert.deepEqual(
    m.journal.map((r) => r.cash),
    [18000, 0, -2000],
  );
  assert.equal(m.receipts.length, 1);
});
test("credit cannot be spent before accrual or after reversal", () => {
  for (const events of [
    [{ ...creditEvents[0], void: true }, ...creditEvents.slice(1)],
    [creditEvents[0], { ...creditEvents[1], date: "2024-01-30" }],
    [creditEvents[0], { ...creditEvents[1], date: "2024-02-01" }],
    [...creditEvents, { ...creditEvents[2], amount: 1001 }],
  ]) {
    assert.throws(() => run(events, "2024-03-01", rental));
  }
});
test("duplicate needs explicit acknowledgment and distinct evidence", () => {
  const first = { ...p(1000), note: "bank A" };
  const second = { ...first, distinct: true, note: "bank B" };
  assert.equal(run([first, second]).total, 2000);
  for (const e of [
    { ...second, distinct: false },
    { ...second, note: " BANK A " },
    { ...second, note: "" },
  ])
    assert.throws(() => run([first, e]));
  assert.throws(() =>
    run([p(2500, "Fee"), { ...second, kind: "Fee", amount: 2500 }]),
  );
});
test("repayment of excess after early payoff", () => {
  const m = run([p(3131050), { ...p(50, "Refund"), note: "bank return" }]);
  assert.equal(m.credit, 0);
  assert.equal(m.balance, 0);
  assert.equal(m.refunded, 50);
});
import { payoff } from "../finance.mjs";
test("payoff does not double-count arrears, deduct open credits or add future charges", () => {
  const events = [p(10000), p(2500, "Fee")];
  assert.equal(payoff(a, events, "2024-01-30").gross, 3100000);
  assert.equal(payoff(a, events, "2024-02-28").gross, 3123500);
  assert.equal(payoff(a, events, "2024-02-29").gross, 3154500);
  const closed = payoff(a, [p(3131100)], a.start);
  assert.equal(closed.gross, 0);
  assert.equal(closed.credit, 100);
  assert.throws(() => payoff(rental, [], a.start));
});
test("allocation explanation records opening charges and remaining credit", () => {
  const m = run([p(10000), p(27239)]);
  assert.equal(m.journal[1].before.interestDue, 21000);
  assert.equal(m.journal[1].before.balance - m.journal[1].balance, 6239);
  assert.equal(m.journal[1].before.due, 27239);
});
