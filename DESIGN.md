# Thiết kế P_VIA: hướng "Êm"

Chọn ngày 2026-12-30. Cảm giác: thư giãn, gọn, hiện đại. Bàn phím 3D là nhân vật chính, phần còn lại
lùi về sau.

## Màu

Mọi màu lấy từ `src/lib/themes.ts` (8 theme, mỗi theme có bản sáng và tối) qua biến CSS. Không viết mã
màu trong component. Theme mặc định: Catppuccin.

| Biến | Vai trò |
| --- | --- |
| `--bg` | Nền trang |
| `--surface` | Sidebar, bảng, thanh chọn |
| `--raised` | Nút, ô nhập, mục đang chọn trong menu |
| `--ink`, `--muted` | Chữ chính, chữ phụ |
| `--brand`, `--on-brand` | Hành động chính, lựa chọn đang bật |
| `--hot`, `--on-hot` | Riêng cho phím đang chọn hoặc đang nhấn |
| `--ok`, `--warn`, `--bad` | Trạng thái, luôn đi kèm chữ |
| `--case`, `--alpha`, `--mod` | Vỏ và keycap 3D |

`test/themes.test.ts` bắt buộc chữ đạt tương phản 4.5:1 ở mọi theme. Thêm theme mới thì phải qua test
này.

## Tên và logo

Tên viết là **P_VIA**. Logo là chữ P dày như một keycap, lòng chữ là chữ V. Trong trang, logo lấy màu
`--brand` của theme (`src/components/Logo.tsx`); icon tab và icon cài đặt dùng bản Catppuccin cố định
trong `public/`.

## Chữ

Nunito cho giao diện, đơn cách của hệ thống cho mã phím.

| Dùng cho | Cỡ | Độ đậm |
| --- | --- | --- |
| Tiêu đề trang | 28 | 800 |
| Tiêu đề bảng | 18 | 800 |
| Nội dung | 16 | 500 |
| Nút | 16 | 600, nút chính 700 |
| Chú thích | 14 | 500 |

## Khoảng cách và hình khối

- Khoảng cách trong nhóm 4 đến 10, giữa nhóm 16 đến 22, lề trang 34.
- Bo góc: bảng và sidebar 26, khối con 18 đến 20, ô phím 16, nút và ô nhập dạng viên thuốc.
- Phân lớp bằng nền, không dùng viền. Chỉ bảng nổi (chọn theme) có bóng đổ.
- Vùng bấm cao ít nhất 44, trừ các nút gộp trong thanh chọn (30 đến 40).

## Thành phần

- **Nút:** nền `--raised`; nút chính nền `--brand`, mỗi màn hình tối đa một. Rê chuột thì đậm lên, bấm
  thì co 3%, tắt thì mờ 50%.
- **Ô nhập:** nền `--raised`, không viền; sai thì có vòng `--bad` kèm câu giải thích.
- **Thanh trượt bật/tắt:** thay cho mọi hộp kiểm. Thanh sáng/tối có mặt trời và mặt trăng ở hai đầu.
- **Menu:** mục đang mở có nền `--raised`, biểu tượng màu `--brand`.
- **Danh sách:** các dòng cách nhau bằng khoảng trống, không kẻ vạch.
- **Thông báo:** nền pha 20% màu trạng thái, chữ vẫn là `--ink`.
- **Focus:** viền `--ink` 2.5px, tách ra 2px.

## Chuyển động

- **Màn hình chờ:** chữ P nhảy qua lại trên bốn phím P, V, I, A theo trọng lực và lò xo (`src/lib/hop.ts`). Chỉ dùng
  khi chưa có bàn phím hoặc đang đọc cấu hình.

- **Đổi layer:** phím nào đổi chức năng thì lật một vòng, chữ thay lúc mặt phím úp; phím còn lại chỉ gợn
  nhẹ. Sóng toả từ phím mở layer đó.

Trang trượt lên 8px trong 0.25 giây, keycap lún theo quán tính. Người dùng bật giảm chuyển động thì tắt
hết, đèn 3D đứng yên ở một khung hình.

## Không bao giờ

1. Kẻ viền quanh khối hoặc giữa các dòng.
2. Dùng `--hot` cho thứ gì khác ngoài phím đang chọn hoặc đang nhấn (kể cả phím ở màn hình chờ).
3. Để hiệu ứng hay trang trí giành sự chú ý với bàn phím 3D.
