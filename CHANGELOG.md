## 01/01/2027 · Bản xem Cloudflare
- Thêm bản chỉ xem với dữ liệu minh họa cố định. Chặn các phương thức ngoài GET và tách khỏi API nghiệp vụ. Kiểm tra 53/53 bài cục bộ, tổng quan và trình chiếu trên web.

## Chưa phát hành — Cloudflare độc lập
- Tách bản QA và phục hồi, thêm xác thực Google cho Owner và kiểm kê ngoại tuyến. Xem [kết quả cục bộ](cloudflare/standalone/README.md).

# v0.6.0 — 2026-12-30
- Tên đăng nhập 3–100 ký tự có @ và dấu chấm, không yêu cầu email.
- Đồng bộ online định kỳ, bảo toàn biểu mẫu, chặn báo cáo dựa trên kết quả đã cũ.
- Sao lưu logic mã hóa trên Drive, đọc lại kiểm tra, phục hồi nguyên tử chỉ vào cơ sở dữ liệu trống.
- Live: hai bản sao đã xác minh, tải lên/đọc lại tệp 19 MiB khớp từng byte, từ chối 21 MiB, tài khoản đơn vị nộp 3/4 và Owner thấy 75%.
- 14/14 kiểm thử tự động đạt; QA lưu trữ/khóa, 77 KPI chính thức giữ nguyên. Không thay đổi audience hoặc cấp tài khoản chính thức.

# v0.5.1 — 2026-12-30
- Owner/Dev tự chọn hoặc sinh mật khẩu khi tạo và đặt lại tài khoản; mật khẩu mới dùng PBKDF2 có salt và khóa bí mật. Thu hồi phiên cũ, bảo vệ quyền Owner.
- Chuyển tài khoản để nghiệm thu; xác nhận lưu trữ/khôi phục trong ứng dụng.
- Tải lên và đọc lại 2 tệp QA qua Drive thật thành công. Kiểm thử đăng nhập, đổi mật khẩu và khóa tài khoản đơn vị trên Site.
- Không đổi schema, không seed lại. 12 ca kiểm thử tự động đạt. KPI QA đã lưu trữ, 77 KPI chính thức không thay đổi.

# v0.4.0 — 2026-12-30
- Tất cả tài khoản hợp lệ xem KPI, tiến độ, lịch sử kết quả và nhận xét toàn Viện. Đơn vị chỉ cập nhật và truy cập tệp minh chứng thuộc phạm vi mình.
- Owner/Dev/Viện nhận xét, yêu cầu bổ sung và đóng yêu cầu.
- Không thay đổi schema, không seed lại dữ liệu 2027.

# v0.3.0 — 2026-12-30
- Tên đăng nhập không cần email; mật khẩu ngẫu nhiên một lần, session bảo mật, giới hạn thử sai, khóa/đặt lại thu hồi session.
- Owner/Dev/Viện cập nhật và nộp minh chứng toàn Viện; đơn vị chỉ cập nhật đơn vị mình.
- Migration bổ sung, giữ nguyên KPI 2027, kết quả, audit và tài khoản cũ.
- Tạm giữ quyền truy cập Site hiện trạng; chờ Owner quyết định cổng đăng nhập và nghiệm thu Google OAuth thật.

# Changelog
## 0.1.0 — 2026-12-30
- Import 77 KPI từ 2027 Excel, phân nhóm 6 đơn vị.
- Prototype dashboard, reporting revisions, evidence browser storage, institute comments and supplementation requests, administration, audit and CSV export.
- Login/DB/Drive production integration not yet configured.

## 0.2.0 — 2026-12-30
- Migrate static demo to Worker + D1, Site identity and server enforced roles.
- Seed only fixed 2027 KPI; no demo values/nonpersistent user.
- Immutable report and audit rows. Server-side year/account locks and per-unit evidence access.
- Implement central Google OAuth offline, restricted expected account, encrypted token, owner setup, Drive API folders and resumable uploads with stable ids.
- Google live setup requires owner OAuth client/consent. No live Drive write performed yet.

## 0.7.0 — Bảo vệ danh mục & phiên đăng nhập
- Bảo vệ danh mục nguồn 2027 (catalog giả lập trong repo công khai), bắt buộc phiên kết quả, nhật ký local auth và tải tệp.
- Xem docs/maintenance-roadmap.md.

## 0.8.0 — Bảo toàn minh chứng
- Xác minh nội dung, manifest Owner, công cụ offline; cảnh báo sao lưu. 17/17 kiểm thử mô phỏng.

## 0.9.0 — Chuẩn bị các năm tiếp theo
- Nhập mục tiêu CSV có preview, lý do, atomic update năm mới chưa có báo cáo; sửa mã clone năm.
- Phân biệt đạt theo báo cáo với nghiệm thu; 19/19 test mô phỏng. Triển khai riêng tư, kiểm tra DB trước/sau không đổi danh mục, tài khoản, báo cáo và năm.
