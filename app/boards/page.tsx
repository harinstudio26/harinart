import type {Metadata} from 'next';
import {BoardHub} from '@/components/harin/boards';
export const metadata:Metadata={title:'배움과 나눔 게시판',description:'하린문화예술 교육 소식, 자료실, 활동과 작품, 단체 출강 신청 및 문의.',alternates:{canonical:'/boards'}};
export default function BoardsPage(){return <BoardHub/>;}
