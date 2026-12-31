# KPI Management Platform — v0.15.0 (source demo)
Bản mã nguồn minh họa hệ thống KPI theo năm. Worker ESM, Cloudflare D1, xác thực Owner qua Sites và các tài khoản tên đăng nhập qua hệ thống, phân quyền máy chủ. Không dùng localStorage làm cơ sở dữ liệu.
## Build & test
Node.js 24+ (tests sử dụng SQLite tích hợp). `npm test` và `npm run build`. Build tạo dist/server/index.js; catalog là nội dung server-only, không có endpoint công khai. `web/catalog.private.json` trong bản xuất này chỉ chứa 77 KPI giả lập; thay bằng bộ KPI được phép dùng khi triển khai.
## Thiết lập lưu trữ
Cấu hình runtime `OWNER_EMAIL`, `DRIVE_EXPECTED_EMAIL`, `SITE_ORIGIN`, `DRIVE_TOKEN_KEY`, `LOCAL_AUTH_KEY` (mỗi khóa 32 byte base64url, secret). Không đưa các giá trị thật vào GitHub. Migrations trong drizzle/ được áp dụng bởi hosting; seed thực hiện bởi Owner bấm Khởi tạo hệ thống. Bản public này dùng catalog giả lập, không được dùng để khởi tạo lại dữ liệu chính thức.
## Truy cập
Owner sử dụng danh tính đã xác thực qua Sites; Owner và Dev cấp tài khoản tên đăng nhập (không bắt buộc email) và mật khẩu khởi tạo kèm mã kích hoạt một lần. Dev không thể tạo Dev/Owner hoặc quản trị Owner. Owner/Dev/Viện cập nhật, nộp minh chứng cho KPI toàn Viện; tài khoản đơn vị xem KPI, kết quả và trao đổi toàn Viện nhưng chỉ cập nhật và tải minh chứng của đơn vị mình. Owner/Dev/Viện nhận xét, yêu cầu bổ sung và đóng yêu cầu; chỉ Dev/Owner sửa cấu hình KPI. Mật khẩu mới dùng PBKDF2 có salt và khóa bí mật, không lưu dạng rõ; session HttpOnly/Secure/SameSite, hết hạn sau 12 giờ, bị thu hồi khi đặt lại mật khẩu/khóa tài khoản. Site hiện đang giới hạn truy cập ở tầng hosting; người dùng ngoài allowlist chưa thể đăng nhập chỉ với username. Chỉ mở cổng đăng nhập sau khi Owner quyết định và kiểm thử; không công khai dữ liệu KPI. Tài khoản email cũ vẫn tương thích.
## Google Drive TUAF
Xem docs/setup-drive.md. Kết nối offline OAuth scope drive.file; OAuth Client Secret và refresh token mã hóa AES-GCM với runtime secret. Chỉ Owner có quyền cấu hình, sai email bị từ chối. Chỉ file đã tải đầy đủ được gắn vào báo cáo; tải xuống qua backend xác thực phạm vi. Không phát link public. Giới hạn ban đầu: 20 MB/tệp, 10 tệp/lần. Upload one-file at a time, resumable API, reserved file ID, checksum, duplicate protection. Google Drive owner/administrators vẫn có thể xóa/move file. Không có cam kết lưu vĩnh viễn hay sao lưu ngoại tuyến ở v0.3.
## Kiểm thử
Local D1-compatible SQLite tests: 77 KPI, deny unauthenticated/cross-unit/unauthorized writes, role locks, append-only audit, revision history, correct Drive account, OAuth encrypted credentials, mock resumable upload, committed file download authorization. Mock không chứng minh quyền Google thực tế. Xem [biên bản kiểm thử](docs/qa-2027.md) và [kế hoạch](docs/roadmap.md).
## Cần nghiệm thu
- Migration 0001 chỉ bổ sung bảng; không seed lại cơ sở dữ liệu đã khởi tạo. Cấp tài khoản Viện/đơn vị, nghiệm thu đăng nhập bên ngoài sau khi chốt quyền truy cập. 
- Google OAuth và kiểm tra kết nối/quota đã thực hiện; hai tệp mẫu đã nộp qua Drive thật và đọc lại khớp nội dung. Tệp 19 MiB đã tải lên/đọc lại khớp. Còn kiểm thử tải báo cáo CSV xuống đĩa và đăng nhập bên ngoài allowlist.
- Chốt cách tính KPI chưa định lượng và quy chế dữ liệu; backup DB/Drive, pagination báo cáo và audit, chính sách lưu giữ.

## Đồng bộ online và sao lưu
Dữ liệu trung tâm D1; HTML/CSS/JS gọi API Worker, không lưu kết quả trong localStorage. Khi tab hoạt động, tự kiểm tra phiên dữ liệu mỗi 30 giây và không ghi đè biểu mẫu đang nhập. Chặn nộp dựa trên kết quả cũ. Tên đăng nhập hỗ trợ @ và dấu chấm, không bắt buộc email.
Owner tạo/kiểm tra/tải bản sao mã hóa trên Drive; phục hồi nguyên tử chỉ vào cơ sở dữ liệu trống, cùng khóa runtime và Owner. [Quy trình sao lưu và phục hồi](docs/backup-recovery.md). Tệp minh chứng gốc được giữ trên Drive; bản sao logic giữ tham chiếu, không sao chép nội dung nhị phân.

### v0.9.0 — quy trình chuẩn bị năm tiếp theo
Trong Quản trị, sao chép năm (không sao chép báo cáo), chọn năm mới từ 2028 chưa có báo cáo, xuất mẫu CSV, mở Excel, sửa cột MucTieu, lưu CSV UTF-8. Nhập file, lý do, xem trước rồi xác nhận. Không sửa mã/nhãn/tiêu chí hoặc năm nguồn 2027. Tham khảo [kế hoạch nghiệm thu](docs/maintenance-roadmap.md) và [sao lưu](docs/backup-recovery.md).

## v0.15.0 • Tài khoản và truy vết
- Cấp và đặt lại tài khoản nội bộ dùng mật khẩu ban đầu 12345678 kèm mã kích hoạt riêng dùng một lần trong 24 giờ. Chuyển mã riêng cho đúng người. Chọn mật khẩu cá nhân từ 12 đến 128 ký tự ngay trong biểu mẫu đăng nhập. Mã hết hạn cần đặt lại.
- Đổi mật khẩu trong thanh bên cần mật khẩu hiện tại. Mọi phiên cũ mất hiệu lực. Owner dùng danh tính đăng nhập bên ngoài và đổi mật khẩu tại nhà cung cấp.
- Chỉ Owner quản lý Dev. Tài khoản đơn vị phải có đơn vị hợp lệ. Xóa tài khoản thu hồi phiên và giữ tên đăng nhập, báo cáo cùng lịch sử. Dùng Khóa nếu cần mở lại.
- Owner xem Nhật ký hoạt động → Toàn bộ lịch sử, 100 dòng mỗi trang theo giờ Việt Nam. Nhật ký ghi sự kiện nghiệp vụ, không ghi từng lần xem trang. Tài khoản dùng chung chỉ xác định được tên đăng nhập.
- Không thay đổi dữ liệu danh mục khi nâng cấp. Nghiệm thu thiết bị thật và phục hồi độc lập vẫn cần thực hiện.
