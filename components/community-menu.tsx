'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Board } from '../lib/harin/types';
const groups = [ ['education','교육 프로그램'], ['resources','교육자료실'], ['gallery','갤러리'], ['story','하린 이야기'], ['support','고객센터'] ];
export function CommunityMenu() {
  const pathname = usePathname();
  const [boards, setBoards] = useState<Board[]>([]);
  useEffect(() => { const controller = new AbortController(); fetch('/api/harin/boards', { signal: controller.signal, cache: 'no-store' }).then(r => r.json()).then(v => { if (Array.isArray(v.data)) setBoards(v.data.filter((b: Board) => b.enabled && b.menu_visible)); }).catch(() => undefined); return () => controller.abort(); }, [pathname]);
  return <nav className="harin-menu" aria-label="게시판 및 회원 메뉴"><div className="harin-menu-inner"><Link href="/boards" className="harin-menu-home">게시판·자료실</Link>{groups.map(([key,label]) => {
    const items = boards.filter(b => b.nav_group === key); if (!items.length) return null;
    return <details key={key}><summary>{label}</summary><div>{items.map(b => <Link key={b.id} href={`/boards/${b.slug}`}>{b.title}</Link>)}{key === 'resources' && <><Link href="/boards/resources?area=craft">공예 자료</Link><Link href="/boards/resources?area=culture">문화예술 자료</Link><Link href="/boards/resources?area=ai">AI교육 자료</Link></>}</div></details>;
  })}<Link href="/account" className="harin-menu-account">로그인·내 계정</Link></div></nav>;
}
