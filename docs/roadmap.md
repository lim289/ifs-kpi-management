# Kế hoạch phát triển IFS KPI

**01/01/2027 · Bản hiện tại v0.19.0 · Bước tiếp theo v0.20.0**

Mục tiêu là giúp Viện nắm tiến độ toàn Viện và từng đơn vị trong 10 giây trên điện thoại. Người cập nhật cần thấy ngay KPI còn thiếu gì và mở được biểu mẫu từ chính dòng đó.

## Cách theo dõi

Thực hiện lần lượt từ v0.20.0 đến v1.0.0. Các ô trống là việc dự kiến. Chỉ đánh dấu hoàn thành khi có kết quả kiểm thử, thiết bị hoặc môi trường đã thử và liên kết bằng chứng. Nếu kế hoạch cũ khác với phần này, dùng phần này cho các bản tiếp theo.

**Đã có ở v0.19.0** — Đăng nhập chung, biểu mẫu hỗ trợ tự điền, tự đổi mật khẩu, thu hồi phiên, nháp theo thẻ trình duyệt, chặn ghi đè báo cáo cũ, so sánh đơn vị, Excel ba trang và bộ lọc nhật ký. Kế thừa các chức năng này. Người dùng đã thử bản điện thoại trước đợt cải tiến.

**Giữ xuyên suốt** — Bảo toàn 77 KPI nguồn năm 2027 của 6 đơn vị. Dùng dữ liệu mô phỏng để thử. Không thay chính sách mật khẩu mặc định, phân quyền hay chi phí dịch vụ trong kế hoạch này. Viện được cập nhật và nộp tệp toàn Viện. Đơn vị xem kết quả chung, chỉ cập nhật và truy cập tệp của mình. Tiếp tục kiểm tra quyền ở máy chủ.

## v0.20.0 — Đăng nhập và thao tác trên điện thoại

- [ ] Cho phép nhớ tên đăng nhập trên máy cá nhân, có nút quên tài khoản. Tách tùy chọn này khỏi lưu mật khẩu và duy trì phiên.
- [ ] Thêm hiện/ẩn mật khẩu. Kiểm tra đề nghị lưu và tự điền sau lần đăng nhập thành công trên Safari iPhone và Chrome Android. Dùng trình quản lý mật khẩu của thiết bị, hỗ trợ xác thực sinh trắc học khi có. Không ghi mật khẩu vào bộ nhớ web hay nhật ký.
- [ ] Cho chọn duy trì đăng nhập tối đa 30 ngày trên máy cá nhân, mặc định tắt. Đồng bộ thời hạn phiên giữa máy chủ và cổng truy cập. Thu hồi khi đăng xuất, đổi hoặc đặt lại mật khẩu, khóa hoặc xóa tài khoản. Thử cả máy dùng chung.
- [ ] Mở trang đơn vị với kết quả của chính đơn vị ở đầu. Hiện số đạt/tổng và tỷ lệ, ghim KPI chưa xong, đánh dấu bản nháp, thêm nút cập nhật nhanh và lịch sử.
- [ ] Mỗi KPI hiển thị kết quả/mục tiêu, phần trăm khi tính được, phần còn thiếu, số minh chứng và ngày cập nhật. Ví dụ **3/5 bài · 60% · còn 2 bài**. Tách trạng thái đạt chỉ tiêu và tình trạng thiếu tệp.
- [ ] Tách từng tiêu chí trong KPI hỗn hợp. Giữ đúng dấu so sánh, ngưỡng tối đa, mục tiêu bằng 0 và mốc đạt/chưa đạt. Khi chưa có cách đo, ghi “Chưa định lượng”. Không tự gán 0% hay 100%.

**Nghiệm thu** — Thử màn hình hẹp, bàn phím ảo, cỡ chữ lớn và ứng dụng cài trên màn hình chính. Không bị che nút lưu. Mở biểu mẫu trong một lần chạm, chuyển tài khoản không lộ nháp. Nhắc chọn lại tệp khi mở lại nháp.

## v0.21.0 — Tổng quan Viện và chế độ họp

- [ ] Đặt tổng toàn Viện trên cùng. Hiện sáu đơn vị trong bảng gọn với ba cột Đơn vị, Đạt/Tổng, Tỷ lệ. Thêm thanh tiến độ, số cụ thể và nhãn chữ, tránh chỉ dựa vào màu.
- [ ] Sắp xếp theo tỷ lệ, chạm để mở chi tiết, quay lại giữ bộ lọc. Cho lọc chưa cập nhật, thiếu minh chứng và cần bổ sung. Hiện ngày cập nhật gần nhất và số KPI mới đạt trong tháng.
- [ ] So sánh tháng/quý từ báo cáo lũy kế cuối từng kỳ theo giờ Việt Nam. Phân biệt số mới đạt trong kỳ với chênh lệch ròng cuối kỳ. Nếu thiếu lịch sử để tái hiện trạng thái cũ, ghi rõ giới hạn.
- [ ] Chế độ họp toàn màn hình với chữ lớn, tổng toàn Viện, biểu đồ sáu đơn vị, mốc thời gian và nút thoát. Ẩn thông tin tài khoản, thông báo cá nhân và nội dung tệp khi trình chiếu.

**Quy tắc đếm** — Tính số KPI đạt chia tổng KPI đang theo dõi trong năm. Dùng báo cáo lũy kế mới nhất, mỗi KPI chỉ tính một lần. Giữ quy tắc hiện có với yêu cầu bổ sung còn mở. Tách số đạt theo báo cáo khỏi xác nhận nghiệm thu. Gắn nhãn rõ khi xem tập đã lọc. Tổng toàn Viện lấy từ tổng tử số và tổng mẫu số, không lấy trung bình tỷ lệ các đơn vị.

**Nghiệm thu** — Dữ liệu mẫu gồm 1/12 = 8,3%, 2/10 = 20% và toàn Viện 32/77 = 41,6%. Đối chiếu bảng, chi tiết, Excel và trình chiếu. Thử tìm tổng, đơn vị có tỷ lệ thấp nhất và mở danh sách cần bổ sung trong 10 giây.

## v0.22.0 — Minh chứng, thông báo và lịch sử

- [ ] Cảnh báo khi tệp trùng nội dung dù đổi tên. Phân biệt với gửi lại do lỗi mạng. Không xóa tệp cũ hoặc tiết lộ tệp ngoài phạm vi được xem.
- [ ] Khi hai người sửa cùng KPI, giữ nháp, chỉ rõ dữ liệu mới và phần đang nhập, cho đối chiếu trước khi nộp lại. Kiểm tra lịch sử trước/sau, tài khoản, ngày giờ và hành động. Tài khoản dùng chung chỉ xác định được tài khoản thao tác.
- [ ] Thông báo trong ứng dụng cho lần cập nhật mới và yêu cầu bổ sung. Có trạng thái đã đọc, mở đúng KPI và lọc theo quyền.
- [ ] Xem trước PDF và ảnh. Tải minh chứng theo đơn vị và năm, có tiến độ, danh sách tệp lỗi và cách thử lại. Không phát liên kết công khai.

**Nghiệm thu** — Dùng hai phiên cùng sửa, thử mất mạng và tải lại, kiểm tra tệp trùng, tệp lớn, tệp thiếu và truy cập chéo đơn vị. Chỉ hiển thị lịch sử phù hợp từng vai trò. Giữ đầy đủ nhật ký quản trị.

## v0.23.0 — Nhận diện và kiểm thử tổng thể

- [ ] Đối chiếu nhận diện chính thức của Viện và nghiên cứu biểu tượng lâm nghiệp. Dựng ba phương án nguyên bản gồm cây và biểu đồ, chữ IFS thành tán rừng, vòng sinh trưởng và dấu tích. Ưu tiên thử phương án chữ IFS.
- [ ] So sánh ở kích thước nhỏ, biểu tượng trình duyệt, màn hình chính iOS/Android và nền sáng/tối. Kiểm tra vùng cắt biểu tượng khi cài ứng dụng.
- [ ] Thử dòng ghi công nhỏ ở góc dưới. Phương án đề xuất **Một sản phẩm của Lim**. Phương án đầy đủ **Sản phẩm được phát triển bởi Lim**. Chốt câu trước khi thay dòng hiện tại.
- [ ] Kiểm thử lại đăng nhập, phiên, nháp, phân quyền, tính KPI, tệp, báo cáo, thông báo, nhật ký, sao lưu và khôi phục trên môi trường độc lập. Kiểm tra Dev không thể quản trị tài khoản cấp cao hơn và giao diện thông thường không lộ danh tính quản trị riêng.

**Nghiệm thu** — Chốt giao diện trước khi chụp ảnh hướng dẫn. Chế độ tối có ưu tiên thấp, xem xét sau khi các luồng chính đã ổn định.

## v1.0.0 — Sổ tay và nghiệm thu vận hành

- [ ] **Viện** — Đọc tổng quan, so sánh, lọc, trình chiếu, cập nhật toàn Viện và xuất báo cáo.
- [ ] **Đơn vị** — Đăng nhập, đổi mật khẩu, đọc chỉ tiêu, lưu nháp, cập nhật lũy kế, nộp tệp, bổ sung và xem lịch sử.
- [ ] **Dev** — Cấp, khóa, đặt lại tài khoản, phân đơn vị, quản lý danh mục và năm KPI, xử lý lỗi đồng bộ, tệp và quyền.
- [ ] **Owner** — Sổ tay riêng về bảo mật, quản trị Dev, kiểm tra nhật ký, Drive, sao lưu và phục hồi. Lưu riêng có kiểm soát truy cập. Không phát hành sổ tay này lên kho công khai, không dẫn chiếu trong ba sổ tay còn lại.
- [ ] Mỗi sổ tay có ảnh màn hình đã ẩn dữ liệu thật, các bước ngắn, kết quả mong đợi, lỗi thường gặp và phiên bản áp dụng. Ưu tiên ảnh điện thoại cho Viện và đơn vị.
- [ ] Cho người đại diện từng vai trò tự thực hiện theo sổ tay. Ghi nhận lỗi, sửa và thử lại. Chỉ chuyển sang vận hành chính thức sau nghiệm thu và xác nhận phát hành.

---

## Lịch sử kế hoạch đến v0.6.0

Cập nhật 30/12/2026 — v0.4.0. Mục tiêu: hệ thống KPI cấp viện, quản lý theo năm; không phát sinh chi phí mới.

### Hoàn thành
- [x] Dashboard và cấu trúc 77 KPI/6 đơn vị (public demo dùng dữ liệu giả lập).
- [x] Worker + D1, phân quyền tại máy chủ, append-only audit và lịch sử lũy kế.
- [x] Owner qua định danh đã xác thực; Dev/Viện/Đơn vị có tên đăng nhập do quản trị cấp.
- [x] Owner/Dev/Viện báo cáo, nộp minh chứng, nhận xét, yêu cầu bổ sung; đơn vị đọc tất cả KPI, ghi và truy cập tệp trong đơn vị mình.
- [x] Google Drive OAuth scope drive.file, credential mã hóa, xác minh đúng tài khoản, tạo thư mục gốc và health check.
- [x] 11/11 kiểm thử tự động, build thành công; QA live KPI riêng, trở về 77 KPI.

### Nghiệm thu trước khi mở cho Viện
- [ ] Tệp test phi nhạy cảm: upload thật một/nhiều tệp, lưu đúng thư mục, tải xuống và đối chiếu size/hash; kiểm tra sai đơn vị.
- [ ] Kiểm thử live tài khoản riêng Dev/Viện/đơn vị, logout, reset, lock, thu hồi session và truy cập ngoài allowlist.
- [ ] Chốt cổng đăng nhập/site audience với Owner; chưa mở public hệ thống đang chạy.
- [ ] Kiểm tra file CSV tải xuống, bổ sung XLSX nếu cần.
- [ ] Rà KPI chưa định lượng, công thức và quy trình báo cáo; theo dõi quota/tải, phân trang.
- [ ] Backup DB và Drive, khôi phục thử, chính sách lưu giữ/bàn giao hợp lệ. File Drive không bất biến tuyệt đối với chủ sở hữu/admin.
- [ ] Hướng dẫn sử dụng, tạo tài khoản chính thức sau nghiệm thu.
- [ ] Chốt chi phí/hạn mức hosting trước khi mở chính thức. Không bật billing, trial trả phí, VM, Cloud SQL, Cloud Storage hoặc dịch vụ trả phí. Nếu hạn mức hết, dừng và chọn phương án miễn phí được phê duyệt.

### Quy tắc source control
Public repository chỉ lưu mã nguồn, migration, test, tài liệu, demo catalog và cấu hình mẫu. Không commit thông tin nội bộ/secret/backup dữ liệu. Source thực tế trên hosting có catalog được phép sử dụng và runtime secrets riêng; không dùng public demo để ghi đè production. Mọi thay đổi có commit/changelog, test trước triển khai.


### Cập nhật v0.5.1
- Tự đặt/đặt lại mật khẩu: hoàn tất; 12/12 kiểm thử tự động đạt.
- Drive live: nộp và đọc lại 2 tệp thử đạt.
- Đăng nhập Dev/Viện/đơn vị live, kiểm tra hiển thị chức năng theo vai trò; chặn cập nhật chéo, đổi/reset mật khẩu, khóa tài khoản QA: đạt.
- KPI test đã lưu trữ. 77 chỉ tiêu chính thức được giữ nguyên.
- Cổng truy cập hosting vẫn riêng tư. Cần Owner duyệt phương án cho các đơn vị truy cập thực tế, thử mọi vai trò ngoài allowlist, backup/restore và tệp lớn; không mở ra ngoài lúc nghiệm thu.

### Cập nhật v0.6.0
- Hoàn tất tên đăng nhập @ và dấu chấm; tự đồng bộ 30 giây và cảnh báo kết quả cũ.
- Đã kiểm thử khôi phục DB độc lập; 2 bản sao mã hóa thật đã lưu Drive và kiểm chứng.
- Tệp gần giới hạn 19 MiB nộp/đọc lại đạt, 21 MiB bị từ chối. Kiểm thử hai vai trò chia sẻ dữ liệu QA trên Site.
- 77 KPI chính thức giữ nguyên; không cấp tài khoản chính thức. Cần chốt phương án mở quyền cổng hosting cho các đơn vị, kiểm tra tải CSV xuống đĩa ngoài kết nối hiện tại, phương án sao lưu độc lập tệp gốc/lịch sao lưu nếu cần.
