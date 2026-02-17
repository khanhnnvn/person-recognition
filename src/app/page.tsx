'use client';

import { useState, useEffect } from 'react';

interface Stats {
  totalEmployees: number;
  totalCameras: number;
  activeCameras: number;
  todayRecognitions: number;
  todayKnown: number;
  todayUnknown: number;
}

interface RecentLog {
  id: string;
  confidence: number;
  isKnown: boolean;
  detectedAt: string;
  employee?: { fullName: string; employeeCode: string } | null;
  camera?: { name: string } | null;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentLogs, setRecentLogs] = useState<RecentLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [dgxStatus, setDgxStatus] = useState<Record<string, string> | null>(null);

  const fetchData = async () => {
    try {
      const res = await fetch('/api/recognition-logs/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
        setRecentLogs(data.recentLogs || []);
      }
    } catch {
      console.error('Lỗi kết nối API');
    } finally {
      setLoading(false);
    }
  };

  const fetchDgxStatus = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_FACE_SERVICE_URL || 'http://100.124.226.75:8001'}/api/gpu-status`);
      if (res.ok) {
        setDgxStatus(await res.json());
      }
    } catch {
      setDgxStatus({ error: 'Không kết nối được' });
    }
  };

  useEffect(() => {
    fetchData();
    fetchDgxStatus();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <>
      <div className="page-header">
        <h2>📊 Tổng quan Hệ thống</h2>
        <p>Hệ thống nhận dạng người thời gian thực - NVIDIA DGX Spark</p>
      </div>

      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">👥</div>
          <div className="stat-value">{loading ? '—' : stats?.totalEmployees ?? 0}</div>
          <div className="stat-label">Nhân viên đã đăng ký</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">📷</div>
          <div className="stat-value">{loading ? '—' : stats?.activeCameras ?? 0}/{stats?.totalCameras ?? 0}</div>
          <div className="stat-label">Camera hoạt động</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">✅</div>
          <div className="stat-value">{loading ? '—' : stats?.todayKnown ?? 0}</div>
          <div className="stat-label">Nhận dạng thành công hôm nay</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">❓</div>
          <div className="stat-value">{loading ? '—' : stats?.todayUnknown ?? 0}</div>
          <div className="stat-label">Khách (chưa đăng ký)</div>
        </div>
      </div>

      <div className="grid-2">
        {/* DGX Status */}
        <div className="card">
          <h3 style={{ marginBottom: 16, fontSize: 16, fontWeight: 700 }}>
            🖥️ Trạng thái DGX Spark
          </h3>
          {dgxStatus ? (
            dgxStatus.error ? (
              <div className="activity-item" style={{ color: 'var(--accent-danger)' }}>
                ❌ {dgxStatus.error}
              </div>
            ) : (
              <div className="activity-feed">
                <div className="activity-item">
                  <span className="activity-avatar">🎮</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{dgxStatus.gpu_name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>GPU</div>
                  </div>
                </div>
                <div className="activity-item">
                  <span className="activity-avatar">⚡</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>GPU: {dgxStatus.gpu_utilization}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Sử dụng</div>
                  </div>
                </div>
                <div className="activity-item">
                  <span className="activity-avatar">💾</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{dgxStatus.memory_used} / {dgxStatus.memory_total}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Bộ nhớ GPU</div>
                  </div>
                </div>
                <div className="activity-item">
                  <span className="activity-avatar">🌡️</span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{dgxStatus.temperature}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Nhiệt độ</div>
                  </div>
                </div>
              </div>
            )
          ) : (
            <div style={{ color: 'var(--text-secondary)' }}>Đang kiểm tra...</div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="card">
          <h3 style={{ marginBottom: 16, fontSize: 16, fontWeight: 700 }}>
            🔔 Hoạt động gần đây
          </h3>
          {recentLogs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📭</div>
              <p>Chưa có hoạt động nhận dạng nào hôm nay</p>
            </div>
          ) : (
            <div className="activity-feed">
              {recentLogs.map((log) => (
                <div key={log.id} className="activity-item">
                  <span
                    className="activity-avatar"
                    style={{
                      background: log.isKnown
                        ? 'linear-gradient(135deg, #10b981, #059669)'
                        : 'linear-gradient(135deg, #f59e0b, #d97706)',
                    }}
                  >
                    {log.isKnown ? '✓' : '?'}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {log.isKnown
                        ? log.employee?.fullName || 'Nhân viên'
                        : 'Khách (chưa đăng ký)'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {log.camera?.name || 'Camera'} • {(log.confidence * 100).toFixed(1)}%
                    </div>
                  </div>
                  <span className="activity-time">{formatTime(log.detectedAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
