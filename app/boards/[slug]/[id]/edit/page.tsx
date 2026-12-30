import type {Metadata} from 'next';
import {PostEditor} from '@/components/harin/editor';
export const metadata:Metadata={title:'글 수정 | 하린문화예술',robots:{index:false,follow:false}};
export default async function EditPage({params}:{params:Promise<{slug:string;id:string}>}){const {slug,id}=await params;return <PostEditor slug={slug} id={id}/>;}
