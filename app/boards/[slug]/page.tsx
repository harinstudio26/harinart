import type {Metadata} from 'next';
import {publicBoards} from '@/lib/harin/public';
import {BoardList} from '@/components/harin/boards';
type Props={params:Promise<{slug:string}>;searchParams:Promise<{[key:string]:string|string[]|undefined}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{const {slug}=await params;const board=(await publicBoards()).find(item=>item.slug===slug&&item.enabled&&item.menu_visible&&item.read_access==='public');if(!board)return {title:'회원 게시판',robots:{index:false,follow:false}};return {title:board.title+'',description:board.description,alternates:{canonical:'/boards/'+board.slug}};}
export default async function BoardPage({params,searchParams}:Props){const [{slug},query]=await Promise.all([params,searchParams]);const value=Array.isArray(query.area)?query.area[0]:query.area;const area=slug==='resources'&&value&&['craft','culture','ai'].includes(value)?value:undefined;return <BoardList slug={slug} area={area}/>;}
