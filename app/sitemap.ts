import type { MetadataRoute } from 'next';
import { articles } from './blog/articles';
import { publicBoards, publicPosts } from '../lib/harin/public';
const base = 'https://www.harinarts.com';
export const revalidate = 300;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = ['', 'about', 'craft', 'group-class', 'healing-art', 'ai-class', 'shop', 'gallery', 'blog', 'blog/gemstone-hairpins', 'contact', 'privacy'].map(path => ({
    url: path ? `${base}/${path}` : base, lastModified: new Date(), changeFrequency: path === 'blog' ? 'weekly' : 'monthly', priority: path === '' ? 1 : path === 'contact' || path === 'shop' ? 0.9 : 0.8,
  }));
  const [boards, posts] = await Promise.all([publicBoards(), publicPosts()]);
  const community: MetadataRoute.Sitemap = [
    ...(boards.length ? [{url: `${base}/boards`, changeFrequency: 'daily' as const, priority: 0.7}] : []),
    ...boards.map(b => ({url: `${base}/boards/${b.slug}`, changeFrequency: 'daily' as const, priority: 0.7})),
    ...posts.flatMap(p => { const b = boards.find(row => row.id === p.board_id); return b ? [{url: `${base}/boards/${b.slug}/${p.id}`, lastModified: new Date(p.updated_at), changeFrequency: 'weekly' as const, priority: 0.6}] : []; }),
  ];
  return [...community, ...pages, ...articles.map(article => ({ url: `${base}/blog/${article.slug}`, lastModified: new Date(`${article.date}T00:00:00+09:00`), changeFrequency: 'monthly' as const, priority: 0.8 }))];
}
