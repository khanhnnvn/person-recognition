'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface RecognitionResult {
    person_bbox: number[];
    face_bbox: number[] | null;
    employee_id: string | null;
    employee_name: string | null;
    confidence: number;
    is_known: boolean;
}

interface CameraStream {
    id: string;
    name: string;
    type: string;
    active: boolean;
    results: RecognitionResult[];
}

export default function LivePage() {
    const [cameras, setCameras] = useState<CameraStream[]>([]);
    const [selectedCamera, setSelectedCamera] = useState<string | null>(null);
    const [wsConnected, setWsConnected] = useState(false);
    const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
    const canvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
    const mediaStreams = useRef<Record<string, MediaStream>>({});
    const intervalRefs = useRef<Record<string, ReturnType<typeof setInterval>>>({});

    const fetchCameras = async () => {
        try {
            const res = await fetch('/api/cameras');
            if (res.ok) {
                const data = await res.json();
                setCameras(
                    data.cameras.map((c: { id: string; name: string; type: string; isActive: boolean }) => ({
                        id: c.id,
                        name: c.name,
                        type: c.type,
                        active: c.isActive,
                        results: [],
                    }))
                );
            }
        } catch {
            console.error('Lỗi lấy danh sách camera');
        }
    };

    useEffect(() => {
        fetchCameras();
        return () => {
            // Cleanup
            Object.values(mediaStreams.current).forEach((s) => s.getTracks().forEach((t) => t.stop()));
            Object.values(intervalRefs.current).forEach((i) => clearInterval(i));
        };
    }, []);

    const startBrowserCamera = useCallback(async (cameraId: string) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 640, height: 480, facingMode: 'user' },
            });
            mediaStreams.current[cameraId] = stream;
            const videoEl = videoRefs.current[cameraId];
            if (videoEl) {
                videoEl.srcObject = stream;
                videoEl.play();
            }

            // Gửi frames đến Face Service
            intervalRefs.current[cameraId] = setInterval(async () => {
                const video = videoRefs.current[cameraId];
                const canvas = canvasRefs.current[cameraId];
                if (!video || !canvas || video.readyState < 2) return;

                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                ctx.drawImage(video, 0, 0);
                const base64 = canvas.toDataURL('image/jpeg', 0.7);

                try {
                    const faceUrl = process.env.NEXT_PUBLIC_FACE_SERVICE_URL || 'http://100.124.226.75:8001';
                    const res = await fetch(`${faceUrl}/api/recognize`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ image: base64, camera_id: cameraId }),
                    });
                    if (res.ok) {
                        const data = await res.json();
                        setCameras((prev) =>
                            prev.map((c) =>
                                c.id === cameraId ? { ...c, results: data.results || [] } : c
                            )
                        );
                    }
                } catch {
                    // Face service unreachable
                }
            }, 333); // ~3 FPS
        } catch (error) {
            console.error('Lỗi mở camera:', error);
        }
    }, []);

    const stopCamera = useCallback((cameraId: string) => {
        if (mediaStreams.current[cameraId]) {
            mediaStreams.current[cameraId].getTracks().forEach((t) => t.stop());
            delete mediaStreams.current[cameraId];
        }
        if (intervalRefs.current[cameraId]) {
            clearInterval(intervalRefs.current[cameraId]);
            delete intervalRefs.current[cameraId];
        }
        setCameras((prev) =>
            prev.map((c) => (c.id === cameraId ? { ...c, results: [] } : c))
        );
    }, []);

    const drawOverlay = useCallback(
        (cameraId: string, results: RecognitionResult[]) => {
            const video = videoRefs.current[cameraId];
            const canvas = canvasRefs.current[`${cameraId}-overlay`];
            if (!video || !canvas) return;

            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 480;
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            results.forEach((r) => {
                // Person bbox
                ctx.strokeStyle = r.is_known ? '#10b981' : '#f59e0b';
                ctx.lineWidth = 2;
                const [x1, y1, x2, y2] = r.person_bbox;
                ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

                // Label
                const label = r.is_known
                    ? `${r.employee_name} (${(r.confidence * 100).toFixed(0)}%)`
                    : `Khách`;
                ctx.font = 'bold 14px Inter, sans-serif';
                const textWidth = ctx.measureText(label).width;
                ctx.fillStyle = r.is_known ? 'rgba(16,185,129,0.8)' : 'rgba(245,158,11,0.8)';
                ctx.fillRect(x1, y1 - 24, textWidth + 12, 22);
                ctx.fillStyle = '#fff';
                ctx.fillText(label, x1 + 6, y1 - 7);

                // Face bbox
                if (r.face_bbox) {
                    ctx.strokeStyle = '#6366f1';
                    ctx.lineWidth = 1.5;
                    const [fx1, fy1, fx2, fy2] = r.face_bbox;
                    ctx.strokeRect(fx1, fy1, fx2 - fx1, fy2 - fy1);
                }
            });
        },
        []
    );

    // Draw overlays when results change
    useEffect(() => {
        cameras.forEach((cam) => {
            if (cam.results.length > 0) {
                drawOverlay(cam.id, cam.results);
            }
        });
    }, [cameras, drawOverlay]);

    return (
        <>
            <div className="page-header flex-between">
                <div>
                    <h2>🎥 Xem trực tiếp</h2>
                    <p>Giám sát {cameras.length} camera thời gian thực</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary btn-sm" onClick={fetchCameras}>
                        🔄 Làm mới
                    </button>
                </div>
            </div>

            {cameras.length === 0 ? (
                <div className="card empty-state">
                    <div className="empty-icon">📷</div>
                    <p>Chưa có camera nào. Vui lòng thêm camera tại trang Quản lý Camera.</p>
                    <a href="/cameras" className="btn btn-primary">
                        Thêm Camera
                    </a>
                </div>
            ) : (
                <div className="camera-grid">
                    {cameras.map((cam) => (
                        <div
                            key={cam.id}
                            className="camera-cell"
                            onClick={() => setSelectedCamera(selectedCamera === cam.id ? null : cam.id)}
                        >
                            <div className="camera-header">
                                <div className="camera-name">
                                    <span className="camera-status" />
                                    {cam.name}
                                </div>
                                <div style={{ display: 'flex', gap: 4 }}>
                                    {cam.results.length > 0 && (
                                        <span className="badge badge-success">
                                            {cam.results.filter((r) => r.is_known).length} người
                                        </span>
                                    )}
                                    {!mediaStreams.current[cam.id] ? (
                                        <button
                                            className="btn btn-primary btn-sm"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                startBrowserCamera(cam.id);
                                            }}
                                        >
                                            ▶ Bật
                                        </button>
                                    ) : (
                                        <button
                                            className="btn btn-danger btn-sm"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                stopCamera(cam.id);
                                            }}
                                        >
                                            ⏹ Tắt
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="camera-feed">
                                <video
                                    ref={(el) => { videoRefs.current[cam.id] = el; }}
                                    autoPlay
                                    muted
                                    playsInline
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                                <canvas
                                    ref={(el) => { canvasRefs.current[`${cam.id}-overlay`] = el; }}
                                    style={{
                                        position: 'absolute',
                                        top: 0,
                                        left: 0,
                                        width: '100%',
                                        height: '100%',
                                        pointerEvents: 'none',
                                    }}
                                />
                                <canvas
                                    ref={(el) => { canvasRefs.current[cam.id] = el; }}
                                    style={{ display: 'none' }}
                                />
                                {!mediaStreams.current[cam.id] && (
                                    <div
                                        style={{
                                            position: 'absolute',
                                            inset: 0,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexDirection: 'column',
                                            gap: 8,
                                            color: 'var(--text-secondary)',
                                        }}
                                    >
                                        <span style={{ fontSize: 32 }}>📷</span>
                                        <span style={{ fontSize: 13 }}>Nhấn ▶ để bắt đầu</span>
                                    </div>
                                )}
                                {cam.results.length > 0 && (
                                    <div className="camera-overlay">
                                        {cam.results.map((r, i) => (
                                            <span
                                                key={i}
                                                className={`badge ${r.is_known ? 'badge-success' : 'badge-warning'}`}
                                            >
                                                {r.is_known ? r.employee_name : 'Khách'}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}
