'use client';

import { useState, useEffect, useRef } from 'react';

interface Employee {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    position: string | null;
    department: string | null;
    isActive: boolean;
    faceData: { id: string; imageUrl: string; quality: number; createdAt: string }[];
    _count: { recognitions: number };
}

export default function EmployeesPage() {
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [showAddModal, setShowAddModal] = useState(false);
    const [showFaceModal, setShowFaceModal] = useState<string | null>(null);
    const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
    const [form, setForm] = useState({
        employeeCode: '', fullName: '', email: '', phone: '', position: '', department: '',
    });
    const [enrolling, setEnrolling] = useState(false);
    const [enrollMessage, setEnrollMessage] = useState('');
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const fetchEmployees = async () => {
        try {
            const res = await fetch(`/api/employees?search=${search}&limit=50`);
            if (res.ok) {
                const data = await res.json();
                setEmployees(data.employees);
            }
        } catch {
            console.error('Lỗi');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchEmployees(); }, [search]);

    const handleAddEmployee = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/employees', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            if (res.ok) {
                setShowAddModal(false);
                setForm({ employeeCode: '', fullName: '', email: '', phone: '', position: '', department: '' });
                fetchEmployees();
            } else {
                const err = await res.json();
                alert(err.error);
            }
        } catch {
            alert('Lỗi kết nối');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Bạn chắc chắn muốn xóa nhân viên này?')) return;
        try {
            await fetch(`/api/employees/${id}`, { method: 'DELETE' });
            fetchEmployees();
        } catch {
            console.error('Lỗi');
        }
    };

    const openFaceRegister = async (emp: Employee) => {
        setSelectedEmployee(emp);
        setShowFaceModal(emp.id);
        setEnrollMessage('');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 640, height: 480, facingMode: 'user' },
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.play();
            }
        } catch {
            setEnrollMessage('❌ Không thể truy cập camera');
        }
    };

    const closeFaceRegister = () => {
        setShowFaceModal(null);
        setSelectedEmployee(null);
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
    };

    const captureAndEnroll = async () => {
        if (!videoRef.current || !canvasRef.current || !selectedEmployee) return;
        setEnrolling(true);
        setEnrollMessage('');

        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0);
        const base64 = canvasRef.current.toDataURL('image/jpeg', 0.9);

        try {
            const res = await fetch('/api/face/enroll', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    employeeId: selectedEmployee.id,
                    image: base64,
                }),
            });
            const data = await res.json();
            if (data.success) {
                setEnrollMessage(`✅ ${data.message} (Chất lượng: ${(data.faceData.quality * 100).toFixed(0)}%)`);
                fetchEmployees();
            } else {
                setEnrollMessage(`❌ ${data.error || data.message}`);
            }
        } catch {
            setEnrollMessage('❌ Lỗi kết nối Face Service (DGX)');
        } finally {
            setEnrolling(false);
        }
    };

    return (
        <>
            <div className="page-header flex-between">
                <div>
                    <h2>👥 Quản lý Nhân viên</h2>
                    <p>Đăng ký nhân viên và khuôn mặt cho hệ thống nhận dạng</p>
                </div>
                <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
                    ➕ Thêm nhân viên
                </button>
            </div>

            {/* Search */}
            <div style={{ marginBottom: 16 }}>
                <input
                    className="form-input"
                    placeholder="🔍 Tìm kiếm theo tên, mã NV, phòng ban..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ maxWidth: 400 }}
                />
            </div>

            <div className="card">
                {loading ? (
                    <div className="empty-state">Đang tải...</div>
                ) : employees.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-icon">👥</div>
                        <p>{search ? 'Không tìm thấy nhân viên phù hợp' : 'Chưa có nhân viên nào'}</p>
                    </div>
                ) : (
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Mã NV</th>
                                <th>Họ tên</th>
                                <th>Phòng ban</th>
                                <th>Chức vụ</th>
                                <th>Khuôn mặt</th>
                                <th>Lượt nhận dạng</th>
                                <th>Hành động</th>
                            </tr>
                        </thead>
                        <tbody>
                            {employees.map((emp) => (
                                <tr key={emp.id}>
                                    <td>
                                        <span className="badge badge-info">{emp.employeeCode}</span>
                                    </td>
                                    <td style={{ fontWeight: 600 }}>{emp.fullName}</td>
                                    <td>{emp.department || '—'}</td>
                                    <td>{emp.position || '—'}</td>
                                    <td>
                                        {emp.faceData.length > 0 ? (
                                            <span className="badge badge-success">{emp.faceData.length} ảnh</span>
                                        ) : (
                                            <span className="badge badge-warning">Chưa đăng ký</span>
                                        )}
                                    </td>
                                    <td>{emp._count.recognitions}</td>
                                    <td style={{ display: 'flex', gap: 4 }}>
                                        <button
                                            className="btn btn-primary btn-sm"
                                            onClick={() => openFaceRegister(emp)}
                                        >
                                            📸 Đăng ký mặt
                                        </button>
                                        <button
                                            className="btn btn-danger btn-sm"
                                            onClick={() => handleDelete(emp.id)}
                                        >
                                            🗑️
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Modal thêm nhân viên */}
            {showAddModal && (
                <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>➕ Thêm nhân viên mới</h3>
                            <button className="modal-close" onClick={() => setShowAddModal(false)}>✕</button>
                        </div>
                        <form onSubmit={handleAddEmployee}>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Mã nhân viên *</label>
                                    <input className="form-input" placeholder="VD: NV001" value={form.employeeCode}
                                        onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} required />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Họ tên *</label>
                                    <input className="form-input" placeholder="Nguyễn Văn A" value={form.fullName}
                                        onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
                                </div>
                            </div>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Email</label>
                                    <input className="form-input" type="email" placeholder="email@vd.com" value={form.email}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Số điện thoại</label>
                                    <input className="form-input" placeholder="0901234567" value={form.phone}
                                        onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                                </div>
                            </div>
                            <div className="grid-2">
                                <div className="form-group">
                                    <label className="form-label">Phòng ban</label>
                                    <input className="form-input" placeholder="VD: Phòng IT" value={form.department}
                                        onChange={(e) => setForm({ ...form, department: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Chức vụ</label>
                                    <input className="form-input" placeholder="VD: Kỹ sư" value={form.position}
                                        onChange={(e) => setForm({ ...form, position: e.target.value })} />
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
                                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Hủy</button>
                                <button type="submit" className="btn btn-primary">Thêm</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal đăng ký khuôn mặt */}
            {showFaceModal && selectedEmployee && (
                <div className="modal-overlay" onClick={closeFaceRegister}>
                    <div className="modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>📸 Đăng ký khuôn mặt - {selectedEmployee.fullName}</h3>
                            <button className="modal-close" onClick={closeFaceRegister}>✕</button>
                        </div>
                        <div className="face-capture-area" style={{ marginBottom: 16 }}>
                            <video ref={videoRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 14 }} />
                            <canvas ref={canvasRef} style={{ display: 'none' }} />
                        </div>
                        {enrollMessage && (
                            <div style={{ padding: '10px 14px', borderRadius: 10, background: enrollMessage.startsWith('✅') ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', marginBottom: 12, fontSize: 13 }}>
                                {enrollMessage}
                            </div>
                        )}
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                            Hãy nhìn thẳng vào camera. Có thể chụp nhiều ảnh từ các góc khác nhau để tăng độ chính xác.
                            Đã đăng ký: <strong>{selectedEmployee.faceData.length} ảnh</strong>
                        </p>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button className="btn btn-secondary" onClick={closeFaceRegister}>Đóng</button>
                            <button className="btn btn-primary" onClick={captureAndEnroll} disabled={enrolling}>
                                {enrolling ? '⏳ Đang xử lý...' : '📸 Chụp & Đăng ký'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
