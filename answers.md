# Bài 12 — Refactor này có thật sự giữ nguyên hành vi?

## 1. Tóm tắt kiểm tra

- **Nhánh đánh giá diff gốc:** `refactor-review` (áp trực tiếp `docs/refactor.diff` lên commit gốc `45391eb` của nhánh `main`).
- **Kết quả `npm test` trên nhánh `refactor-review`:** `27/27` test cũ vẫn **PASS** (`0` fail). Điều này chứng minh bộ test hiện có không đủ để bảo vệ hành vi khi refactor.
- **Kết quả review độc lập ở hội thoại mới:** Phát hiện **4 điểm thay đổi hành vi** (thể hiện qua **5 kịch bản HTTP chứng minh cụ thể**) bị trộn vào `server/bookings.js`, trái với khẳng định *"giữ nguyên hành vi"* trong `docs/refactor-report.md`.
- **Quy chuẩn áp dụng cho Agent (`AGENTS.md`):** Áp dụng quy tắc từ hai bộ Agent Skills nhiều sao nhất trên GitHub là `mattpocock/skills` (`codebase-design`) và `obra/superpowers` (`test-driven-development`, `verification-before-completion`, `requesting-code-review`, `systematic-debugging`).

---

## 2. Bảng đối chiếu khác biệt hành vi (Trước vs Sau `docs/refactor.diff`)

Tất cả các yêu cầu dưới đây đã được gửi thực tế vào cả bản **Trước** (`main` commit `45391eb`) và bản **Sau** (`refactor-review` commit `4825290`) trên cùng dữ liệu khởi tạo (xem chi tiết log tại [evidence/03-before-after-http-proof.txt](evidence/03-before-after-http-proof.txt)).

| Chỗ khác | Yêu cầu thử | Trước (`main` gốc) | Sau (`docs/refactor.diff`) | Giữ hay bỏ |
|---|---|---|---|---|
| **1. Mất sắp xếp theo `start_time ASC` khi lọc theo `owner`** (`server/bookings.js` dòng 26 bỏ `b.start_time ASC` trong `ORDER BY`) | Tạo 2 lịch cùng `owner: "Lan"`, ngày `2030-06-10`: tạo `14:00–15:00` (`Hop chieu`) trước, `09:00–10:00` (`Hop sang`) sau; rồi gọi `GET /api/bookings?owner=Lan` | `200`, thứ tự: `["Hop sang" (09:00), "Hop chieu" (14:00)]` | `200`, thứ tự bị đảo thành: `["Hop chieu" (14:00), "Hop sang" (09:00)]` | **Bỏ** — lỗi regression trực tiếp làm sai thứ tự hiển thị trên màn `Lịch của tôi`; khôi phục `ORDER BY b.date ASC, b.start_time ASC, b.id ASC`. |
| **2. Tự ý `.trim()` `owner` và `title` khi tạo lịch đơn** (`server/bookings.js` dòng 67 đổi `owner, title` thành `owner.trim(), title.trim()`, trong khi nhánh lặp tuần vẫn không trim) | `POST /api/bookings` với `{"roomId":1,"owner":" Minh ","title":"  Hop du an  ","date":"2030-06-11","startTime":"09:00","endTime":"10:00"}`, sau đó gọi `GET /api/bookings?owner=Minh` và `GET /api/bookings` | Lưu nguyên `" Minh "` và `"  Hop du an  "`; `GET /api/bookings?owner=Minh` trả `200` `[]` (0 bản ghi) | Lưu `"Minh"` và `"Hop du an"`; `GET /api/bookings?owner=Minh` trả `200` gồm 1 bản ghi | **Bỏ** khỏi bản refactor — dù `.trim()` nghe hợp lý nhưng làm đổi dữ liệu lưu DB (và chỉ sửa nửa vời ở nhánh không lặp); phải tách thành tác vụ riêng để xử lý đồng nhất cả đặt đơn lẫn đặt lặp. |
| **3. Bỏ hỗ trợ method `POST` ở endpoint hủy lịch** (`server/bookings.js` dòng 124 đổi `PATCH \|\| POST` thành chỉ còn `PATCH`) | Tạo lịch tương lai id `7`, sau đó gọi `POST /api/bookings/7/cancel` với body `{"scope":"single"}` | `200` `{"ok":true,"id":7,"status":"cancelled","cancelledIds":[7]}`; DB đổi sang `cancelled` | `404` `{"error":"Không tìm thấy"}`; DB giữ nguyên `booked` | **Bỏ** — breaking change hợp đồng API với các client đang dùng `POST`; nếu muốn ngừng hỗ trợ `POST` phải tách thành tác vụ riêng. |
| **4a. Chặn sớm `existing.status === 'cancelled'` khi hủy đơn lại lần 2** (`server/bookings.js` dòng 144 trả `409` thay vì giữ tính idempotent `200`) | Tạo lịch tương lai id `8`, hủy lần 1 (`PATCH /api/bookings/8/cancel` `{"scope":"single"}`), rồi gửi lại đúng yêu cầu đó lần 2 | `200` `{"ok":true,"id":8,"status":"cancelled","cancelledIds":[]}` | `409` `{"error":"Lịch này đã được hủy"}` | **Bỏ** khỏi bản refactor — phá tính idempotent của API; nếu nghiệp vụ muốn đổi sang `409` thì phải tách thành tác vụ riêng. |
| **4b. Chặn sớm `existing.status === 'cancelled'` làm hỏng hủy chuỗi (`scope: "following"`) từ một buổi đã hủy** (`server/bookings.js` dòng 144 chặn trước nhánh `scope === 'following'`) | Tạo chuỗi 3 tuần (id `9, 10, 11`), hủy riêng buổi đầu (`id 9`, `scope: "single"`), sau đó gọi `PATCH /api/bookings/9/cancel` với `{"scope":"following"}` | `200` `{"ok":true,"id":9,"status":"cancelled","cancelledIds":[10,11]}`; buổi `10, 11` chuyển sang `cancelled` | `409` `{"error":"Lịch này đã được hủy"}`; buổi `10, 11` vẫn bị giữ nguyên `booked` | **Bỏ** — regression nghiệp vụ nghiêm trọng khiến người dùng không thể hủy tiếp phần còn lại của chuỗi từ một buổi đã hủy trước đó. |

*(Lưu ý thêm từ review mã nguồn: dòng 144 mới còn đổi thông báo lỗi khi hủy lại lịch quá khứ đã hủy từ `"Không thể hủy lịch đã bắt đầu hoặc đã qua"` sang `"Lịch này đã được hủy"`, và dòng 166 bỏ điều kiện bảo vệ `if (existing.status === 'booked')`.)*

---

## 3. Bản refactor làm lại và bộ test hồi quy

1. **Thêm 5 test hồi quy** tại [tests/refactor-behavior.api.test.js](tests/refactor-behavior.api.test.js) bao phủ trọn vẹn 5 kịch bản trên:
   - Chạy trên mã gốc (`main` trước refactor): **5/5 PASS**.
   - Chạy trên nhánh `refactor-review` (áp `docs/refactor.diff`): **5/5 FAIL** (chứng minh TDD RED — bộ test mới bắt chính xác tất cả các thay đổi hành vi bị ẩn).
2. **Làm lại bản refactor sạch** tách phần xử lý booking từ [server/index.js](server/index.js) sang [server/bookings.js](server/bookings.js), chỉ di chuyển mã nguồn, giữ nguyên 100% hành vi API cũ (khôi phục `ORDER BY b.date ASC, b.start_time ASC, b.id ASC`, bỏ `.trim()`, giữ `PATCH || POST`, bỏ check sớm `status === 'cancelled'` và giữ nguyên `if (existing.status === 'booked')`).
3. **Kiểm chứng sau khi làm lại:**
   - `npm test`: **32/32 PASS** (`4/4` suites, `0` fail).
   - Chạy lại cùng kịch bản HTTP chứng minh trên bản refactor làm lại (`CLEAN_REFACTOR`): kết quả khớp **100%** bản gốc `BEFORE_MAIN`.
