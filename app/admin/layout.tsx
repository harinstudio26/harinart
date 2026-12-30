import type { Metadata } from 'next';
import '../admin.css';
export const metadata: Metadata = { title: '관리자 | 하린문화예술', robots: { index: false, follow: false, nocache: true }, referrer: 'same-origin' };
export default function AdminLayout({children}: {children: React.ReactNode}) { return <div className="harin-admin">{children}</div>; }
