# Báo cáo Review Độc Lập (Hội thoại mới — không sửa file)

- Phạm vi: `main` (`45391eb`) → `refactor-review` (`4825290`)
- Agent thực hiện: Subagent `Ex12 Fresh Refactor Reviewer` (hội thoại mới, chỉ đọc)

## Kết quả đối chiếu `docs/refactor-report.md`
`docs/refactor-report.md` ghi *"giữ nguyên hành vi"*, nhưng đối chiếu từng dòng cho thấy có **4 thay đổi hành vi** trong `server/bookings.js`:

1. **Mất `b.start_time ASC` khi lọc `GET /api/bookings?owner=...`**
   - Cũ (`main:server/index.js` dòng 102): `ORDER BY b.date ASC, b.start_time ASC, b.id ASC`
   - Mới (`refactor-review:server/bookings.js` dòng 26): `ORDER BY b.date ASC, b.id ASC`
   - Mức độ: Cao — Quyết định: Bỏ khỏi bản refactor.

2. **Tự ý `.trim()` `owner` và `title` ở `POST /api/bookings` (chỉ nhánh `!repeatWeekly`)**
   - Cũ (`main:server/index.js` dòng 143): `roomId, owner, title, date, startTime, endTime`
   - Mới (`refactor-review:server/bookings.js` dòng 67): `roomId, owner.trim(), title.trim(), date, startTime, endTime`
   - Nhánh lặp tuần (`server/bookings.js` dòng 107) vẫn không trim, gây bất nhất.
   - Mức độ: Trung bình — Quyết định: Bỏ khỏi bản refactor (tách việc riêng nếu muốn chuẩn hóa đồng bộ).

3. **Bỏ hỗ trợ HTTP method `POST` trên `/api/bookings/:id/cancel`**
   - Cũ (`main:server/index.js` dòng 200): `if ((request.method === 'PATCH' || request.method === 'POST') && cancelMatch)`
   - Mới (`refactor-review:server/bookings.js` dòng 124): `if (request.method === 'PATCH' && cancelMatch)`
   - Khiến `POST /api/bookings/:id/cancel` đổi từ `200` sang `404`.
   - Mức độ: Cao — Quyết định: Bỏ khỏi bản refactor.

4. **Chặn sớm `existing.status === 'cancelled'` trả `409` và bỏ guard `if (existing.status === 'booked')`**
   - Cũ (`main:server/index.js` dòng 215–246): Không chặn sớm; hủy đơn lại lần 2 trả `200` (`cancelledIds: []`); `scope: 'following'` từ một buổi đã hủy vẫn hủy tiếp các buổi sau còn `booked`; hủy lịch quá khứ đã hủy trả `409 "Không thể hủy lịch đã bắt đầu hoặc đã qua"`.
   - Mới (`refactor-review:server/bookings.js` dòng 144, 166): Thêm `if (existing.status === 'cancelled') return answer(response, 409, {error: 'Lịch này đã được hủy'});` và bỏ guard `existing.status === 'booked'`.
   - Mức độ: Cao — Quyết định: Bỏ khỏi bản refactor.
