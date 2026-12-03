# Hệ thống quản lý khách sạn và homestay

Đồ án môn học được phát triển bằng Python và Django, sử dụng PostgreSQL.

## Yêu cầu

- Windows và PowerShell
- Python 3.10 trở lên, có lệnh `py`
- Node.js `>=20.19 <21`, `>=22.13 <23` hoặc `>=24`, và npm (chạy giao diện React)
- Git

## Chạy website trên Windows

Website React cần **hai tiến trình chạy cùng lúc**: Django (API) tại cổng `8000` và Vite (giao diện) tại cổng `5173`. Nếu dừng một tiến trình, phần tương ứng sẽ không hoạt động; chạy lại lệnh của tiến trình đó để bật lại. Không cần sửa code mỗi lần chạy.

### Cài đặt lần đầu

1. Clone repository và cài Python dependencies:

   ```powershell
   git clone https://github.com/lemon180205/QLKS.git
   Set-Location QLKS
   # Chỉ chạy lệnh tạo venv nếu thư mục .venv chưa tồn tại
   py -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

   Nếu repository đã có `.venv`, không tạo lại; dùng chính môi trường đó. Không trộn lệnh giữa `.venv` và `venv`.

2. Tạo `.env` từ mẫu:

   ```powershell
   Copy-Item .env.example .env
   ```

   Mở `.env`, điền thông tin PostgreSQL cho `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` và `DB_PORT`. PostgreSQL phải được cài và đang chạy; nếu cần, mở **Services** trong Windows, tìm dịch vụ PostgreSQL rồi chọn **Start**. Tạo database có tên khớp với `DB_NAME` (mặc định `qlks`) trong pgAdmin nếu database đó chưa tồn tại.

   Không cần cấu hình SMTP hoặc MoMo để chạy giao diện React cơ bản. Chỉ điền các giá trị đó khi chủ động kiểm thử gửi email hoặc MoMo; không chia sẻ `.env` và không đưa file này lên GitHub.

3. Tạo bảng database và tài khoản quản trị một lần:

   ```powershell
   .\.venv\Scripts\python.exe manage.py migrate
   .\.venv\Scripts\python.exe manage.py createsuperuser
   ```

   `createsuperuser` chỉ cần chạy một lần cho mỗi database. Khi được hỏi, nhập tên đăng nhập, email nếu cần và mật khẩu; ký tự mật khẩu không hiển thị khi gõ. Migration đầu tiên tạo dữ liệu mẫu cho phòng và dịch vụ.

### Bật website mỗi lần sử dụng

Trước tiên, bảo đảm PostgreSQL đang chạy. Trong VS Code chọn **Terminal → New Terminal** hai lần. Giữ cả hai terminal mở khi dùng website.

**Terminal 1 — Django API** (tại thư mục gốc `QLKS`):

```powershell
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

Chờ dòng `Starting development server at http://127.0.0.1:8000/`.

**Terminal 2 — React/Vite** (cũng tại thư mục gốc `QLKS`):

Chỉ lần đầu sau khi clone, cài dependencies frontend:

```powershell
npm.cmd --prefix frontend ci
```

Sau đó bật giao diện:

```powershell
npm.cmd --prefix frontend run dev
```

Mở URL Vite hiển thị trong terminal, thường là:

- Website React: http://localhost:5173/
- Admin React: http://localhost:5173/quan-tri
- Django Admin: http://localhost:5173/admin/

Vite tự chuyển API, ảnh và Django Admin tới backend ở `127.0.0.1:8000`. Dùng tài khoản nhân viên có **Staff status** để đăng nhập Admin React; khách hàng thông thường không dùng được khu vực này.

### Dừng, bật lại và xử lý lỗi kết nối

- Nhấn **Ctrl+C** trong terminal của tiến trình muốn dừng. Đóng terminal hoặc bấm nút dừng cũng kết thúc tiến trình đó; đây không phải lỗi code.
- Muốn bật lại Django, chạy lại lệnh ở **Terminal 1**. Muốn bật lại Vite, chạy lại lệnh ở **Terminal 2**. Nếu đóng terminal, mở terminal mới tại thư mục gốc `QLKS` rồi chạy lại lệnh tương ứng.
- Nếu thấy `[vite] http proxy error` cùng `ECONNREFUSED 127.0.0.1:8000`, Django đang tắt hoặc không chạy ở cổng `8000`: bật lại Django trước, rồi tải lại trang. Thông báo đăng nhập không khôi phục được phiên hoặc dịch vụ báo `502` cũng có thể xuất hiện vì cùng nguyên nhân.
- Nếu Django báo không kết nối được database ở cổng `5432`, khởi động PostgreSQL và kiểm tra các giá trị DB trong `.env`. Sau khi nhận code có migration mới, chạy một lần:

  ```powershell
  .\.venv\Scripts\python.exe manage.py migrate
  ```

- Nếu cổng `8000` đã được một tiến trình Django khác sử dụng, không chạy thêm bản thứ hai; quay lại terminal đang chứa server đó. Có thể kiểm tra cổng bằng:

  ```powershell
  Get-NetTCPConnection -State Listen -LocalPort 8000,5173
  ```

Kiểm tra frontend từ thư mục gốc:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

## Dashboard và quản lý khách sạn

Admin React cung cấp dashboard, xử lý yêu cầu đặt phòng, ghi dịch vụ/check-in/check-out, quản lý phòng/loại phòng/dịch vụ và báo cáo doanh thu theo tháng. Nghiệp vụ đặt hộ qua điện thoại tạo đơn ở trạng thái chờ xác nhận; nếu SMTP được cấu hình, hệ thống gửi email cho khách có địa chỉ email. Django Admin bên dưới vẫn được giữ lại và tiếp tục hỗ trợ các chức năng quản trị hiện có.

Trang `/admin/` là dashboard quản trị, có thanh điều hướng bên trái và thống kê tổng số phòng, phòng thường, phòng VIP, tình trạng phòng, số tầng và dịch vụ. Dùng mũi tên ở đầu mỗi nhóm trong thanh bên để thu gọn hoặc mở các tiện ích; nhóm đang mở hiển thị những tác vụ có thể truy cập. Đăng nhập bằng tài khoản superuser để sử dụng các tác vụ:

- **Phòng**: thêm và cập nhật số phòng, tầng, loại phòng và trạng thái.
- **Loại phòng**: quản lý hạng thường/VIP, sức chứa, giá mỗi đêm và ảnh.
- **Dịch vụ**: quản lý dịch vụ ăn uống, giặt ủi hoặc dịch vụ khác; cập nhật giá và trạng thái phục vụ.
- **Yêu cầu đặt phòng**: xem thông tin khách, lịch lưu trú và tổng giá dự kiến; cập nhật trạng thái chờ xác nhận, đã xác nhận, đang lưu trú, đã trả phòng hoặc đã hủy. Khi khách đang lưu trú, mở đơn để ghi dịch vụ phát sinh và số lượng; đơn giá được lưu theo giá dịch vụ tại lúc ghi nhận. Thao tác **Check-out** mở bảng chốt tiền gồm tiền phòng, dịch vụ, tiền đã trả MoMo và dư nợ; nếu còn nợ, chọn phương thức thu tại quầy để ghi nhận khoản thu trước khi trả phòng. Lịch sử khoản thu tại quầy chỉ xem được, không thể tạo/sửa/xóa thủ công.
- **Báo cáo doanh thu theo tháng**: mở từ danh sách Yêu cầu đặt phòng. Doanh thu tính theo thời điểm thực nhận trong múi giờ `Asia/Ho_Chi_Minh`, tách tiền phòng, dịch vụ và tổng thu; bao gồm MoMo đã thanh toán thành công và khoản đã thu tại quầy. Giao dịch MoMo thất bại/đang xử lý không cộng vào doanh thu. Báo cáo cũng liệt kê dư nợ hiện tại và giao dịch MoMo thất bại riêng để đối soát. Tiền phòng và dịch vụ được tính vào tháng thu tương ứng, kể cả khi được thanh toán ở các tháng khác nhau. Với giao dịch thất bại cũ chưa lưu thời điểm thất bại, báo cáo dùng thời điểm tạo giao dịch làm mốc.
- **Đặt hộ qua điện thoại**: nhân viên mở Yêu cầu đặt phòng và thêm hồ sơ bằng tên/số điện thoại; email và liên kết tài khoản khách không bắt buộc. Có thể lọc theo trạng thái, ngày và loại phòng.
- **Tài khoản khách**: không bắt buộc để tìm và gửi yêu cầu đặt phòng. Khi đăng nhập, đơn mới được gắn với tài khoản để xem lịch đặt và hủy đơn đủ điều kiện. Khách không đăng nhập cần lưu đường dẫn xác nhận để theo dõi trạng thái; mã đặt phòng ngắn dùng để đối chiếu với khách sạn.
- **MoMo sandbox**: thanh toán MoMo thật có trong luồng tài khoản Django. Chỉ IPN hợp lệ có chữ ký mới cập nhật thanh toán và xác nhận đặt phòng; trang chuyển hướng từ MoMo không tự được coi là bằng chứng thanh toán. Trang chi tiết đơn React hiện chỉ có thanh toán mô phỏng, không khởi tạo giao dịch thật.
- **Email SMTP**: hệ thống gửi email khi nhận yêu cầu, khi thanh toán thành công và khi lễ tân tạo/cập nhật đặt phòng. Nếu gửi thất bại, đặt phòng vẫn được lưu và người dùng được thông báo; kiểm tra log và cấu hình SMTP.

Lần đầu chạy `.\.venv\Scripts\python.exe manage.py migrate`, hệ thống tạo sẵn 5 loại phòng và 50 phòng (30 phòng thường, 20 phòng VIP), cùng một số dịch vụ mẫu. Migration chỉ tạo dữ liệu mẫu một lần; các thay đổi sau đó được lưu trong database của máy.

Khách tìm phòng theo ngày và số khách, xem dịch vụ đang mở rồi gửi yêu cầu đặt phòng trên React, có thể đăng nhập hoặc đặt với tư cách khách vãng lai. Tiêu chí tìm kiếm được giữ trong phiên trình duyệt để khôi phục khi tải lại trang; ngày đã qua hoặc không hợp lệ sẽ không được khôi phục. Biểu mẫu yêu cầu tên, email và số điện thoại; sau khi gửi, khách được chuyển tới chi tiết đúng đơn, nhận thông báo trên trang và email xác nhận nếu SMTP gửi thành công. Yêu cầu ở trạng thái chờ xác nhận, chưa phải là xác nhận lưu trú, giữ phòng hay thanh toán thành công. Khách có thể theo dõi hoặc hủy đơn đủ điều kiện; nhân viên có thể tiếp nhận đặt phòng qua điện thoại trong Admin. Đơn chờ chưa thanh toán không giữ chỗ, kể cả khi được gán phòng tạm; đơn đã xác nhận hoặc đang lưu trú giữ chỗ, còn đơn chờ thanh toán MoMo đang xử lý được tạm giữ. Phòng đang dọn không nhận khách trong ngày nhưng được tính cho ngày nhận phòng tương lai; phòng bảo trì luôn bị loại trừ đến khi được chuyển trạng thái. Số phòng trống được tính theo mức đặt phòng đồng thời cao nhất trong toàn bộ khoảng ngày, không cộng các đặt phòng không trùng đêm.

Khi chạy Vite ở chế độ phát triển và Django đặt `DJANGO_DEBUG=true`, chi tiết đơn React có thanh toán mô phỏng để thử kết quả thành công, thất bại hoặc hết hạn. Đây chỉ là demo: không thu tiền, không cập nhật trạng thái thanh toán và không ảnh hưởng doanh thu. Thanh toán MoMo thật cần cấu hình sandbox và callback IPN qua HTTPS công khai; không dùng demo để xác nhận giao dịch thật.

## Cập nhật code mới từ GitHub

Trước khi cập nhật, nhấn `Ctrl+C` trong cả terminal Django và Vite. Tại thư mục dự án, kiểm tra thay đổi cục bộ rồi lấy code mới:

```powershell
git status
git pull origin main
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
```

Nếu `git status` cho thấy có thay đổi chưa lưu, hãy commit hoặc stash chúng trước khi pull để tránh xung đột. Không chạy `git pull` khi chưa hiểu các thay đổi cục bộ.

Sau khi cập nhật, bật lại hai tiến trình theo mục **Bật website mỗi lần sử dụng** ở trên. Chỉ cần chạy `npm.cmd --prefix frontend ci` lại nếu dependencies frontend thay đổi hoặc `npm run dev` báo thiếu package.

## Đóng góp code lên GitHub

Tạo nhánh riêng cho mỗi công việc:

```powershell
git switch main
git pull origin main
git switch -c ten-thanh-vien/ten-chuc-nang
```

Sau khi hoàn thành thay đổi, kiểm tra và đẩy nhánh lên GitHub:

```powershell
git status
git add .
git commit -m "Mo ta thay doi"
git push -u origin ten-thanh-vien/ten-chuc-nang
```

Tạo Pull Request trên GitHub để thành viên khác xem xét và gộp vào `main`. Sau khi Pull Request được gộp, cập nhật máy của bạn:

```powershell
git switch main
git pull origin main
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
```

Nếu thay đổi model, tạo migration bằng `.\.venv\Scripts\python.exe manage.py makemigrations` và đưa tệp migration lên GitHub cùng code. Thành viên khác chạy `.\.venv\Scripts\python.exe manage.py migrate` sau khi cập nhật code.

## Lệnh thường dùng

Chạy kiểm tra cấu hình và bài kiểm thử:

```powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test
```

Đổi mật khẩu tài khoản quản trị:

```powershell
.\.venv\Scripts\python.exe manage.py changepassword ten_dang_nhap
```

## Cơ sở dữ liệu và môi trường

- `.venv/` là môi trường Python cục bộ; không đưa thư mục này lên GitHub.
- Dự án dùng PostgreSQL. Cấu hình database, SMTP, MoMo và thiết lập bảo mật được đọc từ file `.env` ở thư mục gốc.
- `.env` chứa thông tin riêng của từng máy, đã được `.gitignore` loại trừ; mỗi thành viên tự tạo file này và cấu hình database riêng.
- Tài khoản và dữ liệu PostgreSQL không được đồng bộ qua GitHub.
- Các dependency của dự án được khai báo trong `requirements.txt`.
- Nếu gặp `ModuleNotFoundError: No module named 'django'`, cài lại bằng `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`.
- Dùng thống nhất `.venv` cho cả pip và Django; không trộn lệnh giữa `.venv` và `venv`.
- Trước khi triển khai thật, đặt `DJANGO_DEBUG=false`, tạo `DJANGO_SECRET_KEY` ngẫu nhiên đủ dài, đặt `DJANGO_ALLOWED_HOSTS` đúng domain và cấu hình HTTPS/SMTP/MoMo production. Không dùng các giá trị mẫu trong `.env.example` ở production.

## Triển khai Render (demo miễn phí)

Blueprint `render.yaml` tạo web service và PostgreSQL trên Render. Render build ứng dụng từ `Dockerfile` trên máy chủ của họ; **không cần cài Docker Desktop hoặc tải image về máy cá nhân**.

1. Đẩy repository lên GitHub.
2. Đăng nhập Render, vào **Blueprints → New Blueprint Instance**, kết nối repository này rồi chọn **Apply**. Render sẽ tạo các dịch vụ đã khai báo trong `render.yaml`.
3. Chờ build/deploy hoàn tất rồi mở URL `.onrender.com` của web service. Database migration được chạy khi service khởi động.
4. Tạo tài khoản quản trị bằng lệnh `python manage.py createsuperuser` trong Render Shell nếu tính năng Shell có sẵn cho service.

Đây là cấu hình **demo, không dùng dữ liệu thật**: dịch vụ Free có thể ngủ khi không có lượt truy cập; ảnh tải lên nằm trên filesystem tạm và có thể mất khi service khởi động lại hoặc deploy. PostgreSQL Free hiện có thời hạn 30 ngày. Nếu cần giữ ảnh và dữ liệu lâu dài, cần chuyển sang gói trả phí có lưu trữ bền vững hoặc dùng dịch vụ lưu ảnh ngoài và database phù hợp. Cấu hình SMTP/MoMo cũng cần được nhập riêng trong Environment của Render; không bật thanh toán thật nếu chưa cấu hình và kiểm thử callback HTTPS.

## Quy trình kiểm thử website

Thực hiện quy trình dưới đây trên database phát triển hoặc database kiểm thử riêng, không dùng dữ liệu khách hàng thật. Repository không có sẵn tài khoản/mật khẩu dùng chung; mỗi người tạo tài khoản trên máy của mình và không ghi mật khẩu, khóa API vào README hoặc Git.

### Chuẩn bị tài khoản

Tạo và dùng riêng các vai trò sau:

- **Quản trị viên (superuser)**: tạo bằng `.\.venv\Scripts\python.exe manage.py createsuperuser`; dùng để cấu hình dữ liệu và tạo tài khoản nhân viên.
- **Lễ tân (staff)**: tạo trong Admin tại **Users → Add user**, bật **Staff status** và chỉ cấp quyền cần thiết cho đặt phòng, phòng, loại phòng và các dữ liệu liên quan. Dùng tài khoản này để kiểm tra các thao tác nghiệp vụ với quyền nhân viên, thay vì dùng superuser.
- **Khách hàng**: đăng ký từ website tại mục đăng ký. Dùng tài khoản này để kiểm tra đăng nhập, đặt phòng và xem các đặt phòng của chính khách.

Có thể mở website bằng cửa sổ thường, Admin bằng cửa sổ khác và tài khoản khách bằng cửa sổ riêng tư để tránh nhầm phiên đăng nhập. Tài khoản khách không được bật **Staff status**.

### Các bước kiểm thử thủ công

1. **Kiểm tra website công khai**: mở trang chủ, tìm loại phòng theo ngày/số khách, xem chi tiết phòng và dịch vụ. Tải lại trang để xác nhận ngày/số khách được khôi phục; thử ngày trả phòng trước ngày nhận phòng để xác nhận biểu mẫu báo lỗi. Để kiểm tra tiêu chí ngày cũ/không hợp lệ, sửa giá trị `check_in` hoặc `check_out` trong `sessionStorage` (khóa `anNhienSearchCriteria`), tải lại và xác nhận các ngày đó được xóa khỏi biểu mẫu.
2. **Kiểm tra đặt phòng**: thử đặt khi chưa đăng nhập và khi đã đăng nhập. Với khách vãng lai, lưu đường dẫn xác nhận, tải lại và kiểm tra trạng thái đơn. Với khách có tài khoản, kiểm tra đơn xuất hiện trong Đặt phòng của tôi. Kiểm tra thông báo gửi email nếu SMTP đã cấu hình. Tạo thêm tài khoản khách thứ hai để xác nhận không xem được chi tiết đơn riêng của tài khoản khác. Đơn mới phải ở trạng thái chờ xác nhận, chưa phải xác nhận giữ phòng hoặc thanh toán thành công.
3. **Kiểm tra thanh toán mô phỏng trên React**: chỉ khi dùng Vite development và `DJANGO_DEBUG=true`, thử kết quả thành công, thất bại và hết hạn. Xác nhận trạng thái thanh toán của đơn không đổi; đây không phải giao dịch thật.
4. **Kiểm tra xử lý tại Admin**: đăng nhập bằng lễ tân, mở **Yêu cầu đặt phòng**, tìm yêu cầu vừa tạo và xác nhận đơn. Chọn ngày nhận phòng là hôm nay để kiểm thử check-in; xác nhận đơn chưa phù hợp trạng thái/ngày hoặc phòng không sẵn sàng thì không thể check-in. Sau check-in, thêm dịch vụ và số lượng vào đơn; kiểm tra đơn giá được ghi nhận tại thời điểm sử dụng.
5. **Kiểm tra check-out và thu tiền**: mở thao tác **Check-out**, đối chiếu tiền phòng, tiền dịch vụ, khoản MoMo đã thanh toán và số còn phải thu. Nếu còn dư nợ, chọn phương thức thu tại quầy và xác nhận; kiểm tra lịch sử khoản thu có số tiền, phương thức, thời gian và nhân viên thực hiện. Thử gửi lại thao tác check-out để xác nhận không thu tiền lần thứ hai.
6. **Kiểm tra báo cáo doanh thu**: mở báo cáo tháng từ danh sách **Yêu cầu đặt phòng**, chọn tháng có khoản thu. Đối chiếu riêng tiền phòng, dịch vụ và tổng thu với các khoản thực nhận. Giao dịch MoMo thất bại/đang xử lý không được tính là doanh thu; khoản còn nợ và giao dịch thất bại hiển thị riêng. Nếu kiểm tra phân bổ giữa các tháng, thu tiền phòng trong một tháng và dịch vụ trong tháng khác rồi xem từng báo cáo.
7. **Kiểm tra trạng thái phòng**: sau check-out, phòng chuyển sang **Đang dọn**. Xác nhận phòng không được tính sẵn sàng cho khách đến trong ngày; sau khi lễ tân xác nhận dọn xong, phòng trở lại trạng thái sẵn sàng. Phòng bảo trì không xuất hiện như phòng trống.

Ghi lại mã đặt phòng và số liệu cần đối chiếu trong ghi chú kiểm thử cục bộ; không đưa thông tin cá nhân hoặc thông tin đăng nhập lên GitHub. Khi cần chạy kiểm thử tự động, tại thư mục dự án chạy:

```powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py test
```

### Kiểm thử MoMo và email

Thanh toán MoMo thật trong luồng Django cần thông tin **sandbox** riêng trong `.env`. MoMo phải gọi được địa chỉ IPN qua HTTPS công khai; `localhost` không nhận được callback từ MoMo. Vì vậy, ở môi trường local có thể kiểm thử thanh toán mô phỏng trên React, phần còn lại của luồng và thu tiền tại quầy; chỉ kiểm thử trọn vẹn callback MoMo trên môi trường thử nghiệm có HTTPS và URL IPN truy cập được. Thanh toán mô phỏng trên React không gọi MoMo và không ghi nhận tiền. Không dùng khóa MoMo production để kiểm thử. Email thật cũng chỉ gửi được khi SMTP đã cấu hình; nếu chưa cấu hình, kiểm tra các chức năng không phụ thuộc email trước.

Quy trình này là kiểm thử trước triển khai, không thay thế bước triển khai và nghiệm thu trên môi trường thực tế. Chỉ chuyển sang triển khai khi các luồng cần thiết đã được kiểm thử trên môi trường thử nghiệm và dữ liệu đối chiếu đạt yêu cầu.
