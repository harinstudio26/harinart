"use client";
import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { HarinUser } from "@/lib/harin/types";
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
 const response = await fetch('/api/harin' + path, { ...init, credentials:'same-origin', cache:'no-store', headers:{ ...(init?.body instanceof FormData ? {} : {'Content-Type':'application/json'}), ...init?.headers } });
 const result = await response.json().catch(() => ({error:'서버 응답을 읽을 수 없습니다.'}));
 if (!response.ok || result.error) throw new Error(result.error || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
 return result.data as T;
}
export const dateText = (value: string) => new Date(value).toLocaleDateString('ko-KR');
export const messageOf = (error: unknown) => error instanceof Error ? error.message : '처리 중 오류가 발생했습니다.';
export const labels: Record<string,string> = {received:'접수',consulting:'상담 중',confirmed:'확정',completed:'완료',cancelled:'취소',answered:'답변 완료',closed:'마감',scheduled:'예정',open:'모집 중',public:'전체 공개',member:'회원',student:'수강생',purchaser:'구매 확인 회원',owner:'작성자·관리자',admin:'관리자',education:'교육 안내',resources:'자료실',gallery:'작품과 활동',story:'이야기',support:'문의와 도움'};
type AuthState = { user:HarinUser|null; configured:boolean; loading:boolean; error:string; reload:()=>Promise<void> };
const AuthContext = createContext<AuthState>({user:null,configured:true,loading:true,error:'',reload:async()=>{}});
export const useHarinAuth = () => useContext(AuthContext);
export function CommunityShell({children}:{children:ReactNode}) {
 const [user,setUser]=useState<HarinUser|null>(null), [configured,setConfigured]=useState(true), [loading,setLoading]=useState(true), [error,setError]=useState('');
 const reload=async()=>{setLoading(true); try{const data=await api<{configured:boolean;user:HarinUser|null}>('/auth');setUser(data.user);setConfigured(data.configured);setError('');}catch(e){setError(messageOf(e));}finally{setLoading(false);}};
 useEffect(()=>{void reload();},[]);
 return <AuthContext.Provider value={{user,configured,loading,error,reload}}><section className="harin-community"><div className="hc-top"><Link className="hc-brand" href="/boards/resources"><small>HARIN CULTURE & ARTS</small><strong>하린문화예술 자료실</strong></Link><nav aria-label="자료실 메뉴"><Link href="/">홈으로</Link><Link href="/boards/resources">자료실</Link><Link href="/account">{user ? user.display_name+' 님' : '관리자 로그인'}</Link>{user?.role==='admin'&&<Link href="/admin">자료 관리</Link>}</nav></div><div className="hc-main">{!configured&&<div className="hc-notice" role="status"><strong>게시판 연결 준비 중입니다.</strong><p>Supabase 연결과 데이터베이스 설정이 필요합니다. 아직 게시글·회원가입·파일 저장을 사용할 수 없습니다. 예시 데이터를 실제 자료처럼 표시하지 않습니다.</p></div>}{error&&<div className="hc-error" role="alert">{error} <button onClick={()=>void reload()}>연결 다시 확인</button></div>}{children}</div></section></AuthContext.Provider>;
}
export function Loading(){return <p className="hc-empty" role="status">자료를 불러오고 있습니다.</p>;}
export function ErrorNotice({error,retry}:{error:string;retry?:()=>void}){return <div className="hc-error" role="alert">{error}{retry&&<button onClick={retry}>다시 시도</button>}</div>;}
export function PageHeading({eyebrow,title,description}:{eyebrow?:string;title:string;description?:string}){return <header className="hc-heading"><p className="hc-eyebrow">{eyebrow||'HARIN LIBRARY'}</p><h1>{title}</h1>{description&&<p>{description}</p>}</header>;}
