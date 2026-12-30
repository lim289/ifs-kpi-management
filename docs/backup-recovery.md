# Sao lưu và phục hồi IFS KPI — v0.6.0
## Phạm vi
Chỉ Owner đã xác thực được tạo, liệt kê, kiểm tra hoặc tải bản sao mã hóa. Bản sao nhất quán gồm bảng đơn vị, năm, KPI, tài khoản, mã xác minh mật khẩu (không có mật khẩu rõ), kết quả, nhận xét, lịch sử audit, metadata/SHA-256 và ID tệp Drive, cấu hình OAuth đã mã hóa và sơ đồ thư mục. Không sao lưu session, mã OAuth tạm hoặc bộ đếm login.
Tệp gốc minh chứng vẫn nằm trên Drive TUAF; dữ liệu logic không phải một bản sao độc lập của các tệp gốc. Nếu Drive xóa mất tệp hoặc khóa tài khoản, bản sao logic không thể tái tạo tệp đó. Việc sao lưu nhị phân sang kho độc lập cần quyết định lưu trữ/quota riêng. Không công khai tệp/bản sao.
## Tạo và xác minh
Quản trị → Sao lưu và khôi phục → Tạo bản sao lưu. Snapshot nhất quán từ batch D1; AES-GCM dùng khóa runtime đã có, IV ngẫu nhiên. Tệp .ifsbak lưu dưới IFS - KPI / Sao lưu dữ liệu (mã hóa). Đọc lại từ Drive, kiểm tra SHA-256, giải mã và so khớp danh mục nguồn 77 KPI, liên kết bảng. Danh sách và tải tệp mã hóa chỉ dành Owner. Không đưa bản sao, dữ liệu thật hoặc khóa lên GitHub.
Khuyến nghị Owner tạo sau mỗi tuần làm việc, trước khi thay đổi năm hoặc nâng cấp. Chưa bật lịch tự động; không tuyên bố RPO định kỳ cho tới khi có lịch chạy xác minh. Giữ ít nhất một bản mã hóa ở nơi riêng tư được viện cho phép. 
## Khôi phục
1. Không thao tác trên cơ sở dữ liệu đang hoạt động. Kiểm tra bản sao từ giao diện Owner trước. Tải tệp .ifsbak từ Drive.
2. Quản trị hạ tầng chuẩn bị CSDL trống đúng schema với cùng danh tính Owner và hai khóa runtime ban đầu DRIVE_TOKEN_KEY/LOCAL_AUTH_KEY. Không chạy seed trước; tuyệt đối không xóa CSDL đang hoạt động. Bảo quản khóa trong hệ thống quản lý bí mật được phê duyệt, không gửi qua chat/GitHub. Nếu mất khóa mã hóa sẽ không giải mã được bản sao; nếu mất khóa xác thực cần quy trình cấp lại tài khoản. 
3. Tại màn hình khởi tạo của hệ thống trống, chọn tệp .ifsbak, nhập chính xác KHOI PHUC CO SO DU LIEU TRONG rồi nhấn khôi phục. Hệ thống kiểm tra đúng Owner, SHA/AEAD, cấu trúc, danh mục nguồn và tham chiếu. Nếu dữ liệu đã hoạt động hoặc có hàng dữ liệu, từ chối. Chèn toàn bộ trong một giao dịch giới hạn; lỗi bất kỳ sẽ rollback.
4. Đối chiếu số KPI, báo cáo, tệp tham chiếu, tài khoản và audit. Đăng nhập lại (session cũ không được khôi phục), kiểm tra truy cập minh chứng qua Drive. Chỉ chuyển hệ thống sử dụng sau khi Owner nghiệm thu. 
## Giới hạn
Snapshot JSON tối đa 4 MiB, tệp mã hóa tối đa 6 MiB, 45 câu lệnh khôi phục trước audit; tăng trưởng cần sao lưu phân lô/ công cụ quản trị hạ tầng. Tệp chứng cứ 20 MiB/tệp, tối đa 10 tệp/lần. Khôi phục được thử tự động trên SQLite D1-compatible mới, không thử ghi trực tiếp vào CSDL thật. Hosting và Drive có hạn mức; không kích hoạt dịch vụ trả phí.

## v0.8.0 — sao lưu minh chứng độc lập
Owner mở Quản trị → Sao lưu và khôi phục → Danh sách file để sao lưu. Xuất manifest JSON từng trang, tải từng file dưới tên UUID.bin (giữ đúng tên này). Không đăng file/manifest lên kho công khai. Lưu mọi trang vào kho được Viện cho phép, ưu tiên ổ lưu trữ mã hóa độc lập; thực hiện lúc hệ thống không có người cập nhật. Đối chiếu số UUID duy nhất với tổng số file hiển thị. Chạy Node.js (không cần npm install):

`node scripts/verify-evidence.mjs manifest.json /duong-dan/thu-muc-file`

Chạy với từng manifest. Lỗi thiếu file, kích thước, SHA-256 làm mã thoát khác 0. Manifest ghi tên gốc, năm, KPI, SHA-256 và kích thước. File tải qua hệ thống được kiểm tra byte trước trả; file nguồn có thể bị thay đổi ngoài hệ thống nên Drive không phải WORM. Chưa có kho độc lập được cấp quyền, chưa bật lịch sao lưu tự động; bản sao DB là mã hóa và có cảnh báo 7 ngày/giới hạn số câu lệnh phục hồi. Không dùng thao tác khôi phục trên DB đang hoạt động.
