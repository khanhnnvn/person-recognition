"""
Face Engine - YOLOv8 Person Detection + InsightFace Recognition
Chạy trên NVIDIA DGX Spark (Grace Blackwell, 128GB Unified Memory)
"""

import numpy as np
import cv2
import logging
import time
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)


@dataclass
class PersonDetection:
    bbox: List[int]       # [x1, y1, x2, y2]
    confidence: float
    track_id: Optional[int] = None


@dataclass
class FaceDetection:
    bbox: List[int]       # [x1, y1, x2, y2]
    confidence: float
    embedding: Optional[np.ndarray] = None
    landmarks: Optional[np.ndarray] = None


@dataclass
class RecognitionResult:
    person_bbox: List[int]
    face_bbox: Optional[List[int]]
    employee_id: Optional[str]
    employee_name: Optional[str]
    confidence: float
    is_known: bool


class FaceEngine:
    """AI Engine: YOLOv8 Person Detection + InsightFace Face Recognition."""

    def __init__(
        self,
        person_conf_threshold: float = 0.5,
        face_conf_threshold: float = 0.6,
    ):
        self.person_conf_threshold = person_conf_threshold
        self.face_conf_threshold = face_conf_threshold
        self.yolo_model = None
        self.face_app = None
        self.known_embeddings: Dict[str, Dict] = {}  # employee_id -> {name, embeddings}
        self._initialized = False

    def initialize(self):
        """Khởi tạo models (lazy loading)."""
        if self._initialized:
            return

        logger.info("🔄 Đang tải YOLOv8n model...")
        try:
            from ultralytics import YOLO
            self.yolo_model = YOLO("yolov8n.pt")
            logger.info("✅ YOLOv8n đã sẵn sàng")
        except Exception as e:
            logger.error(f"❌ Lỗi tải YOLOv8n: {e}")
            raise

        logger.info("🔄 Đang tải InsightFace buffalo_l model...")
        try:
            import insightface
            from insightface.app import FaceAnalysis
            self.face_app = FaceAnalysis(
                name="buffalo_l",
                providers=["CUDAExecutionProvider", "CPUExecutionProvider"]
            )
            self.face_app.prepare(ctx_id=0, det_size=(640, 640))
            logger.info("✅ InsightFace buffalo_l đã sẵn sàng")
        except Exception as e:
            logger.error(f"❌ Lỗi tải InsightFace: {e}")
            raise

        self._initialized = True
        logger.info("🚀 Face Engine đã khởi tạo xong!")

    def detect_persons(self, frame: np.ndarray) -> List[PersonDetection]:
        """Phát hiện người trong frame bằng YOLOv8."""
        if self.yolo_model is None:
            self.initialize()

        results = self.yolo_model(
            frame,
            classes=[0],  # class 0 = person
            conf=self.person_conf_threshold,
            verbose=False,
        )

        detections = []
        for result in results:
            if result.boxes is not None:
                for box in result.boxes:
                    x1, y1, x2, y2 = box.xyxy[0].cpu().numpy().astype(int)
                    conf = float(box.conf[0])
                    detections.append(PersonDetection(
                        bbox=[int(x1), int(y1), int(x2), int(y2)],
                        confidence=conf,
                    ))

        return detections

    def detect_faces(self, frame: np.ndarray) -> List[FaceDetection]:
        """Phát hiện khuôn mặt và trích xuất embedding."""
        if self.face_app is None:
            self.initialize()

        faces = self.face_app.get(frame)
        detections = []
        for face in faces:
            bbox = face.bbox.astype(int).tolist()
            det = FaceDetection(
                bbox=bbox,
                confidence=float(face.det_score),
                embedding=face.embedding if hasattr(face, "embedding") else None,
                landmarks=face.kps if hasattr(face, "kps") else None,
            )
            detections.append(det)

        return detections

    def extract_embedding(self, frame: np.ndarray) -> Optional[np.ndarray]:
        """Trích xuất 512-d face embedding từ ảnh khuôn mặt."""
        faces = self.detect_faces(frame)
        if not faces or faces[0].embedding is None:
            return None
        embedding = faces[0].embedding
        # L2 normalize
        norm = np.linalg.norm(embedding)
        if norm > 0:
            embedding = embedding / norm
        return embedding

    def load_embeddings(self, embeddings_data: Dict[str, Dict]):
        """Load embeddings đã đăng ký từ database."""
        self.known_embeddings = embeddings_data
        logger.info(f"📋 Đã load {len(embeddings_data)} nhân viên vào cache")

    def recognize_face(
        self, embedding: np.ndarray
    ) -> Tuple[Optional[str], Optional[str], float]:
        """
        So sánh embedding với database.
        Returns: (employee_id, employee_name, confidence)
        """
        if not self.known_embeddings or embedding is None:
            return None, None, 0.0

        best_match_id = None
        best_match_name = None
        best_similarity = 0.0

        # L2 normalize query embedding
        norm = np.linalg.norm(embedding)
        if norm > 0:
            embedding = embedding / norm

        for emp_id, emp_data in self.known_embeddings.items():
            for known_emb in emp_data.get("embeddings", []):
                known_emb = np.array(known_emb)
                norm_k = np.linalg.norm(known_emb)
                if norm_k > 0:
                    known_emb = known_emb / norm_k
                similarity = float(np.dot(embedding, known_emb))
                if similarity > best_similarity:
                    best_similarity = similarity
                    best_match_id = emp_id
                    best_match_name = emp_data.get("name", "Unknown")

        if best_similarity >= self.face_conf_threshold:
            return best_match_id, best_match_name, best_similarity
        return None, None, best_similarity

    def process_frame(self, frame: np.ndarray) -> List[RecognitionResult]:
        """Xử lý 1 frame: detect person → detect face → recognize."""
        results = []

        # Bước 1: Detect persons
        persons = self.detect_persons(frame)

        for person in persons:
            px1, py1, px2, py2 = person.bbox
            person_crop = frame[py1:py2, px1:px2]

            if person_crop.size == 0:
                continue

            # Bước 2: Detect faces trong vùng person
            faces = self.detect_faces(person_crop)

            if faces and faces[0].embedding is not None:
                face = faces[0]
                # Adjust face bbox to full frame coordinates
                fx1 = face.bbox[0] + px1
                fy1 = face.bbox[1] + py1
                fx2 = face.bbox[2] + px1
                fy2 = face.bbox[3] + py1

                # Bước 3: Recognize
                emp_id, emp_name, confidence = self.recognize_face(face.embedding)
                results.append(RecognitionResult(
                    person_bbox=person.bbox,
                    face_bbox=[fx1, fy1, fx2, fy2],
                    employee_id=emp_id,
                    employee_name=emp_name,
                    confidence=confidence,
                    is_known=emp_id is not None,
                ))
            else:
                results.append(RecognitionResult(
                    person_bbox=person.bbox,
                    face_bbox=None,
                    employee_id=None,
                    employee_name=None,
                    confidence=0.0,
                    is_known=False,
                ))

        return results

    def batch_process(
        self, frames: Dict[str, np.ndarray]
    ) -> Dict[str, List[RecognitionResult]]:
        """Xử lý batch frames từ nhiều camera."""
        results = {}
        for camera_id, frame in frames.items():
            try:
                results[camera_id] = self.process_frame(frame)
            except Exception as e:
                logger.error(f"Lỗi xử lý camera {camera_id}: {e}")
                results[camera_id] = []
        return results
