# Hướng dẫn Triển khai - Person Recognition System

## Yêu cầu hệ thống

### App Server (Windows hoặc Ubuntu 24.04 LTS)
- Node.js >= 18.x
- npm >= 9.x

### DGX Spark (100.124.226.75)
- Python 3.10+
- CUDA 12.8+
- GPU driver 570+

### Database Server (100.67.197.73)
- PostgreSQL 15+

## Cài đặt

### 1. Clone và cài đặt dependencies

```bash
cd "d:\Source\AI App\10nhandangAI"
npm install
```

### 2. Cấu hình .env

Chỉnh sửa file `.env` tại thư mục gốc:

```env
DATABASE_URL="postgresql://postgres:moitinhdau@100.67.197.73:5432/person_recognition"
FACE_SERVICE_URL="http://100.124.226.75:8001"
STREAM_SERVER_PORT=8002
PORT=3000
```

### 3. Thiết lập Database

```bash
npm install pg dotenv
node scripts/setup-db.js
```

### 4. Deploy Face Service lên DGX Spark

```bash
# SSH vào DGX
ssh khanhnn@100.124.226.75

# Tạo thư mục
mkdir -p ~/face-service
cd ~/face-service

# Copy files (từ máy local)
scp -r face-service/* khanhnn@100.124.226.75:~/face-service/

# Trên DGX: cài đặt
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Chạy service
python3 main.py
# Service chạy trên port 8001
```

### 5. Chạy ứng dụng

```bash
# Terminal 1: Next.js app
npm run dev

# Terminal 2: Stream server (tùy chọn, cho RTSP)
node stream-server/server.js
```

### 6. Truy cập

- Web app: http://localhost:3000
- Face Service: http://100.124.226.75:8001/api/health
- Stream Server: http://localhost:8002/health

## Quy trình sử dụng

1. **Thêm camera** tại trang Quản lý Camera
2. **Thêm nhân viên** tại trang Nhân viên
3. **Đăng ký khuôn mặt** cho từng nhân viên (chụp 3-5 ảnh)
4. **Xem trực tiếp** tại trang Live View
5. **Xem lịch sử** nhận dạng tại trang Lịch sử
