# IFS KPI 0.17.0 — Hướng dẫn vận hành

## Đăng nhập và bàn giao
- Dùng cổng Cloudflare cho các đơn vị. Owner vào trang quản trị gốc bằng danh tính đã xác thực. Không gửi tài khoản Owner hoặc Dev cho đơn vị.
- Owner quản lý Dev. Owner hoặc Dev chọn Quản trị hệ thống → Cấp tài khoản → Viện hoặc Đơn vị. Chọn đúng đơn vị trước khi cấp. Chỉ một tài khoản cập nhật được hoạt động cho mỗi đơn vị. Khi thay người, khóa tài khoản cũ hoặc đặt lại mật khẩu để thu hồi các phiên trước.
- Đăng nhập bằng tên và mật khẩu. Không có mã phụ. Mật khẩu khởi tạo và đặt lại của Viện/đơn vị là 12345678. Bất kỳ ai biết tên cũng có thể vào khi chưa đổi. Nên vào Đổi mật khẩu ngay sau khi nhận, đặt 12–128 ký tự và lưu trong kho mật khẩu được phép. Dev nhận mật khẩu ngẫu nhiên. Tài khoản cũ dùng mật khẩu cá nhân vẫn giữ nguyên. Tài khoản còn dùng mã phụ từ bản trước cần quản trị đặt lại.
- Tài khoản dùng chung chỉ ghi nhận được tên tài khoản trong nhật ký. Owner xem Nhật ký hoạt động → Toàn bộ lịch sử theo giờ Việt Nam. Không thể xác định cá nhân nếu nhiều người dùng chung.

## Báo cáo
- Viện cập nhật toàn Viện. Phòng/trung tâm xem danh mục và kết quả toàn Viện, chỉ nộp kết quả, tải lên và tải xuống minh chứng của mình. Owner và Dev quản lý danh mục, nhận xét và đóng yêu cầu. Giữ nguyên 77 chỉ tiêu nguồn.
- Chọn năm → đơn vị → Chi tiết. Nhập kết quả lũy kế, ngày, ghi chú và tệp. Kiểm tra lịch sử sau khi gửi. Nếu đổi mạng giữa chừng, giữ trang mở và xem lịch sử trước khi thử lại. Khi dữ liệu cũ bị từ chối, tải lại kết quả mới nhất rồi đối chiếu trước khi gửi.
- Chỉ diễn tập bằng KPI riêng và dữ liệu giả. Trên iPhone và Android cần thử cài từ trình duyệt, mở từ màn hình chính, chọn tệp, chuyển mạng, thử lại, kiểm tra chỉ một lần nộp, đăng xuất và mở lại. Tài khoản chỉ xem không dùng để thử ghi.

## Sao lưu và khôi phục
- Owner dùng trình duyệt hỗ trợ chọn thư mục trên máy tính, mở Quản trị hệ thống → Lưu toàn bộ vào thư mục riêng. Chọn ổ mã hóa độc lập. Tệp minh chứng lưu nguyên bản, dữ liệu lưu trong data.ifsbak. Không đưa bản sao, khóa hoặc tệp nội bộ lên GitHub.
- Kiểm tra với Node 24 bằng lệnh `node scripts/recover-files.mjs "/duong-dan/IFS-..."`. Để phục hồi tệp vào thư mục mới, thêm đường dẫn đích chưa tồn tại làm đối số thứ hai. Nếu thiếu complete.json hoặc kiểm tra thất bại, giữ bản tốt trước đó và sao lưu lại.
- Giữ khóa runtime riêng trong kho bí mật của tổ chức. Thử khôi phục data.ifsbak trên cơ sở dữ liệu trống tách biệt với cùng Owner và khóa. Kiểm tra số dòng, quyền và tệp. Khôi phục thư mục ngoại tuyến không tự gắn lại liên kết Drive nếu mất tài khoản Drive.
