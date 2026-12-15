# Design, audit and accounting specification

## Recovery audit

Verified development tip 42ebb91ec653dd8c468028b88ca0643409db0db2 and parent b786a403fda17d986266b897d32df5ef7aacbb0a. No test files for the historical nine cases were present. New regressions reconstruct the stated behavior. Exact historical parity is unknown.

Root index.html remains the original source. Its settings and payment writes mutate memory before window.storage.set, discard exceptions and let the caller announce success. Failed reads appear empty. Its receipt loop charges a month's interest per transaction, subtracts fixed fees and can create negative principal allocations. Transaction count drives next-payment logic. User strings enter HTML templates and CSV cells. Deletion lacks snapshots. Export includes docIndex but omits file bytes. Restore accepts insufficiently validated records. These defects can explain loss or incomplete displays. Source alone cannot establish which receipts ever persisted.

The original uses window.storage.get(key,false) and .set with JSON strings for hl_settings (startDate, buyer, seller), hl_payments (array of numeric timestamp id, ISO date, dollar amount, boolean lateFee, note), hl_doc_index (id, name, MIME type, size, date), and raw data URLs for hl_doc_ followed by numeric id. Original backup markers are app hillcrest-ledger and v 2. No other persistent store was found in that source. The new scanner also probes localStorage for compatible copies. An absent host API can make old records invisible. Indexed document IDs guide lookups. Orphan keys outside the index are not enumerated.

The two starting modules supplied the formula, allocation split, snapshot transaction and basic scan. They lacked dated replay, validated domain records, integrated recovery and durable test coverage. The replacement retains the isolated database and read-back approach.

## Architecture

Static ES modules. app.mjs owns UI and proposals. finance.mjs is deterministic given terms, ordered events and as-of date. records.mjs checks schemas, file signatures, checksums and legacy conversion. storage.mjs uses IndexedDB database version 2 with ledger/current and auto-keyed snapshots. Upgrading a version 1 database preserves both stores unchanged. Unknown ledger versions fail validation. Record format 1 includes agreement, event log, files, audit strings and raw migration payload. New writes seal content with SHA-256 excluding revision and seal. Backups separately hash the entire serialized ledger.

Each write compares expected revision inside a serialized read-write transaction, saves the previous record, retains ten snapshots, writes the next revision and waits for completion. A fresh read must serialize identically. Aborts roll back both stores. Concurrent changes after commit can cause a verification warning. Reload before retrying. Whole-record snapshots trade space for simple recovery. Documents multiply quota and memory use. Browser persistence is best effort. No server, cross-device sync, multi-user coordination or immutable audit guarantee.

## Calculation policy requiring agreement review

All posted values are integer USD cents. APR supports hundredths of one percent. Nearest cent half-up interest equals floor((principal cents × APR basis points + 60000) / 120000). Products must fit safe integers. Formula payment uses P × r / (1 − (1+r)^−n), with monthly r = APR / 1200, or P / n at zero. It is a comparison only. The contract amount controls replay.

Legacy assumptions retain $35,000 less $4,000 for $31,000 financed, 12% APR, 180 months, $372.39 monthly, $25 late fee and ten grace days. Independent Decimal calculation gives $372.052099248… and first interest $310.00, first principal $62.39. After 179 contractual installments $201.58 remains. Adding $2.02 gives $203.60. Verify all terms before use.

- Anchor dates to the first due day, clamped independently to each month's end. Use calendar dates in the device's local day. Process earlier receipts before accrual. On a due date accrue once before that day's receipts, then follow entry order. Corrections keep the original position. No daily, stub, post-maturity or compound interest.
- Each due date bills up to the installment capped by remaining debt less existing open obligations. Maturity bills the remaining debt. Unpaid interest stays separate. Regular cash pays assessed fees, accrued interest, then principal. Apply non-fee payment against oldest open installments. Early excess reduces principal without prepaying future dates. Extra requires no unpaid charges and reduces principal without satisfying installments except to cap them at remaining debt.
- Each receipt equals fee + interest + principal (or rent) + unapplied credit. A positive balance survives any receipt count. Fees require manual assessment and verification of eligibility. Grace is displayed as due date plus calendar days. No automatic charges. A referenced Apply credit entry consumes existing credit against eligible outstanding amounts with zero new cash. A referenced Refund records a prior external return of cash. Neither sends money. Replay checks that allocations plus open credit plus refunds equal gross receipts. Reversals that invalidate subsequent usage fail.
- Rental bills fixed rent only through the configured term. Unbilled prepayments become credits. Loans project arrears caught up at the next due date plus monthly installments and any scenario extra. Forecast excludes fees and credits. Original schedule assumes on-time performance. Reports show corrected receipt-date cash and period-end outstanding amounts.
- Up to 600 months, 10,000 events and $100 million per entry. Matching date, kind and amount combinations are blocked by default. Separate entries require explicit acknowledgment and unique case-insensitive references, with at most one ordinary entry per group. Matching fee assessments remain blocked. Do not change dates or amounts to bypass this safeguard.

## Security and privacy

The public original contains identifying property information. It remains accessible in the old source and Git history. No identifiers were copied into the replacement. Review exposure with the owner separately before any history or visibility change. Serve only the replacement directory. No production data belongs in issues, test files, screenshots or commits.

No application package dependencies, third-party scripts, analytics, remote fonts or financial network requests. CSP restricts resources to self and denies objects, frames, base changes and form submission. User strings are escaped in templates or rendered as text. CSV quotes fields and prefixes formula-like cells. Files are limited to 5 MB PDF, PNG and JPEG with MIME and signature checks, downloaded with generated names and never embedded. Signature checks do not detect malware. Open trusted files only.

Local data, ordinary JSON backups, recovery reports, prints and CSV are unencrypted. Use a protected OS account, encrypted device and private backups. Any script on the same origin can read IndexedDB across paths. A scoped worker limits interception, not data access. Hashes detect accidental damage, not deliberate forgery. Prevent framing with an HTTP frame-ancestors policy. Review origin co-tenants, browser extensions, device clock, shared printers and browser sync before production.


Encrypted backup format Hillcrest/locked/1 wraps the validated JSON envelope in AES-256-GCM using a fresh 96-bit IV and a key derived with PBKDF2-SHA256, 600,000 iterations and a new 128-bit salt. The passphrase stays outside the ledger. The app cannot recover forgotten passphrases. Encryption protects that file only. Older clients will reject encrypted files and new credit event types. Keep the current reader available for rollback.
