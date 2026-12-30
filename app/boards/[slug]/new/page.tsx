import type {Metadata} from 'next';
import {PostEditor} from '@/components/harin/editor';
export const metadata:Metadata={title:'새 글 작성 | 하린문화예술',robots:{index:false,follow:false}};
export default async function NewPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return <PostEditor slug={slug}/>;}
