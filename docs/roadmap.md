# Kế hoạch phát triển IFS KPI

## Bản chạy độc lập · 02/01/2027

- [x] Tách dịch vụ web khỏi workspace cũ. Đã kiểm tra trang đăng nhập, tổng quan, danh mục, hộp thoại cấp tài khoản, nhật ký trong ngày và đăng xuất trên máy tính.
- [x] Owner, Dev, Viện và Đơn vị dùng tài khoản nội bộ. Khi dùng bản web, mã truy cập riêng được thay mới khi cấp lại mật khẩu. Viện được quản lý danh mục, không quản lý tài khoản hoặc nhật ký hệ thống.
- [x] Kiểm thử bốn vai trò, lưu báo cáo, nhận xét, đọc lại minh chứng và phục hồi bản sao thử trên SQLite độc lập bằng `node scripts/check-cloud.mjs` sau khi dựng bản riêng.
- [x] Bật lưu minh chứng trong cơ sở dữ liệu và kiểm tra điểm phục hồi D1 Time Travel. Cửa sổ khôi phục tại thời điểm kiểm tra là 7 ngày.
- [ ] Kiểm thử điện thoại do người dùng phụ trách. Cần thử tệp thật của đơn vị, giám sát dung lượng và rà soát nhu cầu lưu bản sao dài hạn ngoài D1.
- [ ] Dữ liệu lịch sử của hệ thống trước chưa được phục hồi. Danh mục mới bắt đầu với kết quả trống.

Mã công khai không chứa danh mục nội bộ, cấu hình riêng, bản dựng triển khai, mã truy cập hay bản sao dữ liệu. Không triển khai gói từ bộ dữ liệu thử vào hệ thống thật.

## Các mốc trước khi chuyển dịch vụ

**01/01/2027 · Mã nguồn v0.21.0 · Ưu tiên khôi phục dữ liệu và chuyển sang Cloudflare độc lập**

Mục tiêu là giúp Viện nắm tiến độ toàn Viện và từng đơn vị trong 10 giây trên điện thoại. Người cập nhật cần thấy ngay KPI còn thiếu gì và mở được biểu mẫu từ chính dòng đó.

[Quy trình khôi phục](#khoi-phuc) · [Lịch sử phát triển](#lich-su) · [Kế hoạch v0.20.0 đến v1.0.0](#ke-hoach) · [Bản kế hoạch ban đầu](#ban-cu)

<a id="khoi-phuc"></a>

## Ưu tiên trước v0.22.0 — Khôi phục IFS KPI và chuyển sang Cloudflare độc lập

**Đã mở [bản xem chỉ dùng dữ liệu mẫu](https://ifs-kpi-qa.hieuquyen289.workers.dev/). Đã dựng lại danh mục ngoại tuyến. Chưa phục hồi lịch sử hoặc chuyển cổng.** Mục tiêu là giữ địa chỉ truy cập hiện tại nếu khả thi và vận hành được khi không còn quyền truy cập ChatGPT, workspace hoặc thuê bao Plus. GitHub lưu mã nguồn. Cloudflare Workers phục vụ giao diện và API, D1 lưu dữ liệu nghiệp vụ, Google Drive TUAF lưu minh chứng. Duy trì gói miễn phí và kiểm tra hạn mức thực tế trước khi chuyển.

### 1. Xác định nguồn dữ liệu có thể phục hồi

- [x] Đối chiếu mã Worker đang chạy với trang lỗi. Cổng vẫn hoạt động, chuyển tiếp tới Site gốc trả về “Site not found”. Worker này không gắn trực tiếp với D1. Chưa xác định tình trạng D1 gốc.
- [x] Kiểm kê trên Drive TUAF ngày 01/01/2027. Đã thấy thư mục năm 2027 và ba tệp sao lưu mã hóa. Chưa xác minh nội dung hoặc mức độ đầy đủ của minh chứng. Bằng chứng kiểm tra Cloudflare và Drive lưu trong trao đổi nội bộ ngày 01/01/2027.
- [x] Ngày 01/01/2027, Owner xác nhận workspace cũ không còn. Codex kiểm tra tài khoản Cloudflare hiện có, không thấy D1 nào trước khi tạo D1 thử. Chưa rõ tình trạng D1 bên hosting cũ. Giữ nguyên ba bản sao mã hóa.
- [x] Ngày 01/01/2027, Owner cung cấp bảng nguồn. Codex xác minh 77 KPI thuộc 6 đơn vị. Giữ tệp, bản đối chiếu và dữ liệu chuyển đổi trong hồ sơ riêng.
- [ ] Lập bảng đối chiếu riêng theo thời điểm sao lưu, phiên bản dữ liệu, danh tính Owner, danh mục, tài khoản, báo cáo, nhật ký và tệp. Xác định mọi thay đổi sau mốc sao lưu. Không gửi khóa qua chat hoặc đưa dữ liệu thật, đường dẫn nội bộ hay bản sao lên GitHub.

Chưa xác định được nơi lưu `DRIVE_TOKEN_KEY` và `LOCAL_AUTH_KEY` gốc. Chưa giải mã ba bản sao hoặc xác minh danh tính Owner gốc.

### 2. Dựng môi trường độc lập để thử

- [x] Chuẩn bị hai bản Worker độc lập để thử và phục hồi cùng công cụ kiểm kê ngoại tuyến trong [PR nháp #1](https://github.com/lim289/ifs-kpi-management/pull/1). Chưa gộp mã hoặc triển khai lên Cloudflare.
- [x] Đạt 52/52 kiểm thử cục bộ với SQLite và Google mô phỏng. Đã xuất bản mã hóa và phục hồi 77 KPI mẫu của 6 đơn vị vào cơ sở dữ liệu trống, kiểm tra từ chối khóa sai và chặn ghi đè. Xem [kết quả và hướng dẫn chạy thử](https://github.com/lim289/ifs-kpi-management/blob/427bc96bc0e3dffb46f7457932959bd18fa91aee/cloudflare/standalone/README.md). Các mục dưới đây cần kiểm tra trên hạ tầng thật.

- [ ] Tách Worker thử và D1 trống khỏi cổng hiện tại. Dùng mã v0.21.0, đóng gói giao diện và backend, gắn D1 với tên `DB`, áp dụng migration trong `drizzle/`. Kiểm tra cấu hình triển khai không còn gọi Site cũ. Chặn khởi tạo bằng danh mục giả lập trên môi trường phục hồi.
- [ ] Thiết lập xác thực và khôi phục quyền Owner độc lập với ChatGPT. Kiểm tra ánh xạ đúng Owner gốc trước khi nhập dữ liệu. Giữ quyền Dev, Viện và đơn vị. Xác minh quyền ở máy chủ và thu hồi phiên cũ.
- [ ] Cấu hình bí mật riêng cho từng môi trường. Kiểm tra địa chỉ chuyển hướng OAuth, tài khoản Drive TUAF, quyền và liên kết tệp. Thử bằng dữ liệu giả, tách khỏi thư mục nghiệp vụ.

#### Kết quả thử trực tuyến ngày 01/01/2027

- [x] Codex tạo Worker và D1 riêng, gắn DB và chạy bốn migration qua Console. Kiểm tra thấy 41 bảng, 12 chỉ mục tường minh và 6 trigger. Chưa chạy nghiệp vụ trên D1.
- [x] Triển khai bản chỉ xem với 77 KPI mẫu của 6 đơn vị. Bản này không đọc DB hoặc Drive. Kiểm tra tổng quan, lọc 47 KPI chưa cập nhật, vào và thoát trình chiếu. Build và 53/53 kiểm thử cục bộ đạt. Xem [biên bản QA](https://github.com/lim289/ifs-kpi-management/blob/d94d900346232d764f34af69dd4d199233be5e9b/cloudflare/standalone/README.md).
- [ ] Kiểm tra bản có xác thực với danh tính Google đã xác minh và cấu hình riêng, sau đó thử đọc ghi D1 và Drive trên bộ thử. Chưa có bằng chứng nghiệm thu cho bước 3–5.

### 3. Phục hồi và đối chiếu

- [x] 01/01/2027, Codex đã thử nhập từ Excel qua API cục bộ trên SQLite, khởi tạo lại không nhân đôi và đọc lại đủ 77 KPI, 6 đơn vị. Đã tạo bản xem nội bộ ngoại tuyến. Không nhập dữ liệu vào QA công khai.
- [x] 02/01/2027: lập bảng đối chiếu nội bộ 77 KPI, 88 tiêu chí, đơn vị tính, dấu so sánh, cách tính, kỳ đo và minh chứng. Giữ ngưỡng theo nguồn. Kiểm tra schema đạt 77/77. Không công khai nội dung dữ liệu.
- [x] 02/01/2027, Owner chốt tiêu chí không có ngưỡng số rõ ràng dùng Đạt/Không đạt. Bản danh mục riêng có 8 tiêu chí dạng trạng thái và 80 tiêu chí theo ngưỡng số. Không gán kết quả khi chưa có báo cáo. Cập nhật hiển thị và xuất dữ liệu trên PR nháp #1; 54/54 kiểm thử cục bộ đạt.
- [x] 02/01/2027, chốt 5 KPI còn lại theo Đạt/Không đạt. Tổng cộng 75 tiêu chí số và 13 tiêu chí trạng thái. Giữ nguyên nội dung yêu cầu, phân biệt chưa báo cáo với không đạt.
- [x] Bản nội bộ đã kiểm tra phân quyền bốn vai trò và giới hạn tài khoản Viện. 56/56 kiểm thử cục bộ đạt, gồm thay đổi danh mục và diễn tập phục hồi. Mã mới được giữ riêng, chưa phát hành.
- [ ] Hoàn tất xác thực và nghiệm thu trực tuyến, thử thao tác ở từng vai trò trước khi mở ghi.
- [ ] Đối chiếu năm trong tiêu đề, số thứ tự khuyết, mã mới và bộ tiêu chí đã chốt trước khi tính kết quả. Chưa phục hồi tài khoản, báo cáo, lịch sử và liên kết minh chứng.

- [ ] Ưu tiên bản xuất từ D1 gốc đã xác minh. Nếu không truy cập được D1, kiểm tra bản `.ifsbak` mới nhất theo [quy trình phục hồi](backup-recovery.md). Xác nhận đúng Owner và khóa gốc. Chỉ phục hồi vào D1 trống, chưa khởi tạo dữ liệu. Nếu bản mới lỗi, kiểm tra bản trước và ghi rõ khoảng dữ liệu thiếu.
- [ ] Nếu thiếu khóa giải mã, dừng nhánh phục hồi bản mã hóa. Tìm bản xuất độc lập hoặc bộ KPI chính thức đã được Viện xác nhận. Liệt kê phần có thể dựng lại và phần chưa thể lấy lại, kể cả lịch sử và tài khoản. Chỉ dựng lại sau khi Owner duyệt phạm vi.
- [ ] Đối chiếu 77 KPI nguồn năm 2027 của 6 đơn vị theo mã, mục tiêu, tiêu chí và đơn vị phụ trách. So khớp số bản ghi từng bảng, lịch sử, quyền, liên kết và nội dung tệp theo mã kiểm tra. Ghi riêng sai lệch để xử lý trước khi mở ghi.

### 4. Nghiệm thu và kiểm tra sao lưu độc lập

- [ ] Chạy `npm test` và `npm run build` với Node 24. Đối chiếu [QA v0.21.0](qa-021.md). Kiểm tra đăng nhập, phân quyền chéo đơn vị, cập nhật đồng thời, nháp, báo cáo lũy kế, Excel, trình chiếu và nhật ký. Dùng bộ thử riêng cho mọi thao tác ghi thử.
- [ ] Thử tải lên, gián đoạn mạng, gửi lại và tải xuống trên máy tính, iPhone và Android. Đo CPU, số yêu cầu, số dòng D1 đọc/ghi và dung lượng khi nhiều người cùng dùng. Nếu vượt hạn mức miễn phí, tối ưu rồi thử lại. Không tự bật dịch vụ trả phí.
- [ ] Thiết lập lịch sao lưu và cảnh báo khi sao lưu thất bại. Lưu bản sao minh chứng gốc độc lập với Drive và bảo quản khóa riêng. Diễn tập phục hồi vào môi trường trống thứ hai, kiểm tra đăng nhập và đọc lại tệp khi không dùng Site cũ.

### 5. Chuyển cổng và theo dõi

- [ ] Trước khi chuyển, Owner duyệt kết quả đối chiếu và các khoảng thiếu đã xác định. Lưu cấu hình, mã Worker và bản sao cuối. Nếu nguồn cũ còn nhận cập nhật, tạm ngừng ghi và đồng bộ phần phát sinh trước khi chuyển.
- [ ] Thử trên địa chỉ riêng trước. Khi đạt, chuyển cổng hiện tại sang backend độc lập. Kiểm tra lại OAuth, đăng nhập và quyền truy cập trên địa chỉ chính thức trước khi mở ghi. Chỉ duy trì một nguồn ghi.
- [ ] Nếu sai quyền, sai số liệu hoặc lỗi lưu tệp, ngừng ghi, bảo toàn mọi cập nhật mới và chuyển sang chế độ bảo trì. Chỉ quay về bản đã kiểm chứng còn hoạt động. Cấu hình chuyển tiếp tới Site đang lỗi không phải phương án phục hồi.
- [ ] Theo dõi lỗi, hạn mức và lần sao lưu đầu tiên sau chuyển đổi. Cập nhật README, hướng dẫn vận hành, changelog và biên bản nghiệm thu. Owner xác nhận hệ thống chạy độc lập trước khi tiếp tục v0.22.0.

**Cách cập nhật tiến độ** — Sau mỗi bước, ghi ngày, người phụ trách, môi trường, kết quả, bằng chứng và việc tiếp theo. Chỉ đánh dấu hoàn thành phần đã kiểm chứng. Lưu bằng chứng nhạy cảm trong hồ sơ nội bộ. Các mục nghiệm thu thiết bị còn mở ở v0.20.0 và v0.21.0 tiếp tục áp dụng.

<a id="lich-su"></a>

## Lịch sử phát triển từ v0.1.0 đến v0.21.0

Các mốc dưới đây mô tả chức năng tại thời điểm từng bản. Quy định đăng nhập và phân quyền đã thay đổi qua các phiên bản. Xem [nhật ký phát hành](../CHANGELOG.md) và [kế hoạch bảo trì, kiểm thử](maintenance-roadmap.md) để tra cứu chi tiết.

### Xây dựng hệ thống và đưa dữ liệu lên máy chủ

| Phiên bản | Nội dung đã thực hiện |
|---|---|
| v0.1.0 | Nhập 77 KPI của 6 đơn vị từ Excel. Dựng bản thử tổng quan, cập nhật nhiều lần, minh chứng, nhận xét, nhật ký và xuất CSV. |
| v0.2.0 | Chuyển từ bản thử trên trình duyệt sang Worker và D1. Máy chủ kiểm tra quyền, khóa năm và bảo vệ lịch sử. Tích hợp Google Drive. |
| v0.3.0 | Thêm đăng nhập bằng tên và mật khẩu, giới hạn lần thử sai, thu hồi phiên. Phân phạm vi nộp kết quả và minh chứng theo đơn vị. |
| v0.4.0 | Cho các đơn vị xem tiến độ, lịch sử và trao đổi toàn Viện. Chỉ cập nhật và tải tệp trong phạm vi được cấp. |
| v0.5.0 | Cải thiện cấp và đặt lại mật khẩu, bảo vệ thông tin đăng nhập và đối chiếu minh chứng thử. |
| v0.5.1 | Thêm hộp xác nhận trong ứng dụng khi lưu trữ hoặc khôi phục KPI. |
| [v0.6.0](https://github.com/lim289/ifs-kpi-management/commit/a0c29109115c97293af6d31b9f24c29e74dedd2e) | Hỗ trợ tên đăng nhập có @ và dấu chấm, đồng bộ sau 30 giây, sao lưu mã hóa lên Drive và khôi phục vào cơ sở dữ liệu trống. |

### Bảo vệ dữ liệu, mở cổng truy cập và thử trên điện thoại

| Phiên bản | Nội dung đã thực hiện |
|---|---|
| [v0.7.0](https://github.com/lim289/ifs-kpi-management/commit/650efed3638fd0e98568aa3b8c76ca05bf1697a5) | Bảo vệ danh mục gốc 2027, kiểm tra phiên và chặn ghi đè khi báo cáo đã thay đổi. |
| [v0.8.0](https://github.com/lim289/ifs-kpi-management/commit/d01f933f0e3e9ac2459a073120ad1ecaa257eb9d) | Kiểm tra tính toàn vẹn minh chứng, xuất danh sách tệp để đối chiếu bản sao ngoại tuyến. |
| [v0.9.0](https://github.com/lim289/ifs-kpi-management/commit/8771975efb4b6c63ee709ec9ef4865f57dc92814) | Sao chép năm, nhập mục tiêu năm mới bằng CSV, xem trước và kiểm tra dữ liệu trước khi lưu. |
| [v0.10.0](https://github.com/lim289/ifs-kpi-management/commit/d3f642e2f13ff0b248c0c9a1290d17b97378491c) | Kiểm tra lịch sao lưu tuần khi quản trị truy cập, phục hồi theo lô, xuất thư mục và xác minh tệp ngoại tuyến. Điều chỉnh thanh bên trên màn hình hẹp. |
| [v0.11.0](https://github.com/lim289/ifs-kpi-management/commit/d42736d24104643449eeccc74880a82df1a951df) | Bổ sung giao diện di động, kiểm thử phiên đồng thời và diễn tập khôi phục dữ liệu trên môi trường riêng. |
| [v0.12.0](https://github.com/lim289/ifs-kpi-management/commit/24fac1310a4fa57f58155bd59f4127f6a08176db) | Mở màn hình đăng nhập cho khách, bảo vệ API và hỗ trợ cài ứng dụng web. Sau đó [triển khai cổng Cloudflare](https://github.com/lim289/ifs-kpi-management/commit/4bc533c61aa7dbe46a4c82a3220feb5269ea493b). |
| [v0.13.0](https://github.com/lim289/ifs-kpi-management/commit/92d307e5b5d0d33a6b0d0afdf074710300931565) | Thử nộp và đọc lại tệp qua Cloudflare và Drive. Kiểm tra bố cục ở chiều rộng 320, 390 và 430 px. |
| [v0.14.0](https://github.com/lim289/ifs-kpi-management/commit/decd534b23d74aa38aa4a4f0464fcbf5fea0de9f) | Thử 12 phiên đồng thời, xử lý gửi lại khi gián đoạn và kiểm tra tệp phục hồi. |
| v0.14.1 | Giới hạn tài khoản xem thử trên điện thoại ở quyền đọc, chặn ghi và truy cập tệp minh chứng. |

### Hoàn thiện tài khoản, báo cáo và nhật ký

| Phiên bản | Nội dung đã thực hiện |
|---|---|
| [v0.15.0](https://github.com/lim289/ifs-kpi-management/commit/745c699ff73827d06e3927b7eafbdbc9d417487b) | Tự đổi mật khẩu, lưu lịch sử tài khoản đã xóa, bảo vệ quyền quản trị Dev và phân trang nhật ký theo giờ Việt Nam. |
| v0.16.0 | Chuyển sang một tài khoản hoạt động cho mỗi đơn vị. Viện cập nhật toàn Viện. Chỉ quản trị viên tạo và đóng yêu cầu bổ sung. |
| [v0.17.0](https://github.com/lim289/ifs-kpi-management/commit/3cf2b7454f2358c687eb591bb50c233f4d8fcf79) | Bỏ mã riêng, dùng hai trường đăng nhập, đổi mật khẩu tùy chọn. Bổ sung sao lưu độc lập và hướng dẫn vận hành. |
| [v0.17.1](https://github.com/lim289/ifs-kpi-management/commit/66a5a111ff148a5c66f8ab3ef18b60f6956412cd) | Thêm dòng ghi công Lim, làm rõ KPI chưa cập nhật và chỉ tính lần đăng nhập thất bại vào hạn mức. |
| [v0.18.0](https://github.com/lim289/ifs-kpi-management/commit/25aac295d5b39326a33a725532a5b3ee52898819) | Lưu nháp trong thẻ trình duyệt, so sánh đơn vị, xuất Excel ba trang, lọc nhật ký theo tài khoản, ngày và thao tác. Giới hạn truy cập nhật ký. [Biên bản kiểm thử](qa-018.md). |
| [v0.19.0](https://github.com/lim289/ifs-kpi-management/commit/175698405b31f6aa1b09b2e90050c68b1e371af1) | Dùng chung trang đăng nhập cho mọi vai trò. Xác minh danh tính quản trị khi đặt mật khẩu lần đầu và thu hồi phiên cũ khi đổi mật khẩu. |
| v0.20.0 | Nhớ tên, phiên 30 ngày tùy chọn, tiến độ đơn vị, thẻ KPI và thao tác nhanh. [Biên bản kiểm thử](qa-020.md). |
| v0.21.0 | Tổng quan Viện, lọc nhanh, so sánh tháng/quý, trình chiếu và đối chiếu Excel. [Biên bản kiểm thử](qa-021.md). |

Hai mốc v0.14.1 và v0.16.0 được đối chiếu từ lịch sử triển khai, không có commit phát hành riêng tương ứng trên nhánh công khai.

<a id="ke-hoach"></a>

## Kế hoạch từ v0.20.0 đến v1.0.0

### Cách theo dõi

Ưu tiên [quy trình khôi phục](#khoi-phuc) trước khi tiếp tục v0.22.0, v0.23.0 và v1.0.0. Các ô trống là việc dự kiến. Chỉ đánh dấu hoàn thành khi có kết quả kiểm thử, thiết bị hoặc môi trường đã thử và liên kết bằng chứng. Nếu kế hoạch cũ khác với phần này, dùng phần này cho các bản tiếp theo.

**Đã có ở v0.19.0** — Đăng nhập chung, biểu mẫu hỗ trợ tự điền, tự đổi mật khẩu, thu hồi phiên, nháp theo thẻ trình duyệt, chặn ghi đè báo cáo cũ, so sánh đơn vị, Excel ba trang và bộ lọc nhật ký. Kế thừa các chức năng này. Người dùng đã thử bản điện thoại trước đợt cải tiến.

**Giữ xuyên suốt** — Bảo toàn 77 KPI nguồn năm 2027 của 6 đơn vị. Dùng dữ liệu mô phỏng để thử. Không thay chính sách mật khẩu mặc định, phân quyền hay chi phí dịch vụ trong kế hoạch này. Viện được cập nhật và nộp tệp toàn Viện. Đơn vị xem kết quả chung, chỉ cập nhật và truy cập tệp của mình. Tiếp tục kiểm tra quyền ở máy chủ.

## v0.20.0 — Đăng nhập và thao tác trên điện thoại

- [x] Cho phép nhớ tên đăng nhập trên máy cá nhân, có nút quên tài khoản. Tách tùy chọn này khỏi lưu mật khẩu và duy trì phiên.
- [x] Thêm hiện/ẩn mật khẩu và hỗ trợ trình quản lý mật khẩu của thiết bị. Không ghi mật khẩu vào bộ nhớ web hay nhật ký.
- [x] Cho chọn duy trì đăng nhập tối đa 30 ngày trên máy cá nhân, mặc định tắt. Đồng bộ thời hạn phiên giữa máy chủ và cổng truy cập. Thu hồi khi đăng xuất, đổi hoặc đặt lại mật khẩu, khóa hoặc xóa tài khoản. Thử cả máy dùng chung.
- [x] Mở trang đơn vị với kết quả của chính đơn vị ở đầu. Hiện số đạt/tổng và tỷ lệ, ghim KPI chưa xong, đánh dấu bản nháp, thêm nút cập nhật nhanh và lịch sử.
- [x] Mỗi KPI hiển thị kết quả/mục tiêu, phần trăm khi tính được, phần còn thiếu, số minh chứng và ngày cập nhật. Ví dụ **3/5 bài · 60% · còn 2 bài**. Tách trạng thái đạt chỉ tiêu và tình trạng thiếu tệp.
- [x] Tách từng tiêu chí trong KPI hỗn hợp. Giữ đúng dấu so sánh, ngưỡng tối đa, mục tiêu bằng 0 và mốc đạt/chưa đạt. Khi chưa có cách đo, ghi “Chưa định lượng”. Không tự gán 0% hay 100%.

**[Kết quả kiểm thử](qa-020.md)** — Đã thử màn hình hẹp và chữ lớn trong Chrome, mở biểu mẫu một chạm, chuyển tài khoản, khôi phục nháp và nhắc chọn lại tệp. Cả sáu phần đã triển khai. Nghiệm thu thiết bị còn mở.

- [ ] Kiểm tra lời nhắc lưu và tự điền mật khẩu sau khi đăng nhập trên Safari iPhone và Chrome Android, kể cả sinh trắc học nếu có.
- [ ] Kiểm tra bàn phím ảo không che nút lưu, cài đặt và mở từ màn hình chính trên điện thoại thật.

## v0.21.0 — Tổng quan Viện và chế độ họp

- [x] Đặt tổng toàn Viện trên cùng. Hiện sáu đơn vị trong bảng gọn với ba cột Đơn vị, Đạt/Tổng, Tỷ lệ. Thêm thanh tiến độ, số cụ thể và nhãn chữ, tránh chỉ dựa vào màu.
- [x] Sắp xếp theo tỷ lệ, chạm để mở chi tiết, quay lại giữ bộ lọc. Cho lọc chưa cập nhật, thiếu minh chứng và cần bổ sung. Hiện ngày cập nhật gần nhất và số KPI mới đạt trong tháng.
- [x] So sánh tháng/quý từ báo cáo lũy kế cuối từng kỳ theo giờ Việt Nam. Phân biệt số mới đạt trong kỳ với chênh lệch ròng cuối kỳ. Nếu thiếu lịch sử để tái hiện trạng thái cũ, ghi rõ giới hạn.
- [x] Chế độ họp toàn màn hình với chữ lớn, tổng toàn Viện, biểu đồ sáu đơn vị, mốc thời gian và nút thoát. Ẩn thông tin tài khoản, thông báo cá nhân và nội dung tệp khi trình chiếu.

**Quy tắc đếm** — Tính số KPI đạt chia tổng KPI đang theo dõi trong năm. Dùng báo cáo lũy kế mới nhất, mỗi KPI chỉ tính một lần. Giữ quy tắc hiện có với yêu cầu bổ sung còn mở. Tách số đạt theo báo cáo khỏi xác nhận nghiệm thu. Gắn nhãn rõ khi xem tập đã lọc. Tổng toàn Viện lấy từ tổng tử số và tổng mẫu số, không lấy trung bình tỷ lệ các đơn vị.

**Nghiệm thu** — Dữ liệu mẫu gồm 1/12 = 8,3%, 2/10 = 20% và toàn Viện 32/77 = 41,6%. Đối chiếu bảng, chi tiết, Excel và trình chiếu. Thử tìm tổng, đơn vị có tỷ lệ thấp nhất và mở danh sách cần bổ sung trong 10 giây.

**[Kết quả v0.21.0](qa-021.md)** — Đã triển khai bốn mục. Qua 45/45 kiểm thử mã vận hành và 51/51 kiểm thử mã công khai. Đã đối chiếu trên Chrome với các khung 320, 390, 430 và 1.280 px.

- [ ] Nghiệm thu trên iPhone, Android và máy chiếu thực. Đo lại mốc 10 giây với người dùng Viện, tách khỏi phép thử tự động.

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

<a id="ban-cu"></a>

## Bản kế hoạch ban đầu đến v0.6.0

Giữ nguyên để đối chiếu. Các ô bên dưới phản ánh thời điểm lập kế hoạch cũ.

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
