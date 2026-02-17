'use client';

import { useState, useEffect } from 'react';

interface Camera {
    id: string;
    name: string;
    type: string;
    sourceUrl: string;
    location: string | null;
    isActive: boolean;
    _count: { recognitions: number };
}

export default function CamerasPage() {
    const [cameras, setCameras] = useState<Camera[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState({ name: '', type: 'BROWSER_WEBCAM', sourceUrl: '', location: '' });

    const fetchCameras = async () => {
        try {
            const res = await fetch('/api/cameras');
            if (res.ok) {
                const data = await res.json();
                setCameras(data.cameras);
            }
        } catch {
            console.error('Lỗi');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchCameras(); }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/cameras', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            if (res.ok) {
                setShowModal(false);
                setForm({ name: '', type: 'BROWSER_WEBCAM', sourceUrl: '', location: '' });
                fetchCameras();
            }
        } catch {
            console.error('Lỗi');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Bạn chắc chắn muốn xóa camera này?')) return;
        try {
            await fetch(`/api/cameras/${id}`, { method: 'DELETE' });
            fetchCameras();
        } catch {
            console.error('Lỗi');
        }
    };

    const cameraTypeLabels: Record<string, string> = {
        RTSP: '📹 Camera IP (RTSP)',
        BROWSER_WEBCAM: '💻 Webcam máy tính',
        PHONE_CAMERA: '📱 Camera điện thoại',
    };

    return (
        <>
            <div className="page-header flex-between">
                <div>
                    <h2>📷 Quản lý Camera</h2>
                    <p>Thêm, sửa, xóa nguồn camera cho hệ thống nhận dạng</p>
                </div>
                <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                    ➕ Thêm Camera
                </button>
            </div>

            <div className="card">
                {loading ? (
                    <div className="empty-state">Đang tải...</div>
                ) : cameras.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-icon">📷</div>
                        <p>Chưa có camera nào trong hệ thống</p>
                        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                            Thêm camera đầu tiên
                        </button>
                    </div>
                ) : (
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Tên</th>
                                <th>Loại</th>
                                <th>Vị trí</th>
                                <th>Trạng thái</th>
                                <th>Lượt nhận dạng</th>
                                <th>Hành động</th>
                            </tr>
                        </thead>
                        <tbody>
                            {cameras.map((cam) => (
                                <tr key={cam.id}>
                                    <td style={{ fontWeight: 600 }}>{cam.name}</td>
                                    <td>{cameraTypeLabels[cam.type] || cam.type}</td>
                                    <td>{cam.location || '—'}</td>
                                    <td>
                                        <span className={`badge ${cam.isActive ? 'badge-success' : 'badge-danger'}`}>
                                            {cam.isActive ? 'Hoạt động' : 'Tắt'}
                                        </span>
                                    </td>
                                    <td>{cam._count.recognitions}</td>
                                    <td>
                                        <button
                                            className="btn btn-danger btn-sm"
                                            onClick={() => handleDelete(cam.id)}
                                        >
                                            🗑️ Xóa
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Modal thêm camera */}
            {showModal && (
                <div className="modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>➕ Thêm Camera mới</h3>
                            <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label className="form-label">Tên Camera *</label>
                                <input
                                    className="form-input"
                                    placeholder="VD: Camera Sảnh chính"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Loại Camera *</label>
                                <select
                                    className="form-input"
                                    value={form.type}
                                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                                >
                                    <option value="BROWSER_WEBCAM">💻 Webcam máy tính</option>
                                    <option value="PHONE_CAMERA">📱 Camera điện thoại</option>
                                    <option value="RTSP">📹 Camera IP (RTSP)</option>
                                </select>
                            </div>
                            {form.type === 'RTSP' && (
                                <div className="form-group">
                                    <label className="form-label">RTSP URL *</label>
                                    <input
                                        className="form-input"
                                        placeholder="rtsp://admin:password@192.168.1.100:554/stream1"
                                        value={form.sourceUrl}
                                        onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                                    />
                                </div>
                            )}
                            <div className="form-group">
                                <label className="form-label">Vị trí</label>
                                <input
                                    className="form-input"
                                    placeholder="VD: Cổng ra vào, Tầng 1"
                                    value={form.location}
                                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                                    Hủy
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Thêm Camera
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
