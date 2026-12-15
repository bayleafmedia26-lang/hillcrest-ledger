# Hillcrest Ledger 2.0 release review

**Decision — fictional preview only. Production blocked.** No deployment, main update, real migration, history rewrite or change of repository visibility was performed. The original hosted application and its public source exposure remain separate concerns.

## Evidence

Development history begins with verified b786a40 and 42ebb91. Implementation milestones include 771737c (accounting), e44107b (records), 3db44fd (app), 31e2068 (checksums and browser tests), b4aa84d (recovery and hardening) and b5dd493 (legacy guard and independent reference). See [setup](README.md) for reproducible commands.

Executed in Linux with Node 24.22.3, Python 3.12, Playwright 1.62.0, Chromium 156.0.8078.79 and axe-core 4.14.1. Fictional fixtures only.

| Check | Observed |
|---|---|
| Node regressions | 36 passed, 0 failed. Includes BigInt comparisons across five rates, month-end, missed and partial payments, extra principal, credit, maturity, fees, rental, malformed inputs, checksum, CSV and document cases. |
| Python Decimal | All 180 rows matched in principal, interest, payment and closing balance. Formula $372.052099248…, final $203.60. |
| Chromium workflow | Passed demo isolation, three onboarding modes, offline reload and payment, annual report, correction, reversal, attachment backup/restore, legacy scan and import, preserved source, stale-tab rejection, fail-closed corruption and snapshot export. |
| Storage faults | Two simultaneous writes yielded one winner. Aborted transaction preserved prior revision. Version 1 stores survived opening at version 2. Injected read-back error rejected a committed save. |
| Accessibility and layout | No axe violations on five demo sections at 360 and 1280 CSS pixels in the tested light theme. No page-level horizontal overflow. Scroll focus issue fixed. Desktop screenshot reviewed and wrapped balance corrected. Printed annual PDF text inspected. |
| Installation | Initial incognito check reported in-incognito. Separate disposable persistent profile returned no Chromium installability errors, installed via DevTools protocol and opened the installed shell offline. |

Additional isolated staging drill with tests/resilience.py

- A sibling page remained outside the worker scope. A stale update prompted a change to reload HTTP assets at worker installation. A changed shell then activated through Manage, rolled back with a fresh cache suffix and retained the sample balance across both changes.
- Dark-theme axe scans passed on the five sections and the payment dialog. No physical mobile or assistive technology session was performed.
- Validation, IndexedDB commit and verified read of 10,000 synthetic events took 56 ms in one Chromium run without documents. This is one local sample, excluding UI rendering. The browser ignored the DevTools quota override in both profile types. The quota drill is explicitly skipped and receives no credit.

## Engineering score

This is a provisional evidence-based engineering judgment. The 95-point threshold is unmet. A confirmed critical financial, data-loss or privacy issue vetoes release even at a higher score.

| Area | Score | Deductions |
|---|---:|---|
| Integrity and recovery | 22/25 | −1 untested real host bridge, −1 no OS crash or actual quota exhaustion drill, −1 bounded whole-record snapshots increase disk and memory pressure. |
| Financial accuracy | 22/25 | −2 unverified contract conventions and fee eligibility, −1 independent oracle covers original amortization more thoroughly than irregular event combinations. |
| Interface and usability | 13/15 | −1 no screen-reader session, −1 no end-user pilot. |
| Functional completeness | 13/15 | −1 same-date equal receipts need reconciliation outside the duplicate guard, −1 credits tracked without subsequent application or refund workflow. |
| Security and privacy | 8/10 | −1 local plaintext and same-origin trust, −1 production headers and exposure review outstanding. |
| Mobile, offline and performance | 8/10 | −1 physical mobile browsers untested, −1 large document and rendering performance unmeasured. |
| **Total** | **86/100** | **Hold** |

## Required before production consideration

1. Verify the signed first due date, amount, interest basis, partial and early payment rules, accrual after maturity, fee amount and eligibility, grace counting, allocation order, credits and final payment. Adjust the engine and repeat reference checks if they differ.
2. Identify the original device, browser profile, exact origin and availability of the host storage API. Secure the original backups and evidence privately. Obtain authorization before accessing or migrating real records. Resolve discrepancies and document missing receipts without inference.
3. Close the above test and product gaps with target-browser, accessibility, quota, performance and recovery drills. Verify same-origin security and production headers. Rehearse an update and rollback using only isolated fictional data. Rescore from evidence.
4. Seek deployment approval only when the target is met and critical issues are cleared. Follow [operations](OPERATIONS.md).
