# My VIA

Trang web cấu hình bàn phím chạy firmware QMK/VIA, tải được file JSON định nghĩa của hãng lên.
Mọi thứ chạy trong trình duyệt, không cần máy chủ.

**Dùng ngay: https://punssama.github.io/my-via/**

## Chạy

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # ra thư mục dist/, đưa lên host tĩnh nào cũng được
npm run deploy   # build và đưa lên GitHub Pages (nhánh gh-pages)
```

WebHID chỉ có trên Chrome, Edge, Opera, Brave bản máy tính, và chỉ chạy qua `https://` hoặc
`localhost`.

## Dùng

1. Bấm **Kết nối bàn phím**, chọn bàn phím trong hộp thoại.
2. Kéo file JSON của hãng vào trang. File khớp với bàn phím theo `vendorId` + `productId`.
3. Sửa keymap, núm xoay, đèn, macro. Thay đổi có hiệu lực ngay; riêng macro cần bấm ghi.

Trên Linux, nếu không mở được bàn phím, tạo `/etc/udev/rules.d/70-via.rules` (đổi `36b0` thành
vendor ID của bạn), rồi chạy `sudo udevadm control --reload && sudo udevadm trigger`:

```
KERNEL=="hidraw*", SUBSYSTEM=="hidraw", ATTRS{idVendor}=="36b0", TAG+="uaccess"
```

## Đèn trên bàn phím 3D

VIA không cho đọc màu từng LED. Trang đọc hiệu ứng, màu, tốc độ, độ sáng từ bàn phím mỗi giây rồi tính
lại bằng công thức của QMK, nên đổi đèn bằng phím Fn thì trang cũng đổi theo. Hiệu ứng phản ứng theo
phím gõ dùng phím bạn nhấn thật. Nhịp của hiệu ứng có thể lệch với bàn phím, và firmware của hãng có
thể sửa công thức.

## Pin

Giao thức VIA không có lệnh đọc pin. Trang đọc % pin qua Battery Service của Bluetooth, nên chỉ có
số khi bàn phím đang nối Bluetooth với máy và trình duyệt bật Web Bluetooth:

- Brave: `brave://flags/#brave-web-bluetooth-api`
- Chrome trên Linux: `chrome://flags/#enable-web-bluetooth`

Khi cắm cáp, mục **Thiết bị và pin** chỉ cách bấm phím xem pin có sẵn trên bàn phím (nếu hãng có khai
báo).

## Mã nguồn

| File | Việc |
| --- | --- |
| `src/lib/definitions.ts` | Kiểm tra, chuyển đổi, lưu file JSON; tra kho usevia.app |
| `src/lib/protocol.ts` | Giao thức VIA, gói 32 byte |
| `src/lib/webhid.ts` | Tìm và mở bàn phím |
| `src/lib/keyboard.ts` | Đọc trọn cấu hình, ghi lại khi khôi phục |
| `src/lib/keycodes.ts` | Đổi qua lại giữa số và mã `KC_…` |
| `src/lib/macros.ts` | Cú pháp macro |
| `src/lib/battery.ts` | Đọc pin qua Bluetooth, tìm phím xem pin của hãng |
| `src/lib/board3d.ts` | Bàn phím 3D (three.js) |
| `src/lib/leds.ts`, `light.ts` | Mô phỏng hiệu ứng đèn, chuyển từ QMK |
| `src/lib/themes.ts`, `i18n.ts` | Bảng màu và hai ngôn ngữ |
| `src/lib/menus.ts`, `expression.ts` | Menu đèn của hãng và điều kiện `showIf` |
| `src/vendor/via/` | Chép từ the-via/app |

Đọc thử từ bàn phím thật (chỉ đọc, không ghi):

```sh
VIA_HIDRAW=/dev/hidraw3 VIA_JSON=test/fixtures/cidoo-qk75.json npm test
```

## Chưa hỗ trợ

- Chỉnh đèn với file định nghĩa v2 (keymap và macro vẫn dùng được).
- Màu từng phím (`color-palette`), ràng buộc giữa các thanh trượt (`constraints`), nạp firmware.

## Thiết kế

Quy ước giao diện ở [DESIGN.md](DESIGN.md).

## Giấy phép

GPL-3.0, vì dùng `@the-via/reader` và một phần mã của [the-via/app](https://github.com/the-via/app); hiệu ứng đèn
chuyển từ [qmk_firmware](https://github.com/qmk/qmk_firmware) (GPL-2.0-or-later).
Nếu công khai một bản sửa đổi, bạn phải công khai mã nguồn kèm theo.
