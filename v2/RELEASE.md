# Hillcrest Ledger 2.0 release review

**Decision — fictional preview only. Production blocked.** No deployment, main update, real migration, history rewrite or change of repository visibility was performed. The original hosted application and its public source exposure remain separate concerns.

## Evidence

Development history begins with verified b786a40 and 42ebb91. Implementation milestones include 771737c (accounting), e44107b (records), 3db44fd (app), 31e2068 (checksums and browser tests), b4aa84d (recovery and hardening) and b5dd493 (legacy guard and independent reference). See [setup](README.md) for reproducible commands.

Executed in Linux with Node 24.22.3, Python 3.12, Playwright 1.62.0, Chromium 156.0.8078.79 and axe-core 4.14.1. Fictional fixtures only.

| Check | Observed |
|---|---|
| Node regressions | 44 passed, 0 failed. Includes BigInt comparisons across five rates, month-end, missed and partial payments, extra principal, credit, maturity, fees, rental, malformed inputs, checksum, CSV and document cases. |
| Python Decimal | All 180 rows matched in principal, interest, payment and closing balance. Formula $372.052099248…, final $203.60. |
| Chromium workflow | Passed demo isolation, three onboarding modes, offline reload and payment, annual report, correction, reversal, attachment backup/restore, legacy scan and import, preserved source, stale-tab rejection, fail-closed corruption and snapshot export. |
| Storage faults | Two simultaneous writes yielded one winner. Aborted transaction preserved prior revision. Version 1 stores survived opening at version 2. Injected read-back error rejected a committed save. |
| Accessibility and layout | No axe violations on five demo sections at 360 and 1280 CSS pixels in the tested light theme. No page-level horizontal overflow. Scroll focus issue fixed. Desktop screenshot reviewed and wrapped balance corrected. Printed annual PDF text inspected. |
| Installation | Initial incognito check reported in-incognito. Separate disposable persistent profile returned no Chromium installability errors, installed via DevTools protocol and opened the installed shell offline. |

Additional isolated staging drill with tests/resilience.py

- A sibling page remained outside the worker scope. A stale update prompted a change to reload HTTP assets at worker installation. A changed shell then activated through Manage, rolled back with a fresh cache suffix and retained the sample balance across both changes.
- Dark-theme axe scans passed on the five sections and the payment dialog. No physical mobile or assistive technology session was performed.
- Validation, IndexedDB commit and verified read of 10,000 synthetic events took 56 ms in one Chromium run without documents. This is one local sample, excluding UI rendering. The browser ignored the DevTools quota override in both profile types. That override test remains skipped. A separate browser storage bucket enforced the quota in the follow-up drill.

## Follow-up to the 86-point preview

- fca370d and 63b17d9 add verified same-day receipts, explicit credit movements, encrypted portable backups and additional tests. Python Decimal matched 1,736 allocations and closing balances across 32 seeded irregular histories, including skipped periods, split receipts, fees and extra principal.
- At 360 CSS pixels the duplicate guard blocked a matching receipt until acknowledgment. Two $100 receipts, $60 applied credit and a $20 refund yielded $180 net cash and $20 open credit. The February statement and CSV kept the refund negative. An encrypted restore in a fresh profile reproduced the attachment bytes. A fictional PNG with random padding near 4.9 MB took 1.31 seconds from file selection through commit and visible rendering on this machine. This measures storage and rendering of the document list, not decoding file contents.
- A 1 MiB Chromium storage bucket rejected an oversized write. The previous revision and snapshot count survived. Closing a tab during an open transaction preserved the prior record. These tests do not simulate OS power loss. The 10,000-event validation and storage rerun took 80 ms. Production device performance remains unknown.
- The five points gained cover quota recovery, irregular accounting verification, receipt matching, credit resolution and document performance. No extra security points were assigned for export encryption because the remaining deductions concern device and host exposure.

## Follow-up to the 91-point preview

- bef59de, 17b9b66, 8cb81b4 and c2e63b7 introduce the separate vault, shared document storage, explicit backup verification, payoff and allocation explanations, updated touch controls, orphan detection and clearing of stale confirmations.
- A run of 15 revisions retained ten snapshots and only two active file objects. The old object rotated out. Schema 2 inline data survived upgrade and the earlier inline snapshot was readable after a test simulated missing shared contents. A mock storage bridge exposed an unindexed file. The actual host remains unverified.
- The vault test checked creation, manual lock, wrong password rejection, successful unlock, encrypted stored files and snapshots, restoration and backup verification becoming stale after a change. This is functional coverage, not a cryptographic audit. Plain preview storage remains available. Active sessions still require a trusted origin.
- The usability suite exercised keyboard activation, dialog naming, focus restoration, touch navigation, chart-to-statement selection, four viewport widths (320, 390, 768 and 1280 CSS pixels) and receipt and payoff PDF text. It caught chart hit-target and accessible-name issues, subsequently fixed. No real screen-reader or physical-device session was available.
- A repeated credit workflow exposed a stale status race. The previous success notice is cleared on opening dialogs and before writes. The workflow now waits for the current dialog to close and verification to complete before reloading.

## Engineering score

This is a provisional evidence-based engineering judgment. The 95-point threshold is unmet. A confirmed critical financial, data-loss or privacy issue vetoes release even at a higher score.

| Area | Score | Deductions |
|---|---:|---|
| Integrity and recovery | 24/25 | −1 untested real host bridge. The repeated snapshot file copies have been removed. |
| Financial accuracy | 23/25 | −2 unverified contract conventions and fee eligibility. |
| Interface and usability | 13/15 | −1 no screen-reader session, −1 no end-user pilot. |
| Functional completeness | 15/15 | Both previously identified workflow gaps passed browser verification. |
| Security and privacy | 9/10 | −1 same-origin trust, production headers and historical exposure review outstanding. Use the optional encrypted vault for local protection. |
| Mobile, offline and performance | 9/10 | −1 physical mobile browsers untested. |
| **Total** | **93/100** | **Hold** |

See the [owner verification sheet](ACCEPTANCE.md) for the exact agreement, recovery and pilot checks.

## Required before production consideration

1. Verify the signed first due date, amount, interest basis, partial and early payment rules, accrual after maturity, fee amount and eligibility, grace counting, allocation order, credits and final payment. Adjust the engine and repeat reference checks if they differ.
2. Identify the original device, browser profile, exact origin and availability of the host storage API. Secure the original backups and evidence privately. Obtain authorization before accessing or migrating real records. Resolve discrepancies and document missing receipts without inference.
3. Close the above test and product gaps with target-browser, accessibility, quota, performance and recovery drills. Verify same-origin security and production headers. Rehearse an update and rollback using only isolated fictional data. Rescore from evidence.
4. Seek deployment approval only when the target is met and critical issues are cleared. Follow [operations](OPERATIONS.md).
