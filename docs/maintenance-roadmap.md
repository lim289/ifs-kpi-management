# IFS KPI • Public demo roadmap
The repository uses synthetic records. Deployment configuration and operational logs stay outside this demo.

| Version | Implemented | Verification |
|---|---|---|
| 0.7 | Catalog protection, stale report rejection and session checks | Model and API tests |
| 0.8 | Evidence integrity and manifest export | Simulated interrupted uploads and offline checks |
| 0.9 | Annual target import and CSV export | Year isolation, preview, validation and export filters |
| 0.10 | Weekly backup on owner visit, JSON batch restore, directory export and offline recovery | 22 automated tests using local fixtures and mocked services |

## Next checks
- Exercise the directory picker and file export on supported browsers.
- Validate mobile layouts and spreadsheet compatibility on physical devices.
- Rehearse recovery with an isolated hosted database and synthetic files.
- Evaluate unattended scheduling within free quotas.

## v0.11.0 • Web, mobile and recovery drills
- [x] Four concurrent test requests from one Owner browser. Each creates a disposable account and independent login session on isolated tables. Three distinct reports should persist and one stale write must be rejected. A cross-unit submission must fail. The finish step clears fixtures. A new run clears interrupted fixtures.
- [x] Owner-only Drive rehearsal. Read and decrypt the selected snapshot, insert into eleven separate tables in the same D1 database, read back and remove in one batch. Compare every field. Verify up to three committed attachments within 25 MiB by SHA-256. Check the displayed numerator before declaring coverage.
- [x] Standalone web manifest, small-screen layout, shared server state, bounded retry on unrelated revision races. No local offline queue.
- [x] Automated tests for synthetic data and corrupt attachments. CSV is UTF-8 with BOM and comma separators. Use comma when importing manually.
- [ ] Physical phones, desktop Excel, separate people behind the hosting gate and a full outage exercise on a second server remain acceptance checks. This drill does not simulate losing the server, keys or the Drive account.
- [ ] Keep access restricted until the owner approves a specific audience. Existing hosting access and application permissions are separate. No external app store or new paid service is required by this release.

## v0.12.0 • Anonymous sign-in shell and PWA
- [x] Login by issued username and password. Admin sign-in is separate.
- [x] Anonymous API denial tests and static asset allowlist. Optional catalog-lock.json stores a reference digest and count instead of shipping source records. Locked builds require recovery from backup when the database is empty.
- [x] Install prompt when supported, standalone manifest, two icons, standalone help and offline fallback. No application caching of API responses, credential forms or evidence.
- [ ] Validate physical device installation. Confirm domain ownership and callback settings before changing hosts.

## Cloudflare Free • Cổng truy cập thử
- [x] Mã Worker, cấu hình và [hướng dẫn vận hành](../cloudflare/README.md). Giữ nguyên máy chủ dữ liệu, tách phiên theo địa chỉ.
- [x] Kiểm thử cục bộ hai tài khoản với dữ liệu giả lập, đăng xuất, xung đột báo cáo, chuyển tiếp tệp mẫu và tài nguyên PWA.
- [ ] Xác nhận địa chỉ workers.dev được cấp, đăng nhập trên hạ tầng thật và nghiệm thu từ thiết bị di động. Duy trì địa chỉ cũ đến khi hoàn tất.

## Cloudflare • 31/12/2026
- [x] Worker activated. Verified the institutional sign-in page in two browser sessions, plus mobile installation guidance on the new hostname.
- [x] Local automated tests cover temporary username login, separate sessions, shared mock data, stale writes and logout.
- [x] Live sign-in through the Worker with a temporary unit account. Dashboard listed all 77 entries. Logout survived reload. Locked account rejected on subsequent login. No report submitted.
- [ ] Verify installation and standalone launch on physical iOS and Android devices. Keep the original website and Drive configuration intact.

## v0.13.0 • 31/12/2026

- [x] Cloudflare → Drive → Cloudflare. A temporary unit account posted two reports on an isolated QA item. TXT and CSV contents matched on download. The 19 MiB binary matched byte for byte. The client rejected a 21 MiB file.
- [x] A separate administrator session saw all six QA attachments including the three new files. Re-archived the test item and locked the test account. Compared every KPI row to the initial snapshot. All rows matched, with 77 active official indicators and no official reports added.
- [x] Measured page and detail widths in Chrome at 320, 390 and 430 CSS pixels. Kept installation available after sign-in, added connectivity warnings and guarded pending submissions. Added regression coverage for logout with a mobile menu left open after resizing.
- [ ] Test switching networks during a real upload, then retry and confirm a single report. Check physical-device installation, launch, file selection, backgrounding and logout before distributing accounts.
