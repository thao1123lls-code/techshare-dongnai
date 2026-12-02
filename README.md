# TechShare Đồng Nai — Nền tảng SaaS Node.js

Hệ thống quản trị vòng đời thiết bị công nghệ 6 bước khép kín (thu gom, kiểm tra phần cứng, xóa dữ liệu chuẩn **NIST SP 800-88**, phục hồi nâng cấp, khớp nối học sinh khó khăn và cổng minh bạch cộng đồng) xây dựng bằng **Node.js + Express + Socket.IO + PDFKit + QRCode**.

## 1. Yêu cầu môi trường
- Node.js phiên bản `>= 18.0.0` (không cần C++ Build Tools / `node-gyp`, chạy trực tiếp trên Windows, macOS, Linux).

## 2. Hướng dẫn cài đặt và chạy
```bash
npm install
npm start
```
Mở trình duyệt tại:
- **Nền tảng chính (5 phân hệ):** `http://localhost:3000`
- **Giả lập Máy trạm WinPE Agent (LAN PXE & USB Tự hành):** `http://localhost:3000/agent.html`
- **Mật khẩu Quản trị viên / Kỹ thuật viên mặc định:** `techshare123` (có thể đổi bằng biến môi trường `ADMIN_PASSWORD`).

## 3. Cấu trúc dự án
- `server.js`: Express REST API + Socket.IO Master Hub (Phương án A LAN PXE) + Multer Upload (Phương án B USB).
- `src/db.js`: Lưu trữ dữ liệu bền vững tại `data/db.json` kèm dữ liệu mẫu thực tế tại Đồng Nai.
- `src/classifier.js`: Bộ lọc an toàn **Failsafe** (khóa `X:\` & `TECHSHARE_LOGS`), bộ chấm điểm **Hạng A / B / C** và hàm băm **SHA-256** thật.
- `src/matching.js`: Thuật toán **Recipient Matching Engine** tính điểm ưu tiên học sinh và ghép thiết bị Hạng A.
- `src/pdfGenerator.js`: Xuất **Chứng nhận Xóa Dữ liệu NIST SP 800-88 (PDF)** và **Biên bản Bàn giao Học sinh (PDF)** hỗ trợ đầy đủ tiếng Việt Unicode (`DejaVuSans.ttf`).
- `public/index.html`: Giao diện SaaS 5 phân hệ (Cổng Minh bạch, Donor Portal, Trung tâm Kỹ thuật, Khớp nối & Bàn giao, Doanh nghiệp ESG/CSR).
- `public/agent.html`: Màn hình Kiosk giả lập `TechShareAgent.exe` chạy trên WinPE RAM Disk `X:\`.
- `public/device.html`: Trang tra cứu công khai khi quét mã QR trên thân thiết bị (`/device/:id`).
