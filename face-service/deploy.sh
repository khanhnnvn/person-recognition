#!/bin/bash
# Deploy Face Service lên DGX Spark
# Sử dụng: bash deploy.sh

DGX_HOST="100.124.226.75"
DGX_USER="khanhnn"
DGX_PATH="/home/khanhnn/face-service"

echo "🚀 Deploying Face Service lên DGX Spark ($DGX_HOST)..."

# 1. Copy files
echo "📦 Đang copy files..."
scp -r ./* ${DGX_USER}@${DGX_HOST}:${DGX_PATH}/

# 2. SSH và cài đặt
echo "🔧 Cài đặt dependencies..."
ssh ${DGX_USER}@${DGX_HOST} << 'EOF'
cd /home/khanhnn/face-service

# Tạo virtual env nếu chưa có
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi

source venv/bin/activate
pip install -r requirements.txt

# Tải models trước
python3 -c "
from ultralytics import YOLO
YOLO('yolov8n.pt')
print('✅ YOLOv8n model downloaded')

import insightface
from insightface.app import FaceAnalysis
app = FaceAnalysis(name='buffalo_l', providers=['CUDAExecutionProvider', 'CPUExecutionProvider'])
app.prepare(ctx_id=0, det_size=(640, 640))
print('✅ InsightFace buffalo_l model downloaded')
"

echo "✅ Dependencies và models đã sẵn sàng"
EOF

echo ""
echo "📋 Để chạy service, SSH vào DGX và chạy:"
echo "   ssh ${DGX_USER}@${DGX_HOST}"
echo "   cd ${DGX_PATH}"
echo "   source venv/bin/activate"
echo "   python3 main.py"
echo ""
echo "✅ Deploy hoàn tất!"
