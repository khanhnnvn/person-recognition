'use client';

import { useState, useEffect } from 'react';

interface LogEntry {
    id: string;
    confidence: number;
    isKnown: boolean;
    snapshot: string | null;
    detectedAt: string;
    employee: { id: string; fullName: string; employeeCode: string; avatar: string | null } | null;
    camera: { id: string; name: string } | null;
}

export default function HistoryPage() {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [filterKnown, setFilterKnown] = useState<string>('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page: String(page), limit: '30' });
            if (filterKnown) params.set('isKnown', filterKnown);
            if (dateFrom) params.set('dateFrom', dateFrom);
            if (dateTo) params.set('dateTo', dateTo);

            const res = await fetch(`/api/recognition-logs?${params}`);
            if (res.ok) {
                const data = await res.json();
                setLogs(data.logs);
                setTotalPages(data.pagination.totalPages);
            }
        } catch {
            console.error('Lỗi');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchLogs(); }, [page, filterKnown, dateFrom, dateTo]);

    const formatDateTime = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('vi-VN', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit',
        });
    };

    return (
        <>
            <div className="page-header">
                <h2>📋 Lịch sử Nhận dạng</h2>
                <p>Xem lại các sự kiện nhận dạng người trong hệ thống</p>
            </div>

            {/* Filters */}
            <div className="card" style={{ marginBottom: 16, padding: 16 }}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
                    <div>
                        <label className="form-label">Loại</label>
                        <select
                            className="form-input"
                            style={{ width: 180 }}
                            value={filterKnown}
                            onChange={(e) => { setFilterKnown(e.target.value); setPage(1); }}
                        >
                            <option value="">Tất cả</option>
                            <option value="true">Đã đăng ký</option>
                            <option value="false">Khách</option>
                        </select>
                    </div>
                    <div>
                        <label className="form-label">Từ ngày</label>
                        <input
                            type="date"
                            className="form-input"
                            style={{ width: 160 }}
                            value={dateFrom}
                            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
                        />
                    </div>
                    <div>
                        <label className="form-label">Đến ngày</label>
                        <input
                            type="date"
                            className="form-input"
                            style={{ width: 160 }}
                            value={dateTo}
                            onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
                        />
                    </div>
                    <button className="btn btn-secondary btn-sm" onClick={() => {
                        setFilterKnown(''); setDateFrom(''); setDateTo(''); setPage(1);
                    }}>
                        🔄 Xóa bộ lọc
                    </button>
                </div>
            </div>

            <div className="card">
                {loading ? (
                    <div className="empty-state">Đang tải...</div>
                ) : logs.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-icon">📭</div>
                        <p>Không có bản ghi nhận dạng nào</p>
                    </div>
                ) : (
                    <>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Thời gian</th>
                                    <th>Người</th>
                                    <th>Camera</th>
                                    <th>Độ tin cậy</th>
                                    <th>Trạng thái</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logs.map((log) => (
                                    <tr key={log.id}>
                                        <td style={{ fontSize: 13 }}>{formatDateTime(log.detectedAt)}</td>
                                        <td>
                                            {log.isKnown && log.employee ? (
                                                <div>
                                                    <div style={{ fontWeight: 600 }}>{log.employee.fullName}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                        {log.employee.employeeCode}
                                                    </div>
                                                </div>
                                            ) : (
                                                <span style={{ color: 'var(--accent-warning)' }}>Khách</span>
                                            )}
                                        </td>
                                        <td>{log.camera?.name || '—'}</td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <div style={{
                                                    width: 60, height: 6, borderRadius: 3,
                                                    background: 'rgba(99,102,241,0.2)', overflow: 'hidden',
                                                }}>
                                                    <div style={{
                                                        width: `${log.confidence * 100}%`, height: '100%', borderRadius: 3,
                                                        background: log.confidence > 0.8 ? 'var(--accent-success)' :
                                                            log.confidence > 0.6 ? 'var(--accent-warning)' : 'var(--accent-danger)',
                                                    }} />
                                                </div>
                                                <span style={{ fontSize: 12 }}>{(log.confidence * 100).toFixed(1)}%</span>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`badge ${log.isKnown ? 'badge-success' : 'badge-warning'}`}>
                                                {log.isKnown ? 'Đã đăng ký' : 'Khách'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {/* Pagination */}
                        {totalPages > 1 && (
                            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 16 }}>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    disabled={page <= 1}
                                    onClick={() => setPage(page - 1)}
                                >
                                    ← Trước
                                </button>
                                <span style={{ padding: '6px 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                                    Trang {page} / {totalPages}
                                </span>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    disabled={page >= totalPages}
                                    onClick={() => setPage(page + 1)}
                                >
                                    Tiếp →
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </>
    );
}
