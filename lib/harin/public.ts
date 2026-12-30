import 'server-only';
import { configuration, db, query } from './db';
import type { Board, Post } from './types';
// These helpers NEVER read request cookies. Their output is safe for search engines.
export async function publicBoards(): Promise<Board[]> {
  if (!configuration()) return [];
  try {
    return (await db<Board[]>('harin_boards', undefined, { query: query({ select: '*', enabled: 'eq.true', menu_visible: 'eq.true', read_access: 'eq.public', order: 'sort_order.asc,title.asc' }) })).data.filter(b => !['application','inquiry'].includes(b.kind));
  } catch { return []; }
}
export async function publicPosts(): Promise<Post[]> {
  if (!configuration()) return [];
  const allowed = await publicBoards(); if (!allowed.length) return [];
  const rows: Post[] = [];
  try {
    // Supabase defaults to 1,000 rows; fetch in bounded pages rather than silently omitting later public posts.
    for (let offset = 0; offset < 40000; offset += 500) {
      const batch = (await db<Post[]>('harin_posts', undefined, { query: query({ select: '*', published: 'eq.true', access: 'eq.public', board_id: `in.(${allowed.map(b => b.id).join(',')})`, order: 'created_at.desc,id.asc', limit: '500', offset: String(offset) }) })).data;
      rows.push(...batch); if (batch.length < 500) break;
    }
    return rows;
  } catch { return []; }
}
export async function publicPost(id: string): Promise<Post | null> {
  if (!configuration() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const row = (await db<Post[]>('harin_posts', undefined, { query: query({ select: '*', id: `eq.${id}`, published: 'eq.true', access: 'eq.public', limit: '1' }) })).data[0];
    if (!row) return null;
    const allowed = await publicBoards(); return allowed.some(b => b.id === row.board_id) ? row : null;
  } catch { return null; }
}
