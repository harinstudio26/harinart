import type { Metadata } from 'next';
import './globals.css';
import './shop.css';
import './real-photos.css';
import './community.css';
import './admin.css';
import './board-menu.css';
import { SiteShell } from './site-shell';
import { analyticsBootstrap } from './analytics-bootstrap';

export const metadata: Metadata = {
  verification: {     google: 'GyjH5z0YJE2MHCI5WC_xyplv9iEYMf9lRQ2fJJHzf6E',
    other: {
      'naver-site-verification': ['fa02b4cb78c160ba7c721e39a85eca7b69516c2f', '0664e91767f9d0f801dc9eb43df675fff8d4ed2f'],
    },
  },
  metadataBase: new URL('https://www.harinarts.com'),

  title: {
    default: '하린문화예술 | 직관과 기술을 잇다',
    template: '%s | 하린문화예술',
  },

  description:
    '타로, 수공예, AI 창작과 콘텐츠 브랜딩을 연결하는 하린문화예술입니다.',

  icons: {
    icon: '/favicon.png',
    shortcut: '/favicon.png',
    apple: '/favicon.png',
  },

  openGraph: {
    title: '하린문화예술 | 직관과 기술을 잇다',
    description: '타로 · 수공예 · AI 창작 · 콘텐츠 브랜딩',
    url: 'https://www.harinarts.com',
    siteName: '하린문화예술',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: '하린문화예술 | 직관과 기술을 잇다',
      },
    ],
    locale: 'ko_KR',
    type: 'website',
  },

  twitter: {
    card: 'summary_large_image',
    title: '하린문화예술 | 직관과 기술을 잇다',
    description: '타로 · 수공예 · AI 창작 · 콘텐츠 브랜딩',
    images: ['/og-image.png'],
  },

  robots: {
    index: true,
    follow: true,
  },
};
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': 'https://www.harinarts.com/#organization', name: '하린문화예술', alternateName: 'HARIN CULTURE & ARTS', url: 'https://www.harinarts.com', description: '전통공예, 감성예술, 문화예술교육과 AI 활용교육을 연결하는 문화예술 브랜드', sameAs: ['https://smartstore.naver.com/yjgongbang'] },
    { '@type': 'WebSite', '@id': 'https://www.harinarts.com/#website', url: 'https://www.harinarts.com', name: '하린문화예술', inLanguage: 'ko-KR', publisher: { '@id': 'https://www.harinarts.com/#organization' } },
  ],
};

export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ko"><body><script id="harin-analytics-bootstrap" dangerouslySetInnerHTML={{ __html: analyticsBootstrap }}/><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}/><SiteShell>{children}</SiteShell></body></html>}
