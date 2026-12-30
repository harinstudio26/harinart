import type {Metadata} from 'next';
import {publicBoards,publicPost} from '@/lib/harin/public';
import {PostDetail} from '@/components/harin/detail';
type Props={params:Promise<{slug:string;id:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{const {slug,id}=await params;const [post,boards]=await Promise.all([publicPost(id),publicBoards()]);const board=boards.find(item=>item.slug===slug&&item.enabled&&item.menu_visible&&item.read_access==='public');if(!post||!board||post.board_id!==board.id||post.access!=='public'||!post.published)return {title:'게시글 | 하린문화예술',robots:{index:false,follow:false}};return {title:post.title+' | 하린문화예술',description:post.body.slice(0,150)};}
export default async function DetailPage({params}:Props){const {slug,id}=await params;return <PostDetail slug={slug} id={id}/>;}
