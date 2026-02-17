"""
Face Recognition Service - FastAPI
Deploy trên NVIDIA DGX Spark (100.124.226.75)
"""

import base64
import io
import logging
import subprocess
import time
from typing import Dict, List, Optional

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from face_engine import FaceEngine

# Logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# FastAPI App
app = FastAPI(
    title="Person Recognition Service",
    description="Face Detection & Recognition trên NVIDIA DGX Spark",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Face Engine singleton
engine = FaceEngine()


# ── Pydantic Models ──────────────────────────────────────────

class DetectionResponse(BaseModel):
    persons: list
    faces: list
    processing_time_ms: float


class RecognizeRequest(BaseModel):
    image: str  # base64 encoded image
    camera_id: Optional[str] = None


class RecognizeResponse(BaseModel):
    results: list
    processing_time_ms: float


class EnrollRequest(BaseModel):
    image: str  # base64 encoded image
    employee_id: str
    employee_name: str


class EnrollResponse(BaseModel):
    success: bool
    embedding: Optional[list] = None
    quality: float = 0.0
    message: str = ""


class BatchProcessRequest(BaseModel):
    frames: Dict[str, str]  # camera_id -> base64 image


class EmbeddingData(BaseModel):
    employee_id: str
    employee_name: str
    embeddings: List[List[float]]


class LoadEmbeddingsRequest(BaseModel):
    embeddings: List[EmbeddingData]


# ── Helpers ──────────────────────────────────────────────────

def decode_base64_image(b64_string: str) -> np.ndarray:
    """Decode base64 string → OpenCV image (BGR)."""
    # Xử lý data URL prefix
    if "," in b64_string:
        b64_string = b64_string.split(",", 1)[1]
    img_bytes = base64.b64decode(b64_string)
    nparr = np.frombuffer(img_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Không thể decode ảnh từ base64")
    return img


# ── Endpoints ────────────────────────────────────────────────

@app.on_event("startup")
async def startup_event():
    """Khởi tạo Face Engine khi server start."""
    logger.info("🚀 Đang khởi tạo Face Engine...")
    try:
        engine.initialize()
        logger.info("✅ Face Engine đã sẵn sàng!")
    except Exception as e:
        logger.error(f"❌ Lỗi khởi tạo Face Engine: {e}")


@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "engine_initialized": engine._initialized,
        "known_employees": len(engine.known_embeddings),
        "timestamp": time.time(),
    }


@app.get("/api/gpu-status")
async def gpu_status():
    """Lấy trạng thái GPU từ nvidia-smi."""
    try:
        result = subprocess.run(
            ["nvidia-smi", "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu",
             "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=5,
        )
        if result.returncode == 0:
            parts = result.stdout.strip().split(", ")
            return {
                "gpu_name": parts[0] if len(parts) > 0 else "N/A",
                "gpu_utilization": f"{parts[1]}%" if len(parts) > 1 else "N/A",
                "memory_used": f"{parts[2]} MB" if len(parts) > 2 else "N/A",
                "memory_total": f"{parts[3]} MB" if len(parts) > 3 else "N/A",
                "temperature": f"{parts[4]}°C" if len(parts) > 4 else "N/A",
            }
        return {"error": result.stderr}
    except Exception as e:
        return {"error": str(e)}


@app.post("/api/detect", response_model=DetectionResponse)
async def detect(request: RecognizeRequest):
    """Phát hiện người và khuôn mặt trong ảnh."""
    start = time.time()
    try:
        frame = decode_base64_image(request.image)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    persons = engine.detect_persons(frame)
    faces = engine.detect_faces(frame)

    return DetectionResponse(
        persons=[{"bbox": p.bbox, "confidence": p.confidence} for p in persons],
        faces=[
            {
                "bbox": f.bbox,
                "confidence": f.confidence,
                "has_embedding": f.embedding is not None,
            }
            for f in faces
        ],
        processing_time_ms=(time.time() - start) * 1000,
    )


@app.post("/api/recognize", response_model=RecognizeResponse)
async def recognize(request: RecognizeRequest):
    """Nhận dạng người trong ảnh."""
    start = time.time()
    try:
        frame = decode_base64_image(request.image)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    results = engine.process_frame(frame)

    return RecognizeResponse(
        results=[
            {
                "person_bbox": r.person_bbox,
                "face_bbox": r.face_bbox,
                "employee_id": r.employee_id,
                "employee_name": r.employee_name,
                "confidence": round(r.confidence, 4),
                "is_known": r.is_known,
            }
            for r in results
        ],
        processing_time_ms=(time.time() - start) * 1000,
    )


@app.post("/api/enroll", response_model=EnrollResponse)
async def enroll(request: EnrollRequest):
    """Đăng ký khuôn mặt cho nhân viên."""
    try:
        frame = decode_base64_image(request.image)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    embedding = engine.extract_embedding(frame)

    if embedding is None:
        return EnrollResponse(
            success=False,
            message="Không phát hiện khuôn mặt trong ảnh. Vui lòng thử lại.",
        )

    # Tính quality score
    faces = engine.detect_faces(frame)
    quality = float(faces[0].confidence) if faces else 0.0

    # Cập nhật cache
    if request.employee_id not in engine.known_embeddings:
        engine.known_embeddings[request.employee_id] = {
            "name": request.employee_name,
            "embeddings": [],
        }
    engine.known_embeddings[request.employee_id]["embeddings"].append(
        embedding.tolist()
    )

    return EnrollResponse(
        success=True,
        embedding=embedding.tolist(),
        quality=quality,
        message=f"Đã đăng ký khuôn mặt cho {request.employee_name}",
    )


@app.post("/api/batch-process")
async def batch_process(request: BatchProcessRequest):
    """Xử lý batch frames từ nhiều camera cùng lúc."""
    start = time.time()
    frames = {}
    for camera_id, b64_image in request.frames.items():
        try:
            frames[camera_id] = decode_base64_image(b64_image)
        except ValueError:
            logger.warning(f"Không thể decode frame từ camera {camera_id}")
            continue

    results = engine.batch_process(frames)

    response = {}
    for camera_id, detections in results.items():
        response[camera_id] = [
            {
                "person_bbox": r.person_bbox,
                "face_bbox": r.face_bbox,
                "employee_id": r.employee_id,
                "employee_name": r.employee_name,
                "confidence": round(r.confidence, 4),
                "is_known": r.is_known,
            }
            for r in detections
        ]

    return {
        "results": response,
        "cameras_processed": len(response),
        "processing_time_ms": (time.time() - start) * 1000,
    }


@app.post("/api/reload-embeddings")
async def reload_embeddings(request: LoadEmbeddingsRequest):
    """Reload embeddings cache từ database."""
    embeddings_data = {}
    for item in request.embeddings:
        embeddings_data[item.employee_id] = {
            "name": item.employee_name,
            "embeddings": item.embeddings,
        }
    engine.load_embeddings(embeddings_data)
    return {
        "success": True,
        "loaded_employees": len(embeddings_data),
        "message": f"Đã tải {len(embeddings_data)} nhân viên vào cache",
    }


@app.delete("/api/embeddings/{employee_id}")
async def delete_embeddings(employee_id: str):
    """Xóa embeddings của nhân viên khỏi cache."""
    if employee_id in engine.known_embeddings:
        del engine.known_embeddings[employee_id]
        return {"success": True, "message": f"Đã xóa embeddings của {employee_id}"}
    return {"success": False, "message": "Không tìm thấy nhân viên"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
