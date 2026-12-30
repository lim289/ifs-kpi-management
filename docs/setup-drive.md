# Thiết lập Drive và tài khoản — v0.4
## A. Owner và các tài khoản
1. Mở Site bằng email Owner đã được cấu hình và bấm Khởi tạo KPI 2027. Chỉ triển khai với catalog được phê duyệt; repo công khai này chứa 77 KPI giả lập. Không khởi tạo lại hệ thống đã có dữ liệu.
2. Trong Quản trị hệ thống, cấp tên đăng nhập và vai trò Dev/Viện/Đơn vị. Dev không thể cấp Dev hay Owner. Owner phải là một tài khoản, không dùng chung.
3. Khi Site vẫn riêng tư, người dùng phải vượt qua lớp truy cập của hosting trước khi có thể dùng tên đăng nhập. Chưa mở cổng công khai; chỉ thay đổi sau phê duyệt và nghiệm thu. Để thu hồi, khóa trong IFS KPI (server check mỗi request) và gỡ quyền truy cập Site nếu cần.
4. Tất cả vai trò xem toàn bộ KPI/kết quả/nhận xét; Viện/Dev/Owner cập nhật và nhận xét toàn Viện; đơn vị chỉ cập nhật/nộp/tải tệp trong phạm vi unit_id. Không dùng mật khẩu chung, không có đổi vai trò thử nghiệm.
## B. OAuth Google Drive
Chỉ Owner thao tác. Google Cloud Console: https://console.cloud.google.com/
- Đăng nhập bằng Google Workspace TUAF, tạo hoặc chọn project thuộc phạm vi cho phép; bật Google Drive API.
- Cấu hình Google Auth Platform (Branding, Audience, Data Access). Nếu tài khoản TUAF hỗ trợ Internal và chỉ chính chủ cấp quyền, chọn Internal; nếu không, làm theo chính sách quản trị Workspace. External/Testing có thể bị giới hạn thời gian token và cần production sau khi thỏa điều kiện. Không cấp scope Drive toàn bộ.
- Credentials > Create credentials > OAuth client ID > Web application. Authorized redirect URI **đúng tuyệt đối** là Site Origin + /api/drive/callback. Site hiển thị URI trong tab Quản trị.
- Sao chép OAuth Client ID và Client Secret vào form **Kho minh chứng Google Drive** trong website riêng tư. Không gửi qua chat, không commit mã nguồn.
- Bấm Cấp quyền Drive TUAF; chọn chính xác email TUAF đã cấu hình. OAuth kiểm tra email verified và scope drive.file, tạo thư mục IFS - KPI. Trên Google có bước consent cậu phải thực hiện. Nếu policy chặn, nhờ quản trị TUAF cấp quyền chính thức.
- Bấm Kiểm tra Drive và dung lượng. Tải thử 1 tệp giả lập bằng một tài khoản đơn vị có quyền, rồi thử tải xuống bằng Viện. Không dùng minh chứng thật trước nghiệm thu.
Google docs: https://developers.google.com/identity/protocols/oauth2/web-server ; https://developers.google.com/workspace/drive/api/guides/api-specific-auth ; https://developers.google.com/workspace/drive/api/guides/manage-uploads
## C. Phân tầng dữ liệu
Year / unit / KPI / report UUID; database chỉ chứa ID Drive, tên, size, hash, metadata và quyền. Không chia sẻ thư mục public, Drive API gọi bằng token Owner server-side. Download kiểm tra actor/unit. Tệp đang upload mà người dùng bỏ ngang chưa trở thành báo cáo; dữ liệu pending cần rà soát bởi quản trị, không tự xóa Drive. 
## D. Hạn chế và vận hành
- D1 và hosting phụ thuộc hạn mức/nền tảng; không đảm bảo miễn phí vĩnh viễn. 
- Drive TUAF phụ thuộc chính sách Workspace; nếu token mất/thu hồi hoặc chủ sở hữu mất tài khoản, Owner cần cấp quyền/bàn giao hợp lệ. Không đảm bảo mọi tệp tồn tại mãi.
- Báo cáo v0.4 tải danh sách theo phạm vi. Cần phân trang, backup/restore và kiểm thử tải khi số lần nộp tăng đáng kể.
- Không cấp OAuth quyền truy cập toàn bộ Drive hay đưa secret/refresh token vào source repo.
