# Hillcrest Ledger 2.0

Local-first personal ledger by Bayleaf Automations. Development preview only. Use fictional data. Production remains separate. See [release evidence and gates](RELEASE.md), [design, calculations and audit](DESIGN.md), [recovery and deployment](OPERATIONS.md) and [business assessment](OPPORTUNITY.md).

## Run

From the repository root on redevelopment/v2, with Python 3 installed, run

    python -m http.server 8077 --bind 127.0.0.1 --directory v2

Open http://127.0.0.1:8077/?demo for the fictional example or http://127.0.0.1:8077/ for onboarding. Use localhost or HTTPS for service workers and Web Crypto. Do not serve the old repository root. Keep host, scheme and port stable. No build step, cloud login, application dependencies or paid service required.

Install from a compatible browser's app menu after the first online load. The installed start URL opens the regular preview, even when installing from the demo. Reopen ?demo for the sample database. The two databases share browser quota. Offline access requires initial shell caching.

## Encrypted vault and recovery

Open http://127.0.0.1:8077/?vault to create or unlock a separate encrypted ledger. The ordinary preview, installed start screen and fictional demo keep their original databases. Existing data is never automatically converted. Save the vault URL. Use a strong unique passphrase and keep a separate encrypted external backup. There is no password reset. Lock manually before leaving the device. A five-minute idle timer also reloads the app. Browser background throttling can delay timers.

Use Recovery center → Verify backup without restoring to check a file. The verification timestamp appears only for a matching revision and content. A download by itself is unverified. Test restoration in a separate profile as well. Read the [owner verification sheet](ACCEPTANCE.md) before any production decision.

## User guide

1. Choose seller financing, private loan or rent. Enter both parties, first due date, term, payment and any applicable fees. Check the calculation assumptions and review before confirming. Use one agreement per browser profile and origin. Editing terms recalculates history.
2. Home shows the local date, actual cash, arrears and projections. The line uses one step per receipt then per projected installment. The monthly chart uses calendar months. The down payment is separate from installment receipts. The next projection excludes fees. An exhausted schedule can still have an unpaid balance.
   Select a monthly chart bar to open that statement. Payoff estimate replays entries through a selected date. It assumes no further receipts or fees beyond recorded events. Open credit stays separate. Verify all contractual adjustments before quoting a payoff.
3. Record payment takes the full amount received. A smaller amount is a partial receipt. Use Fee to assess an authorized charge separately, then Payment to collect it. Review the grace date and earlier charges first. Use Extra only for principal with open charges cleared. Record a reference in the note. Check the allocation before confirming. Wait for verified status. If uncertain, reload and search before retrying.
   - For a legitimate matching receipt, use its own unique reference and check the separate-entry box. Never use this to bypass a suspected duplicate.
   - Apply credit uses funds already received. Refund records money you have already returned outside the app. Supply a reference for each. Gross receipts count incoming cash. Net cash deducts refunds. Credit use affects allocations without increasing cash.
4. Payments searches notes, amounts and dates. View a receipt to print, correct or reverse it. Corrections retain the voided row. Use Reversed for those entries and Manage for the audit trail. Export the current filter as CSV.
5. Schedule separates actual obligations, receipts, forecasts and original schedule. Recalculate a hypothetical monthly extra without saving it. Reports uses a month or its calendar year, capped at today. Use the print dialog for PDF or export receipt rows to CSV. These are recordkeeping aids. Consult qualified tax and legal professionals.
6. Manage shows agreement, documents, device quota, persistence, snapshots and updates. Theme preference is local to the origin. Choose Encrypted backup after every change. Store its passphrase separately. Download backup produces ordinary plaintext JSON. A downloaded backup is only proven useful after a successful test restore.

## Verification

Use Node 24 and Python Playwright with a compatible /usr/bin/chromium on Linux. With the server running, execute from the repository root

    node --test --test-isolation=none v2/tests/*.mjs
    python v2/tests/reference.py
    python -m pip install playwright==1.62.0
    npm install --prefix /tmp/hltools axe-core@4.14.1
    AXE=/tmp/hltools/node_modules/axe-core/axe.min.js python v2/tests/browser.py
    python v2/tests/install.py
    python v2/tests/credits.py
    python v2/tests/vault.py
    AXE=/tmp/hltools/node_modules/axe-core/axe.min.js python v2/tests/usability.py
    python v2/tests/storage_faults.py
    AXE=/tmp/hltools/node_modules/axe-core/axe.min.js python v2/tests/resilience.py

Run in a disposable test environment. The browser scripts use isolated profiles and unsandboxed headless Chromium for this container. Use trusted local test assets only. The browser scripts write fictional screenshots and PDFs in /tmp. The usability script requires pdftotext from Poppler. The installation script requires Chromium's experimental PWA protocol. Omitting AXE skips accessibility checks.
