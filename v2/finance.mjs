// Hillcrest Ledger v2: isolated financial foundation. Integer cents.
export function scheduledPayment(principal, apr, months) {
  if (
    !Number.isSafeInteger(principal) ||
    principal < 0 ||
    !Number.isFinite(apr) ||
    apr < 0 ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 1200
  )
    throw Error("Invalid terms");
  const r = apr / 1200;
  return Math.round(
    r === 0
      ? principal / months
      : (principal * r) / -Math.expm1(-months * Math.log1p(r)),
  );
}
export function schedule({ principal, apr, months, installment }) {
  scheduledPayment(principal, apr, months);
  if (!Number.isSafeInteger(installment) || installment <= 0)
    throw Error("Invalid installment");
  let balance = principal;
  const rows = [];
  for (let period = 1; period <= months && balance > 0; period++) {
    const interest = charge(balance, apr);
    const payment =
      period === months
        ? balance + interest
        : Math.min(installment, balance + interest);
    if (payment < interest)
      throw Error("Negative amortization requires explicit agreement");
    const applied = payment - interest;
    balance -= applied;
    rows.push({ period, payment, interest, principal: applied, balance });
  }
  return rows;
}
// Explicit period accrual; never accrue interest simply because a receipt exists.
export function allocate({
  balance,
  interestDue,
  feeDue,
  amount,
  principalOnly = false,
}) {
  for (const v of [balance, interestDue, feeDue, amount])
    if (!Number.isSafeInteger(v) || v < 0) throw Error("Invalid cents");
  if (principalOnly && (interestDue || feeDue))
    throw Error("Resolve outstanding charges before principal-only payment");
  const fee = principalOnly ? 0 : Math.min(amount, feeDue);
  const interest = principalOnly ? 0 : Math.min(amount - fee, interestDue);
  const principal = Math.min(balance, amount - fee - interest);
  return {
    fee,
    interest,
    principal,
    unapplied: amount - fee - interest - principal,
    balance: balance - principal,
    interestDue: interestDue - interest,
    feeDue: feeDue - fee,
  };
}

export function check(ok, msg = "Invalid ledger") {
  if (!ok) throw Error(msg);
}
export function cents(value) {
  check(
    /^\d{1,10}(\.\d{1,2})?$/.test(String(value)),
    "Use positive amounts with up to two decimal places",
  );
  return Math.round(Number(value) * 100);
}
function charge(balance, apr) {
  const product = balance * cents(apr);
  check(
    Number.isSafeInteger(product) && product <= Number.MAX_SAFE_INTEGER - 60000,
  );
  return Math.floor((product + 60000) / 120000);
}
export function validDate(d) {
  check(
    typeof d === "string" &&
      /^(19|20|21|22)\d\d-\d\d-\d\d$/.test(d) &&
      new Date(d).toISOString().slice(0, 10) === d,
    "Invalid date",
  );
  return d;
}
export function month(d, i) {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + i + 1, 0);
  x.setUTCDate(Math.min(x.getUTCDate(), Number(d.slice(-2))));
  return x.toISOString().slice(0, 10);
}
export function terms(a) {
  check(
    ["Sale", "Loan", "Rent"].includes(a.mode) &&
      validDate(a.start) &&
      a.start < "2200",
  );
  for (const n of [
    a.price,
    a.down,
    a.principal,
    a.installment,
    a.fee,
    a.months,
    a.grace,
  ])
    check(Number.isInteger(n) && n >= 0 && n <= 1e10, "Invalid terms");
  check(
    a.months > 0 &&
      a.months <= 600 &&
      a.grace <= 90 &&
      a.installment > 0 &&
      typeof a.apr === "number" &&
      a.apr <= 100 &&
      cents(a.apr) >= 0,
    "Check term, APR or grace days",
  );
  if (a.mode === "Rent") check(!a.principal && !a.apr && !a.price && !a.down);
  else {
    check(
      a.principal > 0 &&
        a.price - a.down === a.principal &&
        (a.mode === "Sale" || !a.down),
      "Check principal",
    );
    schedule(a);
  }
}
export function replay(a, events, asOf, extra = 0) {
  terms(a);
  validDate(asOf);
  const rent = a.mode === "Rent",
    rows = [],
    receipts = [],
    seen = new Set(),
    active = events
      .filter((e) => !e.void && e.date <= asOf)
      .sort((x, y) => x.date.localeCompare(y.date));
  let balance = a.principal,
    interestDue = 0,
    feeDue = 0,
    due = 0,
    index = 0,
    total = 0;
  function cap() {
    if (rent) return;
    let excess = due - balance - interestDue;
    for (let i = rows.length - 1; i >= 0 && excess > 0; i--) {
      const cut = Math.min(excess, rows[i].open);
      rows[i].open -= cut;
      due -= cut;
      excess -= cut;
    }
  }
  function apply(e) {
    const { amount, kind, date } = e;
    check(
      Number.isSafeInteger(amount) &&
        amount > 0 &&
        amount <= 1e10 &&
        ["Payment", "Extra", "Fee"].includes(kind),
      "Invalid entry",
    );
    const key = [date, kind, amount].join("/");
    check(!seen.has(key), "Duplicate date, type and amount");
    seen.add(key);
    if (kind === "Fee") {
      check(amount === a.fee, "Fee differs from terms");
      feeDue += amount;
      return;
    }
    check(!rent || kind === "Payment", "Rental principal is unavailable");
    const p = allocate({
      balance: rent ? due : balance,
      amount,
      interestDue,
      feeDue,
      principalOnly: kind === "Extra",
    });
    if (!rent) balance = p.balance;
    interestDue = p.interestDue;
    feeDue = p.feeDue;
    let left = kind === "Extra" ? 0 : p.interest + p.principal;
    for (const r of rows) {
      if (!left) break;
      const used = Math.min(left, r.open);
      r.open -= used;
      due -= used;
      left -= used;
    }
    cap();
    total += amount;
    check(
      Number.isSafeInteger(total) &&
        p.principal + p.interest + p.fee + p.unapplied === amount,
      "Allocation mismatch",
    );
    receipts.push({ ...e, ...p, balance: rent ? due : balance });
  }
  function through(date, inclusive) {
    while (
      index < active.length &&
      (active[index].date < date || (inclusive && active[index].date === date))
    )
      apply(active[index++]);
  }
  function accrue(date, i) {
    const interest = rent ? 0 : charge(balance, a.apr);
    interestDue += interest;
    const payment = rent
      ? a.installment
      : Math.min(
          i === a.months - 1 ? Infinity : a.installment,
          Math.max(0, balance + interestDue - due),
        );
    due += payment;
    rows.push({ date, interest, payment, open: payment });
  }
  let i = 0;
  for (; i < a.months; i++) {
    const date = month(a.start, i);
    if (date > asOf) break;
    through(date, false);
    if (!rent && !balance && !interestDue) break;
    accrue(date, i);
  }
  through(asOf, true);
  const result = {
    balance,
    due,
    feeDue,
    interestDue,
    total,
    rows,
    receipts,
    forecast: [],
  };
  for (; i < a.months && (rent || balance || interestDue); i++) {
    const date = month(a.start, i),
      interest = rent ? 0 : charge(balance, a.apr);
    interestDue += interest;
    const payment = rent
      ? due + a.installment
      : Math.min(
          balance + interestDue,
          i === a.months - 1 ? Infinity : due + a.installment + extra,
        );
    const paid = Math.min(interestDue, payment);
    interestDue -= paid;
    due = 0;
    if (!rent) balance -= payment - paid;
    result.forecast.push({
      date,
      payment,
      interest: paid,
      principal: payment - paid,
      balance,
    });
  }
  return result;
}
