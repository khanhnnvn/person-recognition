'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navItems = [
    { href: '/', label: 'Tổng quan', icon: '📊' },
    { href: '/live', label: 'Xem trực tiếp', icon: '🎥' },
    { href: '/cameras', label: 'Quản lý Camera', icon: '📷' },
    { href: '/employees', label: 'Nhân viên', icon: '👥' },
    { href: '/history', label: 'Lịch sử', icon: '📋' },
];

export default function Sidebar() {
    const pathname = usePathname();

    return (
        <aside className="sidebar">
            <div className="sidebar-logo">
                <div className="sidebar-logo-icon">🧠</div>
                <h1>
                    Person Recognition
                    <span>NVIDIA DGX Spark</span>
                </h1>
            </div>
            <nav className="sidebar-nav">
                {navItems.map((item) => (
                    <Link
                        key={item.href}
                        href={item.href}
                        className={`nav-link ${pathname === item.href ? 'active' : ''}`}
                    >
                        <span className="nav-icon">{item.icon}</span>
                        {item.label}
                    </Link>
                ))}
            </nav>
            <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border-color)' }}>
                <div className="connection-status connected">
                    <span className="connection-dot" />
                    DGX Spark Online
                </div>
            </div>
        </aside>
    );
}
