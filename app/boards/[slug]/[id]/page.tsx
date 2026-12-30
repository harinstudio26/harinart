import type { Metadata } from 'next';
import { publicBoards, publicPost } from '@/lib/harin/public';
import { PostDetail } from '@/components/harin/detail';
type Props = { params: Promise<{ slug: string; id: string }> };
const keywords = ['청주공예','청주수공예','청주공방','청주 원데이클래스','청주 체험','충북 문화예술교육','기관 출강','하린문화예술'];
async function readablePublicPost(slug: string, id: string) {
  const [post, boards] = await Promise.all([publicPost(id), publicBoards()]);
  const board = boards.find(item => item.slug === slug && item.enabled && item.menu_visible && item.read_access === 'public');
  return post && board && post.board_id === board.id && post.access === 'public' && post.published ? post : null;
}
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug,id} = await params; const post = await readablePublicPost(slug,id);
  if (!post) return {title:'게시글',robots:{index:false,follow:false}};
  const url = 'https://www.harinarts.com/boards/' + slug + '/' + id;
  const description = post.body.slice(0,150);
  return {title:post.title,description,keywords,alternates:{canonical:url},openGraph:{type:'article',url,title:post.title,description,publishedTime:post.created_at,modifiedTime:post.updated_at,siteName:'하린문화예술',locale:'ko_KR'},twitter:{card:'summary',title:post.title,description}};
}
export default async function DetailPage({params}: Props) {
  const {slug,id} = await params; const post = await readablePublicPost(slug,id);
  const schema = post ? {'@context':'https://schema.org','@type':'Article',headline:post.title,description:post.body.slice(0,150),articleBody:post.body.slice(0,20000),datePublished:post.created_at,dateModified:post.updated_at,inLanguage:'ko-KR',mainEntityOfPage:'https://www.harinarts.com/boards/'+slug+'/'+id,author:{'@type':'Person',name:post.author_name},publisher:{'@type':'Organization',name:'하린문화예술',url:'https://www.harinarts.com'},keywords:keywords.join(', ')} : null;
  return <>{schema && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/>}<PostDetail slug={slug} id={id}/></>;
}
