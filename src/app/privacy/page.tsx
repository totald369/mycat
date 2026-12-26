import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { WizardHeader } from "@/components/design/WizardHeader";
import { wizardHeaderOffsetClass } from "@/components/design/wizardLayoutClasses";
import { PrivacyPreferences } from "@/components/privacy/PrivacyPreferences";
import { ClearCalculatorData } from "@/components/privacy/ClearCalculatorData";
import { PRIVACY_VERSION } from "@/lib/privacy";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: "우리냥이맘마의 개인정보 수집, 이용, 보관, 국외 이전, 삭제 및 정보주체 권리 안내",
  alternates: { canonical: "/privacy" },
};

const contact = "meowpeper@gmail.com";

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-3 border-t border-[#e8e4df] pt-5">
      <h2 className="text-lg font-bold text-[#171717]">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="relative mx-auto min-h-dvh max-w-[min(100%,640px)] bg-[#fffcf9] text-[#333]">
      <WizardHeader />
      <article className={`${wizardHeaderOffsetClass} space-y-6 px-5 pb-12 text-sm leading-relaxed`}>
        <header>
          <h1 className="text-2xl font-bold text-[#171717]">개인정보처리방침</h1>
          <p className="mt-2 text-xs text-[#555]">시행일 {PRIVACY_VERSION} (Google 로그인 안내 추가 2026-12-26)</p>
          <p className="mt-4">아보카보즈(이하 운영자)는 우리냥이맘마(meowdiet.com)의 개인정보를 필요한 범위에서 처리하고 이용자의 권리를 보호하기 위해 이 방침을 공개합니다.</p>
        </header>

        <div id="cookie-settings" className="scroll-mt-6">
          <PrivacyPreferences />
        </div>

        <Section title="1. 처리 목적, 항목 및 보유 기간">
          <dl className="space-y-4">
            <div className="rounded-xl bg-white p-4">
              <dt className="font-bold">비회원 계산 서비스</dt>
              <dd className="mt-2">고양이 이름, 나이 또는 생년월일, 성별·중성화 여부, 체중, 품종, 체형·활동량, 사료 및 급여량을 이 브라우저에서 계산·임시 보관합니다. 가입 없이 계산할 수 있으며, 브라우저의 사이트 데이터 삭제나 아래 삭제 기능을 통해 지울 수 있습니다.</dd>
            </div>
            <div className="rounded-xl bg-white p-4">
              <dt className="font-bold">카카오 가입 및 로그인</dt>
              <dd className="mt-2">카카오 서비스 회원번호, 가입 안내 확인 여부·일시·방침 버전을 회원 식별 및 로그인 제공을 위해 처리합니다. 이메일, 전화번호, 실명, 카카오 비밀번호 및 프로필 사진은 카카오에서 수집하지 않습니다. 회원정보는 회원 탈퇴 또는 카카오 연결 해제 시까지 보관합니다.</dd>
            </div>
            <div className="rounded-xl bg-white p-4">
              <dt className="font-bold">Google 가입 및 로그인</dt>
              <dd className="mt-2">Google의 고유 계정 식별자(sub), 가입 안내 확인 여부·일시·방침 버전을 회원 식별과 로그인 제공을 위해 회원 탈퇴 시까지 보관합니다. 인증 과정에서 전달되는 이메일 및 인증 토큰은 인증 처리 후 폐기하며 회원 정보로 저장하지 않습니다. Google 계정 비밀번호와 프로필 사진은 수집하지 않습니다.</dd>
            </div>
            <div className="rounded-xl bg-white p-4">
              <dt className="font-bold">우리냥이 정보 및 급여 기록</dt>
              <dd className="mt-2">회원이 저장하기를 선택한 고양이 기본정보, 체형·활동량, 사료·급여량과 계산 결과, 저장 일시를 회원번호와 연결하여 보관합니다. 저장한 정보를 확인하고 다시 계산할 수 있도록 회원 탈퇴 또는 카카오 연결 해제 시까지 이용합니다.</dd>
            </div>
            <div className="rounded-xl bg-white p-4">
              <dt className="font-bold">로그인 임시 정보 및 세션</dt>
              <dd className="mt-2">소셜 로그인 요청 상태와 가입 확인 대기 정보는 최대 15분, 로그인 세션은 최대 30일 보관합니다. 로그아웃하면 해당 로그인 세션을 종료합니다. 탈퇴 시에는 전체 로그인 세션을 종료하며 재생성 방지용 최소 정보는 최대 15분 후 삭제됩니다.</dd>
            </div>
            <div className="rounded-xl bg-white p-4">
              <dt className="font-bold">접속·보안 및 고객 문의</dt>
              <dd className="mt-2">서비스 운영·장애 대응·보안 목적으로 서버에서 접속 IP, 요청 경로, 시각, 응답 상태 등 기술적 접속 정보가 처리될 수 있습니다. 운영자가 사용하는 Vercel의 일반 Pro 런타임 로그 보존 기간은 1일입니다. 이메일 문의 시 발신 주소와 문의 내용을 처리하며 처리 완료 후 30일 이내 삭제하는 것을 원칙으로 합니다. 법령상 보존이나 분쟁 대응이 필요한 경우 해당 사유 및 기간에 한해 보관합니다.</dd>
            </div>
          </dl>
          <p>회원 가입·정보 저장 및 서비스 제공에 필요한 처리는 개인정보 보호법 제15조제1항제4호에 따른 계약 체결·이행을 목적으로 합니다. 선택적 분석·광고 처리는 이용자의 선택에 따릅니다.</p>
        </Section>

        <Section title="2. 제3자 제공 및 처리 위탁">
          <p>운영자는 회원의 고양이 정보나 급여 기록을 광고주 등에게 제공하거나 판매하지 않습니다. 카카오와 Google은 선택한 계정의 인증을 수행하고 운영자에게 해당 서비스의 고유 회원 식별자를 제공합니다. 법령에 따른 요청이 있는 경우 법적 근거와 필요한 범위에서 제공할 수 있습니다.</p>
          <ul className="list-disc space-y-2 pl-5">
            <li><strong>Vercel Inc.</strong> — 웹 서비스 호스팅, API 실행, 기술적 로그 처리</li>
            <li><strong>Upstash Inc.</strong> — Redis를 통한 회원 정보, 세션, 저장한 급여 기록 및 공유 결과 보관</li>
          </ul>
          <p>운영자는 위탁 업체의 서비스 약관과 개인정보 보호 및 보안 조건을 확인하여 위탁 업무를 관리합니다.</p>
        </Section>

        <Section title="3. 개인정보의 국외 이전" id="international-transfer">
          <p>서비스 제공을 위한 호스팅·저장 기능은 개인정보 보호법 제28조의8제1항제3호에 따른 계약 이행을 위해 필요한 국외 처리위탁·보관에 해당합니다.</p>
          <div className="space-y-4">
            <div className="rounded-xl bg-white p-4">
              <h3 className="font-semibold">Vercel Inc.</h3>
              <p className="mt-2">미국 워싱턴 D.C. 권역(iad1)에서 접속·인증·저장 API 요청 정보를 처리합니다. 서비스 이용 시 암호화된 네트워크로 이전하며, 회원 데이터 요청은 처리에 필요한 동안, 런타임 로그는 일반 Pro 설정에 따른 기간 동안 보유합니다. 문의 <a href="mailto:privacy@vercel.com" className="underline">privacy@vercel.com</a>.</p>
              <a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block underline">Vercel 개인정보 안내</a>
            </div>
            <div className="rounded-xl bg-white p-4">
              <h3 className="font-semibold">Upstash Inc.</h3>
              <p className="mt-2">미국 iad1 리전에서 회원번호, 가입 안내 확인 기록, 로그인 세션, 고양이 정보 및 급여 결과를 보관합니다. 가입·로그인·저장 시 암호화된 서버 간 통신으로 이전하며, 제1항의 기간에 따라 삭제합니다. 연결된 데이터베이스에는 별도 읽기 리전과 일일 백업 옵션을 설정하지 않았습니다. 문의 <a href="mailto:privacy@upstash.com" className="underline">privacy@upstash.com</a>.</p>
              <a href="https://upstash.com/trust/privacy" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block underline">Upstash 개인정보 안내</a>
            </div>
            <div className="rounded-xl bg-white p-4">
              <h3 className="font-semibold">Google LLC · Microsoft Corporation (선택)</h3>
              <p className="mt-2">이용자가 분석 또는 광고를 허용한 경우, 해당 페이지 이용 시 브라우저에서 쿠키 식별자, 접속 환경, 페이지 및 이용 행태 정보가 암호화된 통신을 통해 각 업체의 미국 등 글로벌 처리시설로 전송될 수 있습니다. 업체의 개인정보 문의 창구 및 보관 기준은 제4항과 아래 처리방침에서 확인할 수 있습니다.</p>
              <div className="mt-2 flex flex-wrap gap-3">
                <a href="https://policies.google.com/privacy?hl=ko" target="_blank" rel="noopener noreferrer" className="underline">Google 개인정보처리방침</a>
                <a href="https://www.microsoft.com/ko-KR/privacy/privacystatement" target="_blank" rel="noopener noreferrer" className="underline">Microsoft 개인정보처리방침</a>
              </div>
            </div>
          </div>
          <p>회원정보 국외 처리를 원하지 않을 경우 가입·저장 없이 비회원 계산을 이용하거나 회원 탈퇴를 요청할 수 있습니다. 선택적 분석 및 광고의 국외 이전은 개인정보 및 쿠키 설정에서 거부하거나 철회할 수 있습니다. 제공 거부로 인해 필수 계산 기능이 제한되지는 않습니다.</p>
        </Section>

        <Section title="4. 자동 수집 정보 및 쿠키">
          <ul className="list-disc space-y-3 pl-5">
            <li><strong>필수 저장:</strong> 로그인 상태·소셜 인증 보호를 위한 쿠키와 계산 입력값·개인정보 설정을 보관하는 브라우저 저장소를 사용합니다.</li>
            <li><strong>서비스 분석:</strong> 선택적으로 Google Analytics 4를 이용하여 페이지 방문, 기기·브라우저, 이용 흐름 등의 통계를 확인하고 Microsoft Clarity로 클릭·스크롤·화면 상호작용을 분석합니다. 회원번호 및 계정 데이터를 분석 도구에 전달하지 않으며 개인정보 입력 영역을 마스킹합니다. Google Analytics의 사용자·이벤트 단위 보관은 속성 관리 설정에 따르며 표준 GA4의 사용자·이벤트 단위 보관은 최대 14개월입니다. 집계 보고서는 별도로 유지될 수 있습니다. Clarity 일반 녹화는 30일, 클릭 데이터 및 보관 표시된 세션은 최대 9개월 보관됩니다.</li>
            <li><strong>광고:</strong> 선택적으로 Google AdSense의 콘텐츠 기반 광고 및 광고 측정을 사용합니다. 기기·쿠키 식별자, IP 및 페이지 등의 정보는 Google 및 광고 제공자가 처리할 수 있으며 각 업체의 보유 기준이 적용됩니다. 회원정보 기반의 맞춤형 광고는 사용하지 않습니다. 접속 요청의 국가 정보로 유럽경제지역, 영국, 스위스 및 국가를 확인할 수 없는 경우 광고를 제한하며 해당 국가 정보는 별도로 저장하지 않습니다.</li>
          </ul>
          <p>상단 <a href="#cookie-settings" className="font-semibold underline">개인정보 및 쿠키 설정</a>에서 분석·광고를 각각 허용 또는 철회할 수 있습니다. 브라우저 설정에서도 사이트 쿠키와 저장소를 삭제할 수 있습니다. 필수 쿠키 차단 시 로그인 또는 입력값 유지 기능은 제한될 수 있습니다.</p>
        </Section>

        <Section title="5. 파기 및 안전성 확보 조치">
          <p>보유 기간이 끝나거나 처리 목적이 달성되면 개인정보를 지체 없이 삭제합니다. 회원 탈퇴 및 카카오 연결 해제 요청이 확인되면 저장된 회원정보, 급여 결과 및 활성 세션을 Redis에서 삭제하고 인증 쿠키를 만료시킵니다. 카카오에서 직접 연결을 해제한 경우에도 연결 해제 알림을 통해 삭제를 처리합니다. Google 회원은 서비스에서 탈퇴하면 우리냥이맘마의 회원 데이터와 세션이 삭제되며, Google 계정의 서비스 연결은 Google 계정 설정에서 관리할 수 있습니다.</p>
          <p>전자적 정보는 복구할 수 없도록 삭제하며 법령에 따라 보존해야 하는 경우에는 해당 목적에 한하여 별도로 관리합니다. 제공업체의 기술적 백업 또는 보안 복구 사본은 해당 업체의 삭제 일정에 따라 사용을 제한하고 파기합니다.</p>
          <p>운영자는 HTTPS, 서버 전용 인증키, 로그인 요청 검증, 보안 쿠키, 계정별 접근 통제, 비공개 응답 캐시 금지 등의 조치를 적용하고 운영 접근 권한을 제한합니다.</p>
        </Section>

        <Section title="6. 이용자의 권리 및 행사 방법">
          <p>이용자 또는 적법한 대리인은 개인정보 열람, 정정, 삭제, 처리정지, 동의 철회 등을 요청할 수 있습니다. 회원은 <a href="/my-cat" className="underline">내 고양이</a>에서 저장된 정보를 확인하고 다시 계산하여 수정할 수 있으며 회원 탈퇴 및 카카오 연결 해제를 요청할 수 있습니다.</p>
          <p>그 외 권리 행사와 문의는 <a href={`mailto:${contact}`} className="underline">{contact}</a>로 접수해 주세요. 필요한 최소한의 본인 확인을 거쳐 지체 없이 처리하고 결과를 안내합니다. 만 14세 미만은 간편가입을 제공하지 않으며 비회원 계산은 이용할 수 있습니다.</p>
          <ClearCalculatorData />
        </Section>

        <Section title="7. 공유 링크">
          <p>이용자가 공유를 선택하면 권장·급여 칼로리, 섭취 구분과 계산 상태 등 결과 수치만 공유 링크에 저장됩니다. 소셜 계정 식별자, 고양이 이름, 품종, 사료명은 링크에 포함되지 않습니다. 링크를 받은 누구나 결과를 확인할 수 있으며 공유 결과는 회원 계정과 별개로 보관됩니다. 링크 삭제가 필요한 경우 링크 주소를 포함하여 개인정보 문의 창구에 요청할 수 있습니다.</p>
        </Section>

        <Section title="8. 개인정보 보호 담당 및 권리 침해 구제">
          <div className="rounded-xl bg-white p-4">
            <p className="font-semibold">아보카보즈 개인정보 보호 담당</p>
            <p className="mt-2">이메일 <a href={`mailto:${contact}`} className="font-semibold underline">{contact}</a></p>
          </div>
          <p>개인정보 침해 상담이나 분쟁 조정은 아래 기관을 이용할 수 있습니다.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><a href="https://privacy.kisa.or.kr" target="_blank" rel="noopener noreferrer" className="underline">개인정보침해 신고센터</a> · 국번 없이 118</li>
            <li><a href="https://www.kopico.go.kr" target="_blank" rel="noopener noreferrer" className="underline">개인정보 분쟁조정위원회</a> · 1833-6972</li>
          </ul>
        </Section>

        <Section title="9. 처리방침의 변경">
          <p>서비스나 관련 법령이 변경되어 방침을 수정할 경우 이 페이지의 시행일을 갱신하고 변경 내용을 공개합니다. 별도 동의가 필요한 변경은 적용 전에 이용자에게 안내합니다.</p>
        </Section>
        <Link href="/" className="block text-center font-semibold text-[#6f4425] underline">우리냥이맘마 홈으로</Link>
      </article>
    </main>
  );
}
