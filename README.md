# Đánh giá ván cờ

Web xem lại ván cờ tải từ chess.com (file PGN). Stockfish chấm từng nước và tìm nước tốt nhất ngay trong trình duyệt; Gemini viết lời bình khi bấm nút.

## Chạy trên máy

```bash
npm install
npm run dev
npm test
```

Không có file `.env`, app chạy ở chế độ cục bộ: ván cờ lưu trong trình duyệt, không có lời bình AI. Để nối Supabase, chép `.env.example` thành `.env` rồi điền hai giá trị.

## Cài đặt Supabase

1. Chạy `supabase/migrations/20261224000000_init.sql` và deploy function `comment-move`.
2. Trong **Authentication**, tạo một tài khoản email và tắt đăng ký mới.
3. Trong **Edge Functions > Secrets**, đặt:
   - `GEMINI_API_KEY`: key từ Google AI Studio
   - `ALLOWED_USER_ID`: UID của tài khoản vừa tạo
   - `GEMINI_MODEL` (tuỳ chọn): mặc định là `gemini-helium`
4. Trên GitHub, đặt hai repository variable `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`, rồi chạy lại workflow.

Không đưa secret key của Supabase hay Gemini key vào biến `VITE_*`, vì các biến này nằm công khai trong trang web.

## Giấy phép

GPL-3.0. App phân phối kèm [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0).

Sách khai cuộc `public/openings.json` tạo từ [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0) bằng `scripts/build-openings.mjs`.
