import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
export const metadata:Metadata={title:'자료실',description:'하린문화예술 수업 자료실.',alternates:{canonical:'/boards/resources'}};
export default function BoardsPage(){redirect('/boards/resources');}
