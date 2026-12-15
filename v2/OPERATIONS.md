# Recovery and release runbook

## Preserve first

Keep the original device, OS account, browser profile, origin and host application intact. Do not clear site data, uninstall, reset or overwrite the old app. Do not test with real records in this preview. A new origin cannot inspect the old origin. An ordinary browser may lack the original host's window.storage bridge even on the same domain. Neither a successful scan nor two visible months prove completeness.

## Read-only reconciliation

1. After separate authorization for real recovery, preserve the profile securely and collect original exported JSON, private documents and verified payment evidence outside Git. Record provenance and keep originals unchanged.
2. On the authorized origin use Scan legacy storage before creating a ledger. Alternatively select an original JSON export. The scanner only reads legacy keys. Keep the private recovery report including raw values, source labels and errors. A file import retains the parsed payload. Preserve the original file separately for byte-level evidence.
3. Stop for inaccessible sources, mismatched copies, invalid IDs, duplicate payments, impossible dates, unexpected terms or unaccounted document bytes. Read errors block scan import. Missing indexed files are listed and require separate recovery from originals. Unsupported files need separate preservation. Scans cannot discover every orphan or retrieve data never written.
4. Compare each receipt date, amount, reference and late flag against the signed agreement, bank history and receipts. A legacy late flag becomes an assessment immediately before that receipt. Check for earlier unpaid fees and verify every allocation. Flag each missing period for reconstruction. Never infer a payment from a due date. Obtain owner verification of discrepancies before proceeding.
5. Import only into unused storage after approval, using the review confirmation. No merge into an active ledger. Compare totals, outstanding amounts, attachments and a sample statement against the evidence. Record confirmed missing receipts manually with evidence references. Keep a reconciliation record and export a new full backup.

## Backup, restoration and incident response

In Manage, use Recovery center → Encrypted backup after each change and before updates. Keep the strong passphrase separate and available to the authorized owner. Download backup and emergency snapshot exports produce unencrypted files. Keep at least two dated copies on separate encrypted devices, including one off-device. Protect the files from unauthorized access. CSV and printed statements omit recovery data. Origin snapshots rotate after ten writes and share the same eviction risk. A persistence grant cannot prevent deliberate deletion or disk failure.

First use Verify backup without restoring. A matching check records a local timestamp. A changed revision requires a new verification. Test the JSON in a fresh profile with the same or newer compatible version. Supply the passphrase for protected files. Preview settings, receipts, balances and file count. A restore replaces active records on confirmation, snapshots the current state in the same transaction and adds a restore audit event. Check downloaded document bytes and receipts after reload. Restore a previous revision through Snapshots if necessary. An identical active agreement, event list and documents are rejected. No recovery action edits the legacy sources.

If a write fails, stop entry, preserve the exact error, reload and inspect history before any retry. Verification can fail after commit. For stale tabs, close extra sessions and reconcile from the latest revision. For quota errors, export before changing storage and preserve all ledger data. If the current record is damaged, export a validated recovery revision when offered and test in a separate profile. If IndexedDB itself cannot be read, preserve the profile and use an external backup. Never initialize over unexplained missing data.

## Deployment and rollback — owner approval required

- Record the current host, production commit, response headers, original path, service worker registrations and existing deployment method. Verify domain ownership and exclusive trust of all same-origin content. Do not publish the repository root or remove public history as part of this release.
- Freeze a reviewed commit. Archive the previous static artifact privately. Complete the release gates. Stage only the application HTML, CSS, manifest, four application modules, worker and PNGs under a dedicated subdirectory such as /v2/ on the existing HTTPS origin after authorization. Keep old routes intact during reconciliation. Verify correct JS MIME types, no directory listing, CSP including frame-ancestors 'none', nosniff, no-referrer and revalidation for the worker. Use distinct reviewed production and preview database names before adoption.
- Increment the worker cache suffix on every shell change. Test scope, cache integrity, update and offline reload in staging. Existing clients can retain an older worker until they close. Manage → Check for updates activates an installed waiting worker. Close other tabs first. Back up before updates.
- After separate real migration authorization, reconcile before directing users to the new path. Keep the original data intact. Verify save and read-back on fictional staging data, then obtain sign-off. Never conduct synthetic writes in a customer ledger.
- On failure freeze entry and export the latest data. Return navigation to a known safe read-only route. Redeploy the previous compatible shell with a new worker cache version or retire only the dedicated scope. Verify the active controller and preserve IndexedDB. Do not rely on the defective old app for new receipts. Do not downgrade ledger schemas or restore an older backup over subsequent payments. Reconcile any changes before resuming.


## Schema 3 rollback constraint

Before opening a previous preview database with schema 3, export and test a complete backup. Older applications opening IndexedDB at version 2 cannot open an upgraded profile. If rollback is needed use a schema-3-compatible shell, or restore a verified pre-upgrade export in an isolated profile and reconcile intervening activity. Keep the upgraded profile intact. The automated shell rollback drill tests compatible readers only. Do not downgrade or delete the database. Read the [verification sheet](ACCEPTANCE.md) for outstanding owner checks.
