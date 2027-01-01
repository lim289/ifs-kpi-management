# IFS KPI chạy độc lập trên Cloudflare — bản thử

## Kết quả 01/01/2027

Node 24.24.0, SQLite trong bộ nhớ, Google mô phỏng. Chạy `npm run build`, `node scripts/build-standalone.mjs qa`, `node --check dist/qa/index.js` và `npm test`. Đạt 52/52, bao gồm [kiểm thử phục hồi độc lập](../../tests/standalone.test.js). Môi trường thử khởi tạo 77 KPI mẫu, xuất bản mã hóa và phục hồi sang SQLite trống thứ hai, kiểm tra đủ 6 đơn vị. Từ chối sai tài khoản Google, thiếu cookie, dùng lại mã trạng thái, sai khóa, sai chế độ, khởi tạo trên bản phục hồi và khôi phục lần hai. Đăng xuất thu hồi phiên.

Chưa nghiệm thu Google thật, D1 trực tuyến, hiệu năng, điện thoại hoặc bản sao thật. Không chuyển cổng dựa trên kết quả này.

## Kiểm kê ngoại tuyến

Dùng máy tin cậy với Node 24. Nạp DRIVE_TOKEN_KEY gốc và OWNER_EMAIL qua kho bí mật của tổ chức. Có thể thêm OWNER_PRINCIPAL để đối chiếu mã định danh cũ. Không truyền giá trị bí mật trên dòng lệnh. Chạy `node scripts/inventory-backup.mjs /duong-dan/ban-sao.ifsbak` từ thư mục gốc trên bản sao chỉ đọc. Công cụ không gọi mạng và không ghi ra dữ liệu giải mã. Kiểm tra file mới nhất trước, giữ nguyên các phiên bản còn lại.

Đối chiếu thời điểm, số bản ghi, dấu kiểm tra danh mục với nguồn độc lập. Dấu tính từ bản sao chỉ mô tả nội dung vừa đọc. Không dùng riêng nó để chứng nhận đúng danh mục thật. Kiểm kê không chứng minh có đủ tệp minh chứng, đúng LOCAL_AUTH_KEY hay đủ cập nhật sau bản sao.

## Cấu hình thử riêng

1. Dùng tài khoản Cloudflare được phép, D1 mới dành riêng cho thử nghiệm và một Worker khác cổng hiện tại. Sao chép wrangler.example.json thành wrangler.local.json cùng thư mục, thay mã D1 và SITE_ORIGIN (HTTPS, không có dấu gạch chéo cuối). Kiểm tra lại tên Worker, chế độ qa và tên DB trước khi ghi. Chỉ dùng danh mục mẫu. Không nạp khóa gốc vào QA.
2. Từ gốc dự án chạy `node scripts/build-standalone.mjs qa` sau bước build thông thường. Dùng Wrangler với cấu hình riêng để áp dụng bốn migration từ dist/qa/migrations vào D1 thử. Không dùng cấu hình cổng ở thư mục cha.
3. Thiết lập bí mật riêng OWNER_CLIENT_ID, OWNER_CLIENT_SECRET cho OAuth Google, đăng ký đường dẫn /api/owner/callback trên đúng origin. OWNER_GOOGLE_SUB là mã sub đã xác minh độc lập của tài khoản Google được phép. OWNER_EMAIL phải khớp email được xác minh. OWNER_PRINCIPAL là mã riêng cố định cho QA. Khi phục hồi cần đúng mã của Owner cũ. Chỉ quản trị hạ tầng được thay ánh xạ này. Đổi ánh xạ làm mất hiệu lực phiên tương ứng.
4. Cấp hai khóa thử độc lập 32 byte base64url cho DRIVE_TOKEN_KEY và LOCAL_AUTH_KEY. Dùng tài khoản Drive thử riêng tại DRIVE_EXPECTED_EMAIL và /api/drive/callback. Đăng nhập Owner qua Google để cấp quyền Drive. Kiểm tra phiên hết hạn sau một giờ, đăng xuất, quyền chéo và tải lại minh chứng. Chưa dùng quy trình này trên dữ liệu chính thức.
5. Môi trường phục hồi phải có D1 khác và IFS_MODE=recovery. Chỉ đóng gói bằng `node scripts/build-standalone.mjs recovery` khi đã có catalog-lock.json riêng gồm count 77 và digest SHA-256 base64url được đối chiếu theo checkSnapshot. Đổi main và migrations_dir sang dist/recovery tương ứng. Lưu riêng bí mật gốc. Kiểm tra điều kiện tại [roadmap](../../docs/roadmap.md#khoi-phuc) trước khi phục hồi.

Nếu không xác minh được email, mã Owner hoặc khóa, dừng phục hồi thật. Liên hệ chủ workspace cũ để lấy quyền xuất dữ liệu hoặc dùng phương án dựng lại đã được duyệt.

## Biên bản thử Cloudflare ngày 01/01/2027

- Codex đã tạo Worker và D1 riêng cho QA. D1 trống trước khi áp dụng trực tiếp SQL của bốn migration bằng Console. Sau đó đối chiếu sqlite_schema thấy 41 bảng, 12 chỉ mục tường minh và 6 trigger. Binding DB được xác nhận trong Dashboard. Chưa ghi danh mục hoặc tài khoản vào D1. Không chạy lại migration từ đầu trên DB này vì Console không ghi lịch sử Wrangler.
- Bản xem công khai hiện chạy bằng lệnh đóng gói `node scripts/build-preview.mjs`, đầu ra `dist/preview/index.js`. Chỉ dùng tệp mẫu đã khóa theo SHA-256 của bản công khai. Không thay dấu kiểm tra để chấp nhận dữ liệu nội bộ. Worker chỉ trả nội dung mẫu được đóng gói sẵn, không dùng binding, không ghi hoặc đăng nhập. Các ngày báo cáo thuộc kịch bản minh họa cố định.
- Đạt 53/53 kiểm thử Node 24. Trên Cloudflare Preview, lọc 47 KPI mẫu chưa cập nhật. Trên URL QA công khai, xác minh 7/77 KPI đạt trong kịch bản, 6 đơn vị và vào/thoát chế độ họp. Chưa kiểm tra ghi trên D1 qua Worker, OAuth thật, Drive, tệp, thiết bị di động hay tải đồng thời trên mạng.
- Để thử có đăng nhập, dùng bản qa ở trên với cấu hình riêng. Không cấp quyền dữ liệu thật cho URL minh họa. Giữ riêng môi trường khôi phục, không dùng URL này làm cổng chính thức. Nếu bản xem bị lỗi, tắt địa chỉ QA hoặc quay về đúng phiên bản chỉ xem đã kiểm tra.
