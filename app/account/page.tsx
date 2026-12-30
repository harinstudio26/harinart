import type {Metadata} from 'next';
import {Account} from '@/components/harin/account';
export const metadata:Metadata={title:'로그인 · 회원가입 | 하린문화예술',robots:{index:false,follow:false}};
export default function AccountPage(){return <Account/>;}
