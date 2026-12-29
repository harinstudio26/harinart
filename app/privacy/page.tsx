import Link from 'next/link';
import { Breadcrumbs } from '../breadcrumbs';
import { pageMetadata } from '../seo';

export const metadata = pageMetadata('/privacy', '개인정보 처리방침', '하린문화예술의 문의 정보 처리, Google Analytics 4 선택 동의, 쿠키, 국외 이전 및 이용자의 권리 안내입니다.');

export default function PrivacyPage() {
  return <>
    <Breadcrumbs items={[{ name: '개인정보 처리방침', path: '/privacy' }]} />
    <section className="page-hero">
      <p className="eyebrow">PRIVACY & ANALYTICS</p>
      <h1>개인정보 처리방침</h1>
      <p className="lead">하린문화예술 홈페이지의 문의 정보와 선택형 방문 통계 처리 안내입니다.</p>
    </section>
    <article style={{ maxWidth: 880, margin: '0 auto', padding: '48px 24px 90px', lineHeight: 1.9, overflowWrap: 'anywhere' }}>
      <p>시행일: 2026년 12월 30일 · 운영자: 하린문화예술</p>
      <section style={{ marginTop: 32 }}>
        <h2>1. 문의 상담을 위한 정보</h2>
        <p>수강·체험, 출강, 작품, 교육 및 협업 문의에 답변하기 위해 문의 양식에서 정보를 받습니다. 필수 항목은 이름, 연락처, 문의 유형, 문의 내용, 개인정보 수집·이용 동의 여부입니다. 이메일, 관심 프로그램·작품, 희망 일정, 예상 인원은 선택 항목입니다. 문의 내용에 주민등록번호, 결제정보, 건강정보 등 상담에 불필요한 민감한 정보는 적지 말아 주세요.</p>
        <p>입력 정보는 문의 접수, 상담 연락, 일정·구성 협의를 위해 이용하며 방문자에게 공개하지 않습니다. 문의 처리에는 Google Sheets 및 Apps Script를 이용하고, 홈페이지 제공에는 Vercel을 이용합니다. 서비스 제공 과정에서 접수 시각, 접속 기록과 오류·보안 기록이 처리될 수 있습니다. 문의 서버는 남용 방지를 위한 접속 주소 기반의 가명 처리 값도 이용합니다.</p>
        <p>문의 정보는 상담 목적을 달성하여 더 이상 필요하지 않으면 지체 없이 파기합니다. 법령에 따라 보관할 의무가 있는 거래 기록은 해당 법령에 따른 기간 동안 다른 목적에 이용하지 않고 보관합니다. 전자파일은 복구가 어렵도록 삭제하고 출력물은 파쇄하는 방식으로 파기합니다.</p>
        <p>문의 정보 수집·이용 동의를 거부할 수 있으나, 이 경우 홈페이지 양식을 통한 문의 접수는 이용하기 어렵습니다. 선택 항목을 입력하지 않아도 문의할 수 있습니다. 만 14세 미만 이용자의 문의는 보호자를 통해 진행해 주세요.</p>
      </section>
      <section id="analytics" style={{ marginTop: 32, scrollMarginTop: 100 }}>
        <h2>2. 선택형 Google Analytics 4 방문 통계</h2>
        <p>웹사이트 이용 현황을 파악하고 안내 콘텐츠를 개선하기 위해 무료 Google Analytics 4(GA4)를 사용합니다. 통계 수집은 선택 사항이며, 동의하기 전에는 Google 통계 태그를 불러오거나 통계 데이터를 전송하지 않습니다. 거부하더라도 홈페이지 열람과 문의 기능을 이용할 수 있습니다.</p>
        <ul>
          <li>처리 항목: 쿠키 기반의 브라우저 식별자, 방문 시각, 방문 페이지 경로·제목, 유입 사이트의 도메인, 브라우저·기기·언어 및 대략적인 지역 등 기본 방문 정보입니다. Google과 통신하는 과정에서 접속 IP 주소가 사용되며, GA4는 개별 IP 주소를 기록하거나 저장하지 않습니다.</li>
          <li>보내지 않는 항목: 문의 양식의 이름·연락처·이메일·문의 내용, 사용자 ID 및 별도의 개인정보 매개변수는 GA4에 보내지 않습니다. 문의·개인정보 페이지는 통계 측정에서 제외하고, 전송하는 페이지 주소와 유입 주소에서는 쿼리 문자열과 해시를 제거합니다.</li>
          <li>최소 수집 설정: 광고 개인 최적화와 Google 신호 데이터를 사용하지 않고, 향상된 측정(양식 상호작용·검색어·스크롤·외부 링크 클릭 등의 자동 수집)을 끕니다. 추가 목적의 계정 데이터 공유도 사용하지 않습니다.</li>
          <li>보관: GA4 사용자·이벤트 수준 데이터 보관기간은 2개월로 설정하며, 새 활동에 따른 보관기간 자동 연장을 끕니다. 이 설정이 적용되지 않는 합산 통계 보고서는 더 오래 남을 수 있습니다.</li>
          <li>브라우저 저장: 통계 쿠키(_ga 및 _ga_로 시작하는 쿠키)는 최대 180일로 설정합니다. 동의·거부 선택은 로컬 저장소에 180일 동안 보관합니다. 브라우저에서 쿠키·사이트 데이터를 지우면 선택 기록이 없어져 다시 안내됩니다.</li>
        </ul>
        <h3>국외 처리 안내</h3>
        <p>통계 수집에 동의하면 Google LLC가 제공하는 GA4로 방문 정보가 전송되어 미국 등 Google의 서비스 처리 시설 소재국에서 처리될 수 있습니다. 전송 시점은 동의 후 측정 이벤트 발생 시이며 HTTPS 통신으로 전송됩니다. 목적은 방문 통계 처리이고 보관은 위 설정 및 Google의 처리 정책에 따릅니다. Google의 개인정보 관련 연락 방법과 데이터 처리 장소·하위처리업체 정보는 아래 공식 안내에서 확인할 수 있습니다.</p>
        <p><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google 개인정보처리방침·연락 방법</a> · <a href="https://business.safety.google/adsprocessorterms/" target="_blank" rel="noopener noreferrer">Google 데이터 처리 약관</a> · <a href="https://business.safety.google/adssubprocessors/" target="_blank" rel="noopener noreferrer">Google 처리업체·소재국 안내</a></p>
        <p>국외 통계 처리를 원하지 않으면 ‘통계 거부·동의 철회’를 선택해 주세요. 홈페이지 기능에는 불이익이 없습니다. 하단의 ‘통계 설정’에서 언제든 변경하거나 동의를 철회할 수 있습니다. 철회하면 이후 통계 전송을 중지하고 이 사이트에서 접근할 수 있는 GA 쿠키를 삭제합니다. 철회 전에 적법하게 처리된 정보와 이미 작성된 합산 통계까지 자동 삭제되는 것은 아닙니다. 추가적인 처리 제한은 <a href="https://tools.google.com/dlpage/gaoptout?hl=ko" target="_blank" rel="noopener noreferrer">Google 애널리틱스 차단 브라우저 부가기능</a>을 참고할 수 있습니다.</p>
      </section>
      <section style={{ marginTop: 32 }}>
        <h2>3. 처리 서비스와 정보 보호</h2>
        <p>문의 저장·처리에는 Google Sheets/Apps Script, 사이트 호스팅에는 Vercel, 선택형 방문 통계에는 Google Analytics를 사용합니다. 이들 서비스는 해외 시설에서 데이터를 처리할 수 있습니다. 문의 정보와 접속 기록은 각 서비스 제공 및 보안 운영에 필요한 범위에서 처리됩니다. 문의 정보는 광고 목적으로 GA4에 결합하지 않습니다.</p>
        <p>운영자는 관리자 접근 권한을 제한하고 보안 연결을 사용하며, 문의 정보가 공개되지 않도록 관리합니다. 외부 스마트스토어·블로그 등으로 이동하면 해당 외부 서비스의 개인정보 처리방침이 적용됩니다.</p>
      </section>
      <section style={{ marginTop: 32 }}>
        <h2>4. 이용자의 권리 및 문의</h2>
        <p>본인 또는 적법한 대리인은 개인정보 열람·정정·삭제·처리정지 및 동의 철회를 요청할 수 있습니다. 권리 보호를 위해 필요한 범위에서 본인 확인을 거칠 수 있으며, 관계 법령에 따라 요청의 일부가 제한될 수 있습니다.</p>
        <p>개인정보 보호 담당: 하린문화예술 운영자<br />문의: <a href="mailto:harin.studio26@gmail.com">harin.studio26@gmail.com</a><br />문의할 때 주민등록번호 등 불필요한 민감정보를 보내지 말아 주세요.</p>
        <p>침해 신고와 상담은 개인정보침해 신고센터(국번 없이 118) 또는 개인정보분쟁조정위원회(1833-6972)를 이용할 수 있습니다. 처리방침이 변경되면 이 페이지의 시행일과 내용을 갱신합니다.</p>
      </section>
      <p style={{ marginTop: 32 }}><Link href="/">홈으로 돌아가기</Link> · <Link href="/contact">문의·예약</Link></p>
    </article>
  </>;
}
