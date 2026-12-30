import { articles } from './articles';
export type BlogPost = { category: string; title: string; excerpt: string; status: string; href?: string; image?: string; imageAlt?: string; imageWidth?: number; imageHeight?: number; aiImage?: boolean };

export const posts: BlogPost[]=[
  ...articles.map(article => ({ category: article.category, title: article.title, excerpt: article.description, status: article.kind === 'archive' ? `작품·활동 기록 · 원문 ${article.originalDate?.replaceAll('-', '.')} · 재구성 ${article.date.replaceAll('-', '.')}` : `입문 가이드 · ${article.date.replaceAll('-', '.')}`, href: `/blog/${article.slug}`, image: article.thumbnail?.src, imageAlt: article.thumbnail?.alt, imageWidth: article.thumbnail?.width, imageHeight: article.thumbnail?.height, aiImage: article.kind !== 'archive' && Boolean(article.thumbnail) })),
  {category:'수공예',title:'원석 헤어핀, 작은 장식에 담은 색과 손작업 이야기',excerpt:'꽃과 원석, 새 모양 자개가 만난 세 가지 헤어핀. 유정아트공방의 작품 사진으로 색 조합과 손작업의 매력을 만나보세요.',status:'작품 기록 · 원문 2018.06.21',href:'/blog/gemstone-hairpins',image:'/images/blog/gemstone-hairpin-1.jpg',imageAlt:'꽃과 원석, 자개로 장식한 수공예 헤어핀 세 작품'},
  {category:'AI 활용',title:'창작과 홍보를 위한 AI 활용',excerpt:'이미지, 블로그, SNS와 강의자료 등 실제 업무에 쓰는 AI 활용법을 다룹니다.',status:'콘텐츠 준비 중'},
];
