'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

declare global {
  interface Window {
    harinAnalytics?: { start: () => void; stop: () => void; page: (path: string) => void };
  }
}

type Choice = 'accepted' | 'rejected' | null;
const storageKey = 'harin-analytics-consent-v1';
const lifetime = 180 * 24 * 60 * 60 * 1000;

export function AnalyticsConsent() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<Choice>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;
    function sync() {
      if (expiryTimer) clearTimeout(expiryTimer);
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
        const age = saved && typeof saved.at === 'number' ? Date.now() - saved.at : -1;
        if (saved && (saved.value === 'accepted' || saved.value === 'rejected') && age >= 0 && age < lifetime) {
          setChoice(saved.value);
          expiryTimer = setTimeout(sync, Math.min(lifetime - age, 2147483647));
        } else {
          localStorage.removeItem(storageKey);
          setChoice(null);
          window.harinAnalytics?.stop();
          // Keep analytics off without automatically opening the settings dialog.
        }
      } catch { setChoice(null); window.harinAnalytics?.stop(); }
      setReady(true);
    }
    const onStorage = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) sync(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') sync(); };
    const onChoice = () => sync();
    sync();
    window.addEventListener('storage', onStorage);
    window.addEventListener('harin-consent-change', onChoice);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (expiryTimer) clearTimeout(expiryTimer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('harin-consent-change', onChoice);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (choice === 'accepted' && !/^\/(contact|privacy|account|admin|boards)(\/|$)/.test(pathname)) {
      window.harinAnalytics?.start();
      window.harinAnalytics?.page(pathname);
    } else {
      window.harinAnalytics?.stop();
    }
  }, [choice, pathname, ready]);

  function choose(value: Exclude<Choice, null>) {
    try { localStorage.setItem(storageKey, JSON.stringify({ value, at: Date.now() })); } catch {}
    setChoice(value);
    window.dispatchEvent(new Event('harin-consent-change'));
    if (value === 'rejected') window.harinAnalytics?.stop();
    setOpen(false);
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} style={{ border: 0, background: 'transparent', color: 'inherit', font: 'inherit', padding: 0, textDecoration: 'underline', cursor: 'pointer' }}>
      통계 설정
    </button>
    {ready && open && <aside role="dialog" aria-labelledby="harin-analytics-title" style={{ position: 'fixed', zIndex: 1001, left: 16, right: 16, bottom: 16, maxWidth: 580, maxHeight: '70vh', overflowY: 'auto', padding: 22, borderRadius: 16, border: '1px solid #d7ddd6', background: '#fffdfa', color: '#333', boxShadow: '0 6px 28px #0002', fontSize: 15, lineHeight: 1.65 }}>
      <h2 id="harin-analytics-title" style={{ margin: '0 0 8px', fontSize: 20 }}>방문 통계 선택</h2>
      <p style={{ margin: '0 0 12px' }}>사이트 개선을 위한 Google Analytics 4 통계는 선택 사항입니다. 동의 전에는 Google 통계 태그를 불러오거나 통계 데이터를 보내지 않습니다. 거부해도 모든 수업 안내와 문의 기능을 이용할 수 있습니다.</p>
      <p style={{ margin: '0 0 12px' }}>동의 시 방문 정보와 쿠키 식별자가 Google LLC의 해외 처리 시설로 전송됩니다. 광고 추적은 사용하지 않으며 문의 양식의 이름·연락처·내용은 GA4로 보내지 않습니다. <Link href="/privacy#analytics" style={{ color: 'inherit', textDecoration: 'underline' }}>처리 항목·국외 이전·보관기간 자세히 보기</Link></p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" onClick={() => choose('rejected')} style={{ flex: 1, minWidth: 150, border: '1px solid #4b5c51', borderRadius: 8, background: '#fffdfa', color: '#35423a', padding: '11px 16px', font: 'inherit', cursor: 'pointer' }}>통계 거부·동의 철회</button>
        <button type="button" onClick={() => choose('accepted')} style={{ flex: 1, minWidth: 150, border: '1px solid #4b5c51', borderRadius: 8, background: '#4b5c51', color: '#fff', padding: '11px 16px', font: 'inherit', cursor: 'pointer' }}>통계 수집에 동의</button>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 13 }}>선택은 이 브라우저에 180일간 저장되며, 하단의 ‘통계 설정’에서 언제든 변경할 수 있습니다.</p>
      <button type="button" onClick={() => setOpen(false)} style={{ marginTop: 10, border: 0, background: 'transparent', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>{choice ? '현재 선택 유지하고 닫기' : '통계 수집 없이 닫기'}</button>
    </aside>}
  </>;
}
