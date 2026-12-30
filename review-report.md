# Biên bản review

Phạm vi review: So sánh `main` (`45391eb`, `server/index.js` gốc) với nhánh `refactor-review` (`4825290`, sau khi áp `docs/refactor.diff` tạo `server/bookings.js`) theo `docs/refactor-report.md` và quy tắc refactor giữ nguyên hành vi.
Ngày review: 30/12/2026

| # | Phát hiện | Mức agent xếp | Đã kiểm bằng cách nào | Phân loại | Quyết định và lý do |
|---|---|---|---|---|---|
| 1 | `GET /api/bookings?owner=...` mất tiêu chí `b.start_time ASC` trong `ORDER BY` (`server/bookings.js` dòng 26) | Cao | Gửi cùng chuỗi yêu cầu tạo lịch `14:00` rồi `09:00` cùng ngày cho `owner=Lan`, đối chiếu `GET /api/bookings?owner=Lan` trên `main` vs `refactor-review` | đã xác nhận | **Bỏ khỏi refactor** — lỗi regression làm đảo thứ tự lịch trong ngày; khôi phục `ORDER BY b.date ASC, b.start_time ASC, b.id ASC` và thêm test hồi quy. |
| 2 | `POST /api/bookings` nhánh đặt đơn tự ý gọi `owner.trim(), title.trim()` (`server/bookings.js` dòng 67), trong khi nhánh lặp tuần không trim | Trung bình | Gửi `POST /api/bookings` với `owner: " Minh "`, `title: "  Hop du an  "` rồi kiểm tra `GET /api/bookings?owner=Minh` và dữ liệu lưu trên `main` vs `refactor-review` | đã xác nhận | **Bỏ khỏi refactor** — đổi dữ liệu lưu DB và không đồng nhất với nhánh lặp; nếu cần chuẩn hóa phải tách thành việc riêng. |
| 3 | `POST /api/bookings/:id/cancel` bị loại bỏ, chỉ còn nhận `PATCH` (`server/bookings.js` dòng 124) | Cao | Gửi `POST /api/bookings/7/cancel` lên cả 2 bản (`main` trả `200` và hủy lịch, `refactor-review` trả `404` và giữ `booked`) | đã xác nhận | **Bỏ khỏi refactor** — breaking change hợp đồng API; khôi phục `PATCH \|\| POST` và thêm test hồi quy. |
| 4 | Chặn sớm `existing.status === 'cancelled'` trả `409` và bỏ guard `existing.status === 'booked'` ở `/api/bookings/:id/cancel` (`server/bookings.js` dòng 144, 166) | Cao | Gửi 2 kịch bản lên cả 2 bản: (a) hủy đơn 2 lần (`200` → `409`), (b) `scope: "following"` bắt đầu từ buổi đầu đã hủy (`200` hủy 2 buổi sau → `409` giữ nguyên `booked`) | đã xác nhận | **Bỏ khỏi refactor** — phá idempotency và làm hỏng luồng hủy chuỗi `following`; khôi phục logic gốc và thêm 2 test hồi quy. |

Phân loại: đã xác nhận / đúng nhưng đã biết / tùy bối cảnh / chưa kiểm / sai.
