import {
  payoff,
  replay,
  check,
  cents,
  month,
  schedule,
  scheduledPayment,
} from "./finance.mjs";
import {
  protect,
  unlock,
  seal,
  blank,
  validate,
  pack,
  unpack,
  migrate,
  legacyTerms,
  documentCheck,
  csv,
} from "./records.mjs";
import {
  openVault,
  vaultHeader,
  openLedger,
  readLedger,
  saveLedger,
  inspectLegacy,
  snapshotIndex,
  readSnapshot,
} from "./storage.mjs";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog"),
  vault = location.search === "?vault",
  demo = location.search === "?demo";
let vaultOpen = false,
  lockTimer,
  verifyOnly = false;
let db,
  x,
  page = "Home",
  busy = false,
  today,
  model,
  a,
  rent,
  unit,
  update;
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (n) =>
  (n / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const sum = (list, k) => list.reduce((s, i) => s + i[k], 0);
const btn = (s, k, primary = false) =>
  `<button type="button" data-do="${k}" class="${primary ? "primary" : ""}">${s}</button>`;
const field = (title, key, v = "", type = "text", opts = "required") =>
  `<label>${title}<input name="${key}" type="${type}" value="${esc(v)}" ${opts}></label>`;
const select = (label, key, list, value) =>
  `<label>${label}<select name="${key}">${list.map((i) => `<option ${i === value ? "selected" : ""}>${i}</option>`).join("")}</select></label>`;
const table = (head, rows) =>
  `<div class="scroll" tabindex="0"><table><thead><tr>${head.map((s) => "<th>" + s + "</th>").join("")}</tr></thead><tbody>${rows.map((row) => "<tr>" + row.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("")}</tbody></table>${rows.length ? "" : "<p>No entries in this period.</p>"}</div>`;
const card = (label, n, detail = "") =>
  `<section><p>${label}</p><h2>${money(n)}</h2><small>${detail}</small></section>`;
const actions = (s) => `<div class="actions">${s}</div>`;
const form = (key, s, label) =>
  `<form id="${key}">${s}<button class="primary">${label}</button></form>`;
const values = (f) => Object.fromEntries(new FormData(f));
const rules =
  "Monthly interest on opening principal at each due date, through maturity only. Fees first, then accrued interest, then principal. Early excess reduces principal. Rent applies only to billed months. Credits remain open until explicitly applied or refunded. Fees are manual. Verify terms, dates and grace with the signed agreement.";
const now = () => {
  let d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
function show(html) {
  $("#status").textContent = "";
  $("#error").textContent = "";
  $("article").innerHTML = html;
  const heading = $("article h2");
  if (heading) {
    heading.id = "dialogHeading";
    modal.setAttribute("aria-labelledby", heading.id);
  }
  modal.showModal();
  if (heading) {
    heading.tabIndex = -1;
    heading.focus();
  }
  modal.scrollTop = 0;
}
function message(s) {
  $(modal.open ? "#error" : "#status").textContent = s;
}
function download(name, data, type = "application/json") {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
async function save(next, reason) {
  check(!busy, "Save in progress");
  check(
    next.events.every((e) => e.date <= now()),
    "Future records require reconciliation",
  );
  busy = true;
  $("#status").textContent = "";
  message("Saving on this device…");
  try {
    next.audit.push(new Date().toISOString() + " " + reason);
    validate(next);
    next.seal = await seal(next);
    x = await saveLedger(db, next, x?.revision ?? 0);
    modal.close();
    render();
    message(
      "Saved and verified on this device. Download an external backup after changes.",
    );
  } finally {
    busy = false;
  }
}
function setup(mode, edit = false) {
  const t = edit ? a : { ...legacyTerms, start: today };
  const sale = mode === "Sale",
    loan = mode === "Loan";
  show(
    `<h2>${mode} · Agreement</h2><p>${sale ? "Seller financing · Legacy defaults are unverified." : loan ? "Private loan" : "Fixed-term monthly rental"} All amounts in USD.</p>` +
      form(
        "agreement",
        `<input type="hidden" name="mode" value="${mode}"><div class="fields">
 ${field(sale ? "Buyer" : loan ? "Borrower" : "Tenant", "buyer", t.buyer ?? "") + field(sale ? "Seller" : loan ? "Lender" : "Landlord", "seller", t.seller ?? "")}
 ${sale ? field("Sale price", "price", t.price / 100) + field("Down payment", "down", t.down / 100) : loan ? field("Loan amount", "price", edit ? t.principal / 100 : "") : ""}
 ${sale || loan ? field("APR (%)", "apr", sale || edit ? t.apr : "") : ""}
 ${field("First due date", "start", t.start, "date") + field("Months", "months", sale || edit ? t.months : 12, "number") + field("Monthly " + (sale || loan ? "installment" : "rent"), "installment", sale || edit ? t.installment / 100 : "") + field("Late fee", "fee", sale || edit ? t.fee / 100 : 0) + field("Grace days", "grace", sale || edit ? t.grace : 0, "number")}</div><p>${rules}</p><label><input type="checkbox" required> I accept these calculation assumptions.</label>`,
        "Review terms",
      ),
  );
}
function comparison(next) {
  const m = replay(next.a, next.events, today);
  return `<p>${esc(next.a.buyer)} · ${esc(next.a.seller)} · ${next.a.mode} from ${next.a.start}</p><p>${next.a.months} months × ${money(next.a.installment)} · ${next.a.apr}% APR · ${money(next.a.fee)} fee · ${next.a.grace} grace days</p>
 <p>${next.events.length} entries · ${next.docs.length} documents · ${money(m.total)} received · ${money(m.due + m.feeDue)} due · ${money(m.balance)} principal left</p>`;
}
function history(list, controls = true) {
  return table(
    [
      "Date",
      "Type",
      "Cash",
      unit,
      ...(rent ? [] : ["Interest"]),
      "Fees",
      "Credit change",
      ...(controls ? ["Receipt"] : []),
    ],
    list.map((e) => [
      e.date,
      e.kind,
      money(e.cash),
      money(e.principal),
      ...(rent ? [] : [money(e.interest)]),
      money(e.fee),
      money(e.unapplied),
      ...(controls
        ? [btn("View", "view:" + x.events.findIndex((i) => i.id === e.id))]
        : []),
    ]),
  );
}
function totals(list) {
  return (
    '<div class="grid">' +
    card(
      "Gross receipts",
      sum(
        list.filter((r) => r.cash > 0),
        "cash",
      ),
      "Net cash " + money(sum(list, "cash")) + " · Excludes down payment",
    ) +
    card(unit + " allocated", sum(list, "principal")) +
    (rent ? "" : card("Interest allocated", sum(list, "interest"))) +
    card(
      "Fees allocated",
      sum(list, "fee"),
      "Credit change " + money(sum(list, "unapplied")),
    ) +
    "</div>"
  );
}
function chart() {
  const months = Array.from({ length: 12 }, (_, i) =>
    month(today, i - 11).slice(0, 7),
  );
  const data = months.map((key) =>
    sum(
      model.receipts.filter((r) => r.date.startsWith(key)),
      "amount",
    ),
  );
  const peak = Math.max(1, ...data);
  return `<section><h2>Monthly receipts</h2><p>Gross cash received · Select a month to open its statement</p><div class="bars">${months.map((key, i) => `<button data-do="month:${key}" aria-label="${new Date(key + "-01").toLocaleString("en-US", { month: "short", timeZone: "UTC" })} statement ${key} · ${money(data[i])}"><svg viewBox="0 0 36 100" preserveAspectRatio="none" aria-hidden="true"><rect y="${98 - (96 * data[i]) / peak}" width="36" height="${2 + (96 * data[i]) / peak}" rx="4" fill="currentColor"/></svg>${new Date(key + "-01").toLocaleString("en-US", { month: "short", timeZone: "UTC" })}</button>`).join("")}</div><details><summary>Monthly values</summary>${table(
    ["Month", "Received"],
    months.map((k, i) => [k, money(data[i])]),
  )}</details></section>`;
}
function graceEnd(date) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + a.grace);
  return d.toISOString().slice(0, 10);
}
function payoffView(date = now()) {
  const q = payoff(a, x.events, date);
  show(`<div class="kicker">Hillcrest Ledger · Estimate</div><h2>Payoff estimate</h2>
 <p>${esc(a.buyer)} · ${esc(a.seller)}</p>
 ${form("payoff", field("As of", "date", date, "date"), "Calculate estimate")}
 <div class="quote"><p>Estimated total on ${date}</p><h2>${money(q.gross)}</h2>
 ${table(
   ["Component", "Amount"],
   [
     ["Outstanding principal", money(q.balance)],
     ["Accrued unpaid interest", money(q.interestDue)],
     ["Assessed fees", money(q.feeDue)],
   ],
 )}</div>
 <p>Open credit ${money(q.credit)}. Reconcile it separately before collecting funds. Past installments are already included.</p>
 <p>Monthly accrual at ${a.apr}% APR through maturity only. Includes entries through the selected date. Future estimates assume no further receipts or fees. No daily interest or prepayment charge is modeled. Verify the signed terms before quoting a final amount.</p>
 ${btn("Print / PDF", "print")}`);
}
function explanation(r) {
  const opening = r.before;
  if (r.cash < 0)
    return `<p>Credit before refund ${money(opening.credit)}. Returned ${money(-r.cash)}. Credit left ${money(r.creditAfter)}.</p>`;
  const heading =
    r.kind === "Extra"
      ? "Principal only"
      : r.cash === 0
        ? "Applied from credit"
        : "Payment allocation";
  return `<h3>${heading}</h3>
 ${table(
   ["Component", "Before", "Applied", "Remaining"],
   [
     ["Fees", money(opening.feeDue), money(r.fee), money(r.feeDue)],
     ...(rent
       ? []
       : [
           [
             "Interest",
             money(opening.interestDue),
             money(r.interest),
             money(r.interestDue),
           ],
         ]),
     [
       unit,
       money(rent ? opening.due : opening.balance),
       money(r.principal),
       money(r.balance),
     ],
   ],
 )}
 <p>${r.kind === "Extra" ? "Extra funds reduce principal without advancing the next due date." : "Open fees are covered first, followed by " + (rent ? "billed rent." : "accrued interest and principal.")} ${money(opening.credit)} opening credit · ${money(r.creditAfter)} remaining credit.</p>`;
}

function home() {
  const m = model,
    next = m.forecast[0],
    past = sum(
      m.rows.filter((i) => i.date < today),
      "open",
    );
  const percent = rent
    ? (100 * m.rows.filter((i) => !i.open).length) / a.months
    : 100 * (1 - m.balance / a.principal);
  const points = [
    a.principal,
    ...m.receipts.map((i) => i.balance),
    ...m.forecast.map((i) => i.balance),
  ];
  const curve = points
    .map((v, i) =>
      [
        (i * 500) / (points.length - 1 || 1),
        178 - (150 * v) / (a.principal || 1),
      ].join(","),
    )
    .join(" ");
  return `<section class="hero">${rent ? "" : `<svg role="img" aria-label="Principal by receipt then projected installment" viewBox="0 0 500 200" preserveAspectRatio="none"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#bce4a7" stop-opacity=".45"/><stop offset="1" stop-color="#bce4a7" stop-opacity=".01"/></linearGradient></defs><polygon points="0,200 ${curve} 500,200" fill="url(#wash)"/><polyline points="${curve}" fill="none" stroke="#c6efac" stroke-width="3"/></svg>`}
 <div><small>${rent ? "Rent outstanding" : "Remaining principal"}</small><div class="number">${money(rent ? m.due : m.balance)}</div>
 <progress aria-label="Progress" value="${percent}" max="100"></progress><p>${percent.toFixed(2)}% ${rent ? "of months settled" : "principal repaid · Curve includes projections"}</p></div></section>
 ${actions((rent ? "" : btn("Payoff estimate", "payoff")) + btn("Review installments", "Schedule") + btn("Recovery center", "Manage"))}
 <div class="grid">${card("Currently due", m.due, money(past) + " past due before fees") + card("Outstanding fees", m.feeDue, rent ? "Manual assessments" : money(m.interestDue) + " unpaid interest¹") + card("Next projected payment", next?.payment ?? 0, next ? next.date + " · Includes arrears, excludes fees" : "No future dates")}</div>
 ${totals(m.journal)}<p>Available credit ${money(m.credit)} · Refunded ${money(m.refunded)}</p>${chart()}<section><h2>Recent activity</h2>${history(m.journal.slice(-5).reverse())}</section>
 <p>${rent ? "" : "¹ Accrued interest is included in obligations up to the installment cap. "}IndexedDB · revision ${x.revision} · ${btn("Back up now", "protect")} Browser data can be lost. Keep copies elsewhere.</p><p>${esc(lastCheck())}</p><p id="quota"></p>`;
}
let editIndex, proposal, exportList;
function entry(i) {
  editIndex = i;
  const e = x.events[i] ?? {};
  show(
    "<h2>" +
      (e.id ? "Correct entry" : "Record payment") +
      "</h2>" +
      form(
        "entry",
        `<div class="fields">${select("Entry type", "kind", ["Payment", ...(rent ? [] : ["Extra"]), "Fee", "Apply credit", "Refund"], e.kind) + field("Date", "date", e.date ?? today, "date", 'required max="' + today + '"') + field("Amount ($)", "amount", (e.amount ?? a.installment) / 100) + field("Note or evidence reference", "note", e.note ?? "", "text", 'maxlength="500"')}</div><p>Fee assesses ${money(a.fee)} manually after verified grace (${a.grace} days). Enter that exact amount. Payment collects open fees. Extra is principal only. Available credit today ${money(model.credit)}. Apply credit uses existing funds. Refund records money already returned. Both require a reference.</p><label><input type="checkbox" name="distinct" ${e.distinct ? "checked" : ""}> I verified a separate same-day entry of the same amount against a unique reference in the note.</label>`,
        "Preview allocation",
      ),
  );
}
function review(next, reason, details = "") {
  validate(next);
  proposal = { next, reason, revision: x?.revision };
  show(
    "<h2>Review changes</h2>" +
      details +
      comparison(next) +
      "<p>Effective today. Backdated changes recalculate later receipts. Confirm only after reconciliation.</p>" +
      btn("Confirm & save", "confirm", true),
  );
}
function payments() {
  return `<section><div class="fields">${field("Search date, amount or note", "query", "", "search", "") + select("Filter", "filter", ["All", "Payment", "Extra", "Fee", "Apply credit", "Refund", "Reversed"])}</div><div id="results"></div>${actions(btn("Export CSV", "csv"))}</section>`;
}
function filter() {
  const q = $("[name=query]").value.toLowerCase(),
    type = $("[name=filter]").value;
  const list = x.events
    .filter(
      (e) =>
        (type === "Reversed"
          ? e.void
          : !e.void && (type === "All" || type === e.kind)) &&
        [e.date, e.amount / 100, e.note].join(" ").toLowerCase().includes(q),
    )
    .sort((l, r) => r.date.localeCompare(l.date));
  exportList = list;
  $("#results").innerHTML = table(
    ["Date", "Type", "Amount", "Note", "Details"],
    list.map((e) => [
      e.date,
      e.kind + (e.void ? " · void" : ""),
      money(e.amount),
      esc(e.note),
      btn("View", "view:" + x.events.indexOf(e)),
    ]),
  );
}
function scheduleView(extra = 0) {
  check(extra <= 1e10, "Scenario amount too large");
  const m = replay(a, x.events, today, extra);
  const future = (list) =>
    table(
      ["Due", "Payment", unit, ...(rent ? [] : ["Interest", "Balance"])],
      list.map((r) => [
        r.date,
        money(r.payment),
        money(r.principal),
        ...(rent ? [] : [money(r.interest), money(r.balance)]),
      ]),
    );
  return `<section><h2>Installments to date</h2>${table(
    [
      "Due",
      ...(rent ? [] : ["Opening principal", "Interest charged"]),
      "Scheduled¹",
      "Open",
      "Grace through",
      "Status",
    ],
    m.rows.map((r) => [
      r.date,
      ...(rent ? [] : [money(r.opening), money(r.interest)]),
      money(r.payment),
      money(r.open),
      graceEnd(r.date),
      !r.open
        ? '<span class="badge">Settled</span>'
        : '<span class="badge ' +
          (r.date < today ? "late" : "") +
          '">' +
          (r.open < r.payment ? "Partial · " : "") +
          (r.date < today ? "Past due" : "Due") +
          "</span>",
    ]),
  )}
 <p>¹ Adjusted for actual balance. Grace applies only to fee review.</p><details><summary>Actual activity</summary>${history(m.journal)}</details></section>
 <section><h2>Revised projection</h2><p>${m.forecast.length} payments remaining · ${m.forecast.at(-1)?.date ?? "No future dates"} · Arrears caught up on next due date. Excludes fees and credits.</p>
 ${rent ? "" : form("scenario", field("Additional principal each month ($)", "extra", extra / 100), "Recalculate")}
 ${future(m.forecast)}</section><section><h2>Original schedule</h2>${rent ? future(Array.from({ length: a.months }, (_, i) => ({ date: month(a.start, i), payment: a.installment, principal: a.installment }))) : "<p>Formula " + money(scheduledPayment(a.principal, a.apr, a.months)) + " · Contract " + money(a.installment) + "</p>" + future(schedule(a).map((r, i) => ({ ...r, date: month(a.start, i) })))}</section>`;
}
function report(period = today.slice(0, 7)) {
  check(
    /^(19|20|21|22)\d{2}(-(?:0[1-9]|1[0-2]))?$/.test(period),
    "Invalid reporting period",
  );
  const end =
    period.length === 4
      ? period + "-12-31"
      : new Date(Date.UTC(+period.slice(0, 4), +period.slice(5), 0))
          .toISOString()
          .slice(0, 10);
  const m = replay(a, x.events, end > today ? today : end);
  exportList = m.journal.filter((e) => e.date.startsWith(period));
  return `<section><div class="kicker">Hillcrest Ledger · Cash activity</div><h2>Statement · ${period}</h2><p>${esc(a.buyer)} / ${esc(a.seller)} · ${a.mode}</p>
 ${form("period", actions(select("Period", "range", ["Month", "Year"], period.length === 4 ? "Year" : "Month") + field("Month in period", "period", period.length === 4 ? period + "-01" : period, "month")), "Show report")}
 ${totals(exportList)}<p>As of ${end > today ? today : end} · ${money(m.credit)} available credit · ${money(m.due)} due plus ${money(m.feeDue)} fees ${rent ? "" : " · " + money(m.balance) + " principal outstanding"}</p>
 ${history(exportList, false)}${actions(btn("Print / Save PDF", "print") + btn("Export CSV", "csv"))}<small>Cash receipts for recordkeeping only. Verify against evidence and consult a tax professional.</small></section>`;
}
function lastCheck() {
  try {
    const info = JSON.parse(localStorage.getItem(db.name + "-checked"));
    if (info && x?.seal && info.seal === x.seal && info.revision === x.revision)
      return "Matching backup verified " + new Date(info.at).toLocaleString();
  } catch {}
  return "No matching backup verified for this revision.";
}
async function verify(result) {
  const current = x;
  const digest = await seal(result);
  check(
    !result.seal || digest === result.seal,
    "Backup content checksum mismatch",
  );
  check(current === x, "Ledger changed during check");
  const match = x?.seal === digest && result.revision === x.revision;
  if (match)
    localStorage.setItem(
      db.name + "-checked",
      JSON.stringify({ at: Date.now(), revision: x.revision, seal: digest }),
    );
  if ($("#lastCheck")) $("#lastCheck").textContent = lastCheck();
  show(
    "<h2>Backup checked</h2><p>Checksum, records and document signatures passed. " +
      (match
        ? "Matches the current revision."
        : "Different revision or ledger. No data changed.") +
      "</p>" +
      comparison(result),
  );
}
function recovery() {
  return `<section><h2>Recovery center</h2><p id="lastCheck">${esc(lastCheck())}</p><p>Keep encrypted external copies. Only encrypted backups are password protected. Ordinary exports are plain text. Only the separate vault encrypts local records. Use this preview with fictional data only.</p>
 ${actions((x ? btn("Encrypted backup", "protect", true) + btn("Download backup", "backup") : "") + btn("Scan legacy storage", "scan") + btn("Snapshots", "snapshots"))}
 ${field("Verify backup without restoring", "verify", "", "file", 'accept=".json"')}
 ${field("Preview backup or original JSON export", "restore", "", "file", 'accept=".json"')}
 <p>${vault ? '<a href="./">Leave encrypted vault</a>' : '<a href="?vault">Open separate encrypted vault</a>'}</p><div id="recovery"></div></section>`;
}
function manage() {
  return `<section><h2>Agreement</h2>${comparison(x)}<p>${rules}</p>${btn("Edit agreement", "settings")}
 <details><summary>Audit history</summary>${x.audit
   .slice()
   .reverse()
   .map((i) => "<p>" + esc(i) + "</p>")
   .join("")}</details></section>
 <section><h2>Documents</h2><p>Download only. Open trusted files in a safe viewer. Maximum 5 MB each.</p>
 ${field("Add PDF, JPEG or PNG", "file", "", "file", 'accept=".pdf,.jpg,.jpeg,.png"')}
 ${x.docs.map((d, i) => actions(btn("Download " + esc(d.name), "doc:" + i))).join("")}</section>${recovery()}
 <section><h2>Device storage</h2><p id="quota">Checking…</p>${actions(btn("Request persistence", "persist") + btn("Check for updates", "update"))}
 <p>Hillcrest Ledger 2.0 · Bayleaf Automations · Local preview · ${demo ? '<a href="./">Leave demo</a>' : '<a href="?demo">Open fictional demo</a>'}</p></section>`;
}
async function health() {
  const el = $("#quota");
  if (!el) return;
  try {
    const stats = await navigator.storage.estimate();
    const low =
      stats.usage > stats.quota * 0.8 ||
      stats.quota - stats.usage <
        Math.max(20000000, JSON.stringify(x).length * 3);
    if (low) {
      el.setAttribute("role", "alert");
      el.className = "warning";
    }
    el.textContent =
      (low
        ? "Low storage. Verify an external backup before further changes. "
        : "") +
      `Origin usage ${(stats.usage / 1e6).toFixed(1)} MB of ${Math.floor(stats.quota / 1e6)} MB · ${(await navigator.storage.persisted()) ? "Persistent" : "Best effort"} · Keep external backups`;
  } catch {
    el.textContent = "Storage estimates unavailable";
  }
}
function render() {
  today = now();
  $("#status").textContent = "";
  const tabs = ["Home", "Payments", "Schedule", "Reports", "Manage"];
  $("nav").innerHTML = x
    ? tabs
        .map((t) =>
          btn(t, t).replace(
            "<button",
            "<button " + (page === t ? 'aria-current="page"' : ""),
          ),
        )
        .join("")
    : "";
  if (!x) {
    main.innerHTML = `<div class="bar"><h1>Start your ledger</h1><a href="?demo">Explore fictional demo</a></div><section><h2>What are you tracking?</h2><p>No ledger found in this browser namespace. If you expected records, check your device, origin, profile and backups before creating anything.</p>
 ${actions(btn("Seller financing", "new:Sale", true) + btn("Private loan", "new:Loan") + btn("Rental", "new:Rent"))}</section>${recovery()}`;
    return;
  }
  a = x.a;
  rent = a.mode === "Rent";
  unit = rent ? "Rent" : "Principal";
  model = replay(a, x.events, today);
  main.innerHTML =
    `<div class="bar"><div><div class="kicker">${vault ? "Encrypted vault" : demo ? "Fictional demo" : "Preview"} / ${a.mode} · ${today}</div><h1>${page === "Home" ? "Overview" : page}</h1><small>${esc(a.buyer)} · ${esc(a.seller)}</small></div>${btn("＋ Record payment", "add", true)}</div>` +
    {
      Home: home,
      Payments: payments,
      Schedule: scheduleView,
      Reports: report,
      Manage: manage,
    }[page]();
  if (page === "Payments") filter();
  health();
}
let locked;
function passwordDialog(create) {
  show(
    "<h2>" +
      (create ? "Encrypted backup" : "Unlock backup") +
      "</h2><p>Keep your passphrase separately. Lost passphrases cannot be recovered.</p>" +
      form(
        create ? "protect" : "unlock",
        field(
          "Passphrase",
          "password",
          "",
          "password",
          create
            ? 'required minlength="12" autocomplete="new-password"'
            : 'required autocomplete="off"',
        ) +
          (create
            ? field(
                "Confirm passphrase",
                "confirm",
                "",
                "password",
                'required autocomplete="new-password"',
              )
            : ""),
        create ? "Encrypt and download" : "Preview backup",
      ),
  );
}
async function submit(f) {
  const v = values(f);
  if (f.id === "payoff") return payoffView(v.date);
  if (["createVault", "openVault"].includes(f.id)) {
    const create = f.id === "createVault";
    if (create) check(v.password === v.confirm, "Passphrases do not match");
    await openVault(db, v.password, create);
    f.reset();
    vaultOpen = true;
    resetLock();
    $("#lock").hidden = false;
    return loadCurrent().catch(unavailable);
  }
  if (f.id === "protect" || f.id === "unlock") {
    const previous = x;
    const create = f.id === "protect";
    if (create) check(v.password === v.confirm, "Passphrases do not match");
    const result = create
      ? await protect(x, v.password)
      : await unlock(locked, v.password);
    if (!f.isConnected || !modal.open) return;
    check(x === previous, "Ledger changed. Reopen backup.");
    f.reset();
    if (create) {
      download(
        "hillcrest-" + today + "-r" + x.revision + ".locked.json",
        result,
      );
      modal.close();
      return;
    }
    return verifyOnly
      ? verify(result)
      : restore(result, "Restore encrypted backup");
  }
  if (f.id === "agreement") {
    if (v.mode !== "Rent") cents(v.apr);
    const price = cents(v.price ?? 0),
      down = cents(v.down ?? 0);
    const t = {
      mode: v.mode,
      price,
      down,
      principal: price - down,
      buyer: v.buyer,
      seller: v.seller,
      months: +v.months,
      apr: +v.apr || 0,
      start: v.start,
      grace: +v.grace,
      fee: cents(v.fee),
      installment: cents(v.installment),
    };
    const next = x ? structuredClone(x) : blank(t);
    next.a = t;
    review(
      next,
      "Agreement " + JSON.stringify(t),
      x ? "<p>Recalculates the entire history.</p>" : "",
    );
  }
  if (f.id === "entry") {
    check(v.date <= now(), "Future entries are not supported");
    const next = structuredClone(x);
    const old = next.events[editIndex];
    if (old) old.void = true;
    const e = {
      ...v,
      distinct: v.distinct === "on",
      id: crypto.randomUUID(),
      amount: cents(v.amount),
    };
    if (old) next.events.splice(editIndex + 1, 0, e);
    else next.events.push(e);
    const m = replay(a, next.events, now()),
      r = m.journal.find((i) => i.id === e.id);
    review(
      next,
      (old ? "Correct " + old.id + " → " : "Record ") + e.id,
      `<p>${e.date} · ${e.kind} ${money(e.amount)} · ${esc(e.note)}</p>` +
        (r
          ? history([r], false) + explanation(r)
          : "<p>Fee increases outstanding charges. No cash received. Verify eligibility and check for a prior assessment on this installment.</p>"),
    );
  }
  if (f.id === "scenario")
    f.closest("section").parentElement.innerHTML =
      $(".bar").outerHTML + scheduleView(cents(v.extra));
  if (f.id === "period")
    f.closest("section").outerHTML = report(
      v.range === "Year" ? v.period.slice(0, 4) : v.period,
    );
}
let snapshotList, rawReport;
async function restore(next, description, info = "") {
  const previous = x;
  check(
    !next.seal || (await seal(next)) === next.seal,
    "Revision checksum mismatch",
  );
  check(previous === x, "Ledger changed");
  validate(next);
  check(
    !x ||
      JSON.stringify([x.a, x.events, x.docs]) !==
        JSON.stringify([next.a, next.events, next.docs]),
    "Identical records already present",
  );
  if (x) {
    check(
      !description.startsWith("Legacy"),
      "Legacy import requires an unused ledger. Compare against existing records first.",
    );
    info +=
      "<h3>Current ledger</h3>" +
      comparison(x) +
      "<p>Replaces all active records. An automatic snapshot retains the previous revision.</p>";
  }
  review(structuredClone(next), description, info + "<h3>Incoming ledger</h3>");
}
async function legacy(raw) {
  rawReport = {
    raw,
    warning: "Missing receipts must be reconstructed from verified evidence.",
  };
  try {
    check(
      !raw.errors?.length,
      "Legacy read errors. Inspect the recovery report before import.",
    );
    check(
      !raw.orphans?.length,
      "Unindexed document contents found. Preserve the report and reconcile the document index first.",
    );
    const { x: next, missing } = migrate(raw);
    rawReport.missing = missing;
    const detail = `<p>Missing documents (${missing.length}) ${esc(missing.join(", "))}. Read errors ${esc(raw.errors?.length ?? 0)}. Verify all receipts and late flags. Missing payments require evidence.</p>`;
    $("#recovery").innerHTML = detail + btn("Download recovery report", "raw");
    await restore(
      next,
      "Legacy import",
      detail + history(replay(next.a, next.events, today).receipts, false),
    );
  } catch (e) {
    rawReport.error = String(e);
    $("#recovery").innerHTML =
      "<p>Import blocked. Missing or inconsistent records. Preserve the report for reconciliation.</p>" +
      btn("Download recovery report", "raw");
    throw e;
  }
}
async function click(k) {
  const [key, index] = k.split(":");
  if (["Home", "Payments", "Schedule", "Reports", "Manage"].includes(key)) {
    page = key;
    render();
    const heading = $("h1");
    heading.tabIndex = -1;
    heading.focus();
    window.scrollTo(0, 0);
    return;
  }
  const e = x?.events[index];
  switch (key) {
    case "new":
      return setup(index);
    case "settings":
      return setup(a.mode, true);
    case "payoff":
      return payoffView();
    case "month": {
      await click("Reports");
      $("main section").outerHTML = report(index);
      return;
    }
    case "add":
      return entry();
    case "edit":
      return entry(+index);
    case "confirm":
      check(proposal.revision === x?.revision, "Stale preview");
      return save(proposal.next, proposal.reason);
    case "view": {
      const receipt = model.journal.find((r) => r.id === e.id);
      show(
        `<div class="kicker">Hillcrest Ledger · Revision ${x.revision}</div><h2>${e.void ? "Reversed" : receipt ? (receipt.cash > 0 ? "Payment receipt" : e.kind) : "Fee assessment"}</h2><p>${esc(a.buyer)} / ${esc(a.seller)}</p><p>${e.date} · ${money(e.amount)} · ${esc(e.id)}</p><p>${esc(e.note)}</p>` +
          (receipt ? history([receipt], false) + explanation(receipt) : "") +
          actions(
            btn("Print / PDF", "print") +
              (e.void
                ? ""
                : btn("Correct", "edit:" + index) +
                  btn("Reverse", "void:" + index)),
          ),
      );
      return;
    }
    case "void": {
      const n = structuredClone(x);
      n.events[index].void = true;
      return review(
        n,
        "Reverse " + e.id,
        "Reverse " + money(e.amount) + " on " + e.date + "?",
      );
    }
    case "print":
      return window.print();
    case "csv": {
      const rows =
        page === "Reports"
          ? [
              [
                "Date",
                "Type",
                "Cash",
                unit,
                ...(rent ? [] : ["Interest"]),
                "Fee",
                "Credit change",
                "Note",
              ],
              ...exportList.map((r) => [
                r.date,
                r.kind,
                ...[
                  r.cash,
                  r.principal,
                  ...(rent ? [] : [r.interest]),
                  r.fee,
                  r.unapplied,
                ].map((n) => n / 100),
                r.note,
              ]),
            ]
          : [
              ["Date", "Kind", "Amount", "Reversed", "Note", "ID"],
              ...exportList.map((r) => [
                r.date,
                r.kind,
                (r.amount / 100).toFixed(2),
                !!r.void,
                r.note,
                r.id,
              ]),
            ];
      return download("ledger.csv", csv(rows), "text/csv");
    }
    case "protect":
      return passwordDialog(true);
    case "backup":
      return download(
        "hillcrest-" + today + "-r" + x.revision + ".json",
        await pack(x),
      );
    case "persist":
      check(
        await navigator.storage?.persist?.(),
        "Persistence unavailable or declined",
      );
      return health();
    case "doc": {
      const d = x.docs[index],
        mime = documentCheck(d);
      return download(
        "document-" + index + "." + mime.split("/")[1],
        Uint8Array.from(atob(d.data.split(",")[1]), (c) => c.charCodeAt(0)),
        mime,
      );
    }
    case "scan":
      check(!demo, "Leave demo before scanning");
      return legacy(await inspectLegacy());
    case "raw":
      return download("private-recovery.json", JSON.stringify(rawReport));
    case "snapshots":
      snapshotList = await snapshotIndex(db);
      show(
        "<h2>Previous revisions</h2>" +
          (snapshotList
            .map((s, i) =>
              actions(
                btn("Review revision " + esc(s.revision), "snapshot:" + i),
              ),
            )
            .join("") || "No snapshots yet."),
      );
      return;
    case "snapshot":
      return restore(
        await readSnapshot(db, snapshotList[index]),
        "Restore revision " + esc(snapshotList[index].revision),
      );
    case "update":
      check(update, "Offline worker unavailable");
      await update.update();
      if (update.waiting) {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => location.reload(),
          { once: true },
        );
        update.waiting.postMessage("activate");
      } else
        message("No waiting version. Check again after installation finishes.");
  }
}
async function change(input) {
  if (input.name === "filter") return filter();
  const file = input.files?.[0];
  if (!file) return;
  input.value = "";
  const previous = x;
  if (["verify", "restore"].includes(input.name)) {
    verifyOnly = input.name === "verify";
    const s = await file.text(),
      b = JSON.parse(s);
    check(x === previous, "Ledger changed");
    if (b.format === "Hillcrest/locked/1") {
      locked = b;
      return passwordDialog(false);
    }
    if (b.app === "hillcrest-ledger") {
      check(!verifyOnly, "Select a versioned Hillcrest backup");
      return legacy(b);
    }
    const restored = await unpack(s);
    check(x === previous, "Ledger changed");
    return verifyOnly
      ? verify(restored)
      : restore(restored, "Restore JSON backup");
  }
  check(file.size <= 5000000, "Maximum 5 MB");
  const reader = new FileReader();
  const data = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  check(x === previous, "Ledger changed");
  const n = structuredClone(x);
  n.docs.push({ name: file.name, data });
  await save(n, "Attach " + file.name);
}
async function guard(fn) {
  try {
    await fn();
  } catch (e) {
    message(
      String(e) + " · Check data and reload before retrying a failed write.",
    );
  }
}
modal.addEventListener("close", () => {
  if (!modal.open) {
    locked = undefined;
    $("article").replaceChildren();
  }
});
$("#close").onclick = () => modal.close();
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").textContent = dark ? "Light mode" : "Dark mode";
}
$("#theme").onclick = () =>
  guard(() => {
    theme(!document.documentElement.classList.contains("dark"));
    localStorage.setItem("hl2-theme", document.documentElement.className);
  });
guard(() => theme(localStorage.getItem("hl2-theme") === "dark"));
document.onclick = (e) => {
  const k = e.target.closest("button[data-do]")?.dataset.do;
  if (k) guard(() => click(k));
};
document.onsubmit = (e) => {
  e.preventDefault();
  guard(() => submit(e.target));
};
document.oninput = (e) => {
  if (e.target.name === "query") filter();
};
document.onchange = (e) => guard(() => change(e.target));
async function boot() {
  today = now();
  if (vault) {
    db = await openLedger("hillcrest-v2-vault");
    const create = !(await vaultHeader(db));
    main.innerHTML =
      "<section><h1>Encrypted vault</h1><p>Separate storage on this device. Existing ledgers stay unchanged. Use fictional data. Keep an independent encrypted backup and store the passphrase safely. Lost passphrases cannot be reset. Locks after five minutes of inactivity.</p>" +
      form(
        create ? "createVault" : "openVault",
        field(
          "Vault passphrase",
          "password",
          "",
          "password",
          create
            ? 'required minlength="12" autocomplete="new-password"'
            : 'required autocomplete="off"',
        ) +
          (create
            ? field(
                "Repeat passphrase",
                "confirm",
                "",
                "password",
                'required autocomplete="new-password"',
              )
            : ""),
        create ? "Create vault" : "Unlock vault",
      ) +
      '<p><a href="./">Return to preview</a></p></section>';
    return;
  }
  db = await openLedger(demo ? "hillcrest-v2-demo" : "hillcrest-v2-preview");
  return loadCurrent();
}
async function loadCurrent() {
  x = await readLedger(db);
  if (x === null)
    check(
      !(await snapshotIndex(db)).length,
      "Current record missing with snapshots present",
    );
  if (x !== null) {
    validate(x);
    check(
      x.events.every((e) => e.date <= today),
      "Future records detected. Verify device clock",
    );
    check(
      !x.seal || (await seal(x)) === x.seal,
      "Storage integrity check failed",
    );
    check(Number.isSafeInteger(x.revision) && x.revision > 0);
  }
  if (!x && demo) {
    const start = month(today.slice(0, 8) + "01", -17);
    const n = blank({
      ...legacyTerms,
      buyer: "Sample buyer",
      seller: "Sample seller",
      start,
    });
    for (let i = 0; i < 18; i++)
      n.events.push({
        date: month(start, i),
        kind: "Payment",
        amount: 37239,
        id: String(i + 1),
        note: "Fictional receipt",
      });
    await save(n, "Fictional demo");
  }
  render();
}
function lock() {
  if (!vaultOpen) return;
  document.body.replaceChildren();
  location.reload();
}
function resetLock() {
  if (!vaultOpen) return;
  clearTimeout(lockTimer);
  lockTimer = setTimeout(lock, 300000);
}
$("#lock").onclick = lock;
for (const event of ["pointerdown", "keydown", "input"])
  document.addEventListener(event, resetLock);
window.addEventListener("pageshow", (e) => {
  if (e.persisted && vaultOpen) lock();
});
boot().catch(unavailable);
async function unavailable(e) {
  main.textContent =
    "Ledger unavailable. Preserve browser data and check backups. " + String(e);
  if (!db || (vault && !vaultOpen)) return;
  try {
    const list = await snapshotIndex(db);
    for (const entry of list) {
      try {
        const previous = await readSnapshot(db, entry);
        validate(previous);
        if (previous.seal && previous.seal !== (await seal(previous))) continue;
        const link = document.createElement("button");
        link.textContent = "Export recovery revision " + previous.revision;
        link.onclick = () =>
          guard(async () =>
            download(
              "recovered.json",
              await pack(await readSnapshot(db, entry)),
            ),
          );
        main.append(link);
      } catch {
        message("One or more damaged snapshots cannot be exported.");
      }
    }
  } catch {
    message("Cannot read snapshots. Do not clear storage.");
  }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && x && model && !modal.open && today !== now())
    render();
});
if ("serviceWorker" in navigator)
  guard(async () => {
    update = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
  });
