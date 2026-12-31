# Cổng truy cập IFS KPI trên Cloudflare Workers Free

Cổng này phục vụ trang đăng nhập, PWA và API của tài khoản do Viện cấp. Web chính tiếp tục quản lý mật khẩu, phiên, dữ liệu, quyền và kết nối Drive. Không tạo thêm D1, R2 hoặc tài khoản Viện ở đây. Nếu máy chủ chính dừng, cổng cũng không thể cập nhật dữ liệu.

## Thiết lập
1. Chọn tài khoản Cloudflare dùng Workers Free và tên miền phụ workers.dev. Không bật gói trả phí. Chọn tên Worker chưa được sử dụng trong tài khoản.
2. Dùng mã module worker.js trong trình soạn thảo Worker hoặc dùng Wrangler từ thư mục này với cấu hình wrangler.jsonc. Đặt biến IFS_ORIGIN bằng địa chỉ HTTPS gốc của ứng dụng đang hoạt động, bỏ dấu gạch cuối đường dẫn. Ví dụ hình thức là https://source.example.org. Không dùng địa chỉ của chính Worker. Không nhập khóa Drive hay mật khẩu.
3. Chỉ dùng máy chủ gốc đã cho khách vào màn hình đăng nhập và kiểm tra quyền từng API. Cổng từ chối chuyển hướng của máy chủ gốc. Đặt mật khẩu lần đầu và khôi phục bằng danh tính đã xác minh ở máy chủ gốc. Các lần đăng nhập thông thường dùng cùng biểu mẫu tại cổng chung.
4. Chạy npm test ở thư mục gốc của repository trước khi triển khai. Kiểm tra lần lượt trang khách, cài đặt PWA, đăng nhập tài khoản thử, đọc báo cáo bằng phiên độc lập, đăng xuất và quyền sau đăng xuất. Chỉ dùng KPI thử. Không kiểm tra bằng báo cáo thuộc năm chính thức.

## Vận hành
- Chỉ sử dụng tên miền workers.dev để thử. Theo dõi số yêu cầu dưới hạn mức miễn phí. Mỗi tab đang hiển thị có thể kiểm tra thay đổi 30 giây một lần. Nếu gần giới hạn, giảm số tab hoặc tăng chu kỳ. Không tự nâng gói.
- Khi được cấp địa chỉ của đơn vị, quản trị DNS xác nhận cơ chế gắn tên miền được hỗ trợ. Nếu không quản lý vùng DNS trên Cloudflare, có thể gắn tên miền trực tiếp vào nền tảng gốc khi được phép. Không tự thay nameserver của trường.
- Kiểm tra HTTPS, đăng nhập, báo cáo, minh chứng và đăng xuất trên địa chỉ mới. Cài lại PWA và đăng nhập lại khi đổi tên miền. Giữ đường dẫn cũ cho đến khi nghiệm thu xong.
- Khi cần quay lại, dùng địa chỉ gốc. Việc tắt Worker không xóa dữ liệu nghiệp vụ. Phiên đăng nhập cũ cần được đăng xuất ở thiết bị tương ứng.

## Phát hành bằng trình biên tập Cloudflare
Bản dùng trình biên tập có thể chèn địa chỉ HTTPS công khai trực tiếp thay cho env.IFS_ORIGIN khi đóng gói. Hàm gateway chỉ dùng nội bộ, chỉ cần xuất mặc định trình xử lý fetch. Không ghi khóa bí mật vào mã. Kiểm tra lại địa chỉ gốc sau mỗi lần phát hành.
