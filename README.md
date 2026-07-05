# Lofi Focus — Pomodoro (React)

## Cài đặt & chạy

```bash
npm install
npm run dev
```

Mở link mà terminal in ra (thường là `http://localhost:5173`).

## Thêm nhạc

Copy các file `.mp3` của bạn vào thư mục:

```
src/music/
```

App sẽ **tự động quét và lấy danh sách bài hát** trong thư mục này — không cần sửa code, không cần khai báo tên file. Nếu bạn thêm file mới khi server đang chạy mà chưa thấy xuất hiện, chỉ cần dừng (`Ctrl+C`) và chạy lại `npm run dev`.

## Về lỗi "không nghe được nhạc" ở bản trước

Bản HTML cũ có nút Play nhạc tách riêng với nút Bắt đầu đếm giờ, nên nếu chỉ bấm "Bắt đầu" mà không bấm Play thì sẽ không nghe thấy gì. Ở bản React này:

- Bấm **Bắt đầu** → nhạc tự phát cùng lúc.
- Bấm **Tạm dừng** → nhạc tự dừng theo.
- Vẫn có nút ▶ ⏮ ⏭ riêng nếu bạn muốn nghe thử nhạc trước khi bắt đầu, hoặc đổi bài giữa lúc đang chạy.

Việc gọi `audio.play()` ngay trong hành động bấm nút (chuột thật) cũng giúp tránh bị trình duyệt chặn autoplay.

## Build để deploy

```bash
npm run build
```

Kết quả nằm trong thư mục `dist/`, có thể đưa lên bất kỳ static host nào (Vercel, Netlify, GitHub Pages...).
