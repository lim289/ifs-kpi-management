# KPI Management Platform — v0.4.0 (source demo)
Bản mã nguồn minh họa hệ thống KPI theo năm. Worker ESM, Cloudflare D1, xác thực Owner qua Sites và các tài khoản tên đăng nhập qua hệ thống, phân quyền máy chủ. Không dùng localStorage làm cơ sở dữ liệu.
## Build & test
Node.js 24+ (tests sử dụng SQLite tích hợp). `npm test` và `npm run build`. Build tạo dist/server/index.js; catalog là nội dung server-only, không có endpoint công khai. `web/catalog.private.json` trong bản xuất này chỉ chứa 77 KPI giả lập; thay bằng bộ KPI được phép dùng khi triển khai.
## Thiết lập lưu trữ
Cấu hình runtime `OWNER_EMAIL`, `DRIVE_EXPECTED_EMAIL`, `SITE_ORIGIN`, `DRIVE_TOKEN_KEY`, `LOCAL_AUTH_KEY` (mỗi khóa 32 byte base64url, secret). Không đưa các giá trị thật vào GitHub. Migrations trong drizzle/ được áp dụng bởi hosting; seed thực hiện bởi Owner bấm Khởi tạo hệ thống. Bản public này dùng catalog giả lập, không được dùng để khởi tạo lại dữ liệu chính thức.
## Truy cập
Owner sử dụng danh tính đã xác thực qua Sites; Owner và Dev cấp tài khoản tên đăng nhập (không bắt buộc email) và mật khẩu ngẫu nhiên chỉ hiển thị một lần. Dev không thể tạo Dev/Owner hoặc quản trị Owner. Owner/Dev/Viện cập nhật, nộp minh chứng cho KPI toàn Viện; tài khoản đơn vị xem KPI, kết quả và trao đổi toàn Viện nhưng chỉ cập nhật và tải minh chứng của đơn vị mình. Owner/Dev/Viện nhận xét, yêu cầu bổ sung và đóng yêu cầu; chỉ Dev/Owner sửa cấu hình KPI. Mật khẩu không lưu dạng rõ; session HttpOnly/Secure/SameSite, hết hạn sau 12 giờ, bị thu hồi khi đặt lại mật khẩu/khóa tài khoản. Site hiện đang giới hạn truy cập ở tầng hosting; người dùng ngoài allowlist chưa thể đăng nhập chỉ với username. Chỉ mở cổng đăng nhập sau khi Owner quyết định và kiểm thử; không công khai dữ liệu KPI. Tài khoản email cũ vẫn tương thích.
## Google Drive TUAF
Xem docs/setup-drive.md. Kết nối offline OAuth scope drive.file; OAuth Client Secret và refresh token mã hóa AES-GCM với runtime secret. Chỉ Owner có quyền cấu hình, sai email bị từ chối. Chỉ file đã tải đầy đủ được gắn vào báo cáo; tải xuống qua backend xác thực phạm vi. Không phát link public. Giới hạn ban đầu: 20 MB/tệp, 10 tệp/lần. Upload one-file at a time, resumable API, reserved file ID, checksum, duplicate protection. Google Drive owner/administrators vẫn có thể xóa/move file. Không có cam kết lưu vĩnh viễn hay sao lưu ngoại tuyến ở v0.3.
## Kiểm thử
Local D1-compatible SQLite tests: 77 KPI, deny unauthenticated/cross-unit/unauthorized writes, role locks, append-only audit, revision history, correct Drive account, OAuth encrypted credentials, mock resumable upload, committed file download authorization. Mock không chứng minh quyền Google thực tế. Xem [biên bản kiểm thử](docs/qa-2027.md) và [kế hoạch](docs/roadmap.md).
## Cần nghiệm thu
- Migration 0001 chỉ bổ sung bảng; không seed lại cơ sở dữ liệu đã khởi tạo. Cấp tài khoản Viện/đơn vị, nghiệm thu đăng nhập bên ngoài sau khi chốt quyền truy cập. 
- Google OAuth và kiểm tra kết nối/quota đã thực hiện; còn kiểm thử upload/download tệp thật, nhiều tệp, tài khoản ngoài allowlist.
- Chốt cách tính KPI chưa định lượng và quy chế dữ liệu; backup DB/Drive, pagination báo cáo và audit, chính sách lưu giữ.
