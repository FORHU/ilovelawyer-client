import type { KrAiTransferNotice } from "@/lib/consent/kr-ai";
import type { Lang } from "@/lib/i18n/translate";
import type { LegalSection } from "./copy";
import type { PrivacyNotice } from "./privacy";

// Each topic has both translations. This interim information has no effective policy version.
const topics: Record<Lang, LegalSection>[] = [
  {
    ko: { title: "적용 범위", blocks: [
      "한국 ilovelawyer에서 계정을 만들고, 사건을 정리하고, 변호사에게 상담을 요청하거나 고객지원에 문의하는 의뢰인을 위한 안내입니다. 운영 법인과 개인정보 담당 부서의 공식 연락처는 아직 확정되지 않았습니다.",
    ] },
    en: { title: "Who this information is for", blocks: [
      "This information is for clients who open an account, organise a case, request a lawyer consultation or contact support on the Korean service. The operator’s registered details and official privacy contact have yet to be confirmed.",
    ] },
  },
  {
    ko: { title: "처리하는 정보와 이용 목적", blocks: [
      "계정 개설, 인증과 보안에는 이름, 이메일 주소, 비밀번호 인증 정보 또는 로그인 제공자의 식별자, 로그인 기록, 언어와 동의 기록을 사용합니다. 서비스 보호와 장애 대응에는 접근 시각, IP 주소, 브라우저 정보와 오류 진단 정보를 사용합니다.",
      "사건을 정리할 때 입력한 경위와 메모, 당사자의 이름과 역할, 일정, 질문과 답변, 첨부 파일 및 추출된 텍스트를 처리합니다. 음성 기능은 녹음, 변환된 텍스트 및 답변 음성을 처리할 수 있습니다.",
      "선택한 이메일 가져오기 기능은 메일과 첨부물을 처리합니다. AI 메일 추천에는 발신자, 제목과 미리보기가 쓰일 수 있습니다. 지원 문의에는 메시지와 첨부물이, 유료 플랫폼 기능이 제공될 때에는 결제 및 환불 처리에 거래 식별자, 금액과 상태가 쓰입니다.",
      "서비스 제공에 필요한 처리, 별도로 동의하는 기능, 법령에 따라 보존하는 기록은 구분됩니다. 각 목적에 적용되는 법적 근거와 보존 의무는 최종 방침에서 안내할 예정입니다.",
    ] },
    en: { title: "Information we use and why", blocks: [
      "For accounts, authentication and security, we use your name, email address, password credentials or sign-in provider identifier, login records, language and consent records. Access times, IP addresses, browser information and error diagnostics help protect the service and investigate incidents.",
      "Preparing a case involves the account of events and notes you enter, parties’ names and roles, dates, questions and answers, attachments and extracted text. Voice features may process recordings, transcripts and spoken replies.",
      "Optional email import processes the messages and attachments you select. AI email suggestions may use senders, subjects and previews. Support uses messages and attachments. Where paid platform features are offered, transaction identifiers, amounts and status support payments and refunds.",
      "Providing a service you request, using a feature you separately consent to and keeping records required by law are distinct purposes. The final notice will identify the applicable grounds and recordkeeping duties for each.",
    ] },
  },
  {
    ko: { title: "민감정보와 AI 이용 선택", blocks: [
      "사건 자료에 건강, 성생활, 범죄경력 등 민감정보가 포함될 수 있습니다. 주민등록번호와 불필요한 제3자 정보는 입력하지 말고, 문서를 올리기 전에 가려 주세요.",
      "의뢰인 AI 기능을 이용하려면 민감정보 처리에 별도로 동의해야 합니다. 동의하지 않거나 나중에 철회하면 해당 기능을 이용할 수 없습니다. 이와 별개로 계정 설정에서 AI 처리를 끌 수 있으며, 이 경우에도 해당 AI 기능을 이용할 수 없습니다.",
    ] },
    en: { title: "Sensitive information and AI choices", blocks: [
      "Case materials may contain sensitive information such as health information, sexual-life information or criminal records. Leave out resident registration numbers and unnecessary information about others, and redact these details before uploading documents.",
      "Client AI features require your separate consent to process sensitive information. If you do not give that consent, or later withdraw it, the affected features are unavailable. You can also turn off AI processing in account settings, which disables those AI features.",
    ] },
  },
  {
    ko: { title: "선택한 변호사에게 제공되는 정보", blocks: [
      "새 상담 요청에서는 변호사 한 명을 선택합니다. 처음에는 상담 분야와 일반적인 상담 요청만 전달됩니다. 변호사가 이해충돌 확인을 시작하면 의뢰인과 사건 당사자의 이름을 볼 수 있습니다. 변호사가 이해충돌이 없음을 확인하고 요청을 승인하면 사건 자료, 첨부 서류와 기존 상담 대화를 볼 수 있으며, 변호사용 사건 사본이 생성됩니다.",
      "정보 제공에 동의하지 않으면 요청은 전송되지 않습니다. 승인 전에는 요청을 철회할 수 있습니다. 승인 후 상담을 종료해도 변호사의 업무 공간에 이미 전달된 사본은 남습니다. 사본의 보유기간은 아직 확인되지 않았습니다. 기존 요청 및 별도 초대에는 해당 요청에서 안내한 내용이 적용됩니다.",
    ] },
    en: { title: "What your chosen lawyer sees", blocks: [
      "For a new consultation, you choose one lawyer. At first they receive only the consultation area and a general request. When they start a conflict check, they can see your name and the names of the parties. Once they confirm there is no conflict and approve the request, they can see the case materials, attachments and previous consultation conversation. A working copy is created for the lawyer.",
      "If you decline sharing, the request is not sent. You can withdraw before approval. Ending the consultation after approval leaves the copy already shared in the lawyer’s workspace. Its retention period has yet to be confirmed. Older requests and separate invitations follow the disclosures shown for those requests.",
    ] },
  },
  {
    ko: { title: "서비스 제공업체와 국외 이전", blocks: [
      "한국 서비스의 운영 환경과 백업에는 AWS를, 파일 저장에는 Amazon S3를 사용할 계획입니다. 한국용 AI 모델 제공자로는 OpenAI를 선정했습니다. 사용하는 기능에 따라 질문, 관련 대화나 사건 정보, 문서 발췌문이 모델 처리에 쓰일 수 있습니다.",
      "선택 기능에는 로그인, 메일 가져오기·발송, 보안 확인, 법령 검색, 문서·음성 처리 또는 결제 서비스가 관여할 수 있습니다. 실제 수취인, 처리·백업 국가, 이전 항목·시기·방법·목적, 수취인의 보유기간 및 적용되는 동의·거부 절차는 아직 확정되지 않았습니다.",
    ] },
    en: { title: "Service providers and overseas transfers", blocks: [
      "AWS is planned for Korean production infrastructure and backups, with Amazon S3 for files. OpenAI is the selected AI model provider. Depending on the feature you use, model processing may use your question, relevant conversation or case information, or document excerpts.",
      "Optional features may involve sign-in, email import or delivery, security checks, legal-source search, document or voice processing, or payments. The recipients, processing and backup countries, data transferred, timing, method, purposes, recipient retention and applicable consent or refusal procedures have yet to be confirmed.",
    ] },
  },
  {
    ko: { title: "보유기간과 삭제", blocks: [
      "계정과 사건 기록은 이용자가 요청한 기능을 제공하는 데 사용됩니다. 처리 목적이 끝난 기록은 적용되는 보존 의무를 확인한 뒤 파기 대상이 됩니다. 운영 서비스에서 사건을 삭제하는 시점과 복구 가능한 백업 사본의 소멸 시점은 다를 수 있습니다.",
      "제품 방침으로 정한 사건 삭제 취소 기간은 30일입니다. 한국 운영 환경에서의 제공 여부는 아직 확인되지 않았습니다. 민감한 내용을 제거한 API 애플리케이션 로그에는 14일 상한을 정했으며, 운영 서버의 수집기와 기존 사본에 적용됐는지는 확인 중입니다.",
      "이 기간들은 백업이나 이전 S3 객체 버전의 만료기간 또는 OpenAI 측 보유기간을 뜻하지 않습니다. 지원·거래·보안 기록의 보유기간도 별도로 확인 중입니다.",
    ] },
    en: { title: "Retention and deletion", blocks: [
      "Account and case records support the features you request. When the purpose ends, records are due for destruction after applicable preservation duties have been checked. Deleting a case from the live service and expiring recoverable backups may happen at different times.",
      "The product specifies a 30-day period to undo a case deletion request. Availability in Korean production has yet to be verified. The chosen maximum for redacted API application logs is 14 days. Its application to hosted collectors and older copies remains unverified.",
      "These periods do not establish when backups or earlier S3 object versions expire, or how long OpenAI retains records. Retention for support, transaction and security records also remains to be confirmed separately.",
    ] },
  },
  {
    ko: { title: "쿠키, 브라우저 저장소와 안전조치", blocks: [
      "Google 로그인 버튼이나 Gmail 연결 버튼이 표시되는 화면에서는 해당 기능을 제공하기 위해 Google의 로그인 스크립트를 불러옵니다. 이 버튼이 없는 페이지에서는 해당 스크립트를 불러오지 않습니다.",
      "로그인과 인증에는 쿠키를 사용합니다. 언어 선택 쿠키는 최대 1년 동안 저장되며 화면 테마 등 일부 설정은 브라우저 저장소에 보관됩니다. 브라우저에서 쿠키를 삭제하거나 차단하면 로그인 상태 또는 언어 선택이 유지되지 않을 수 있습니다. 계정 인증과 사건별 접근 권한으로 자료에 대한 접근을 제한합니다.",
    ] },
    en: { title: "Cookies, browser storage and safeguards", blocks: [
      "Pages showing the Google sign-in or Gmail connect button load Google’s sign-in script to provide that feature. Pages without either button do not load that script.",
      "Cookies support sign-in and authentication. The language preference cookie lasts up to one year. Some settings, such as the display theme, use browser storage. If you delete or block cookies, the service may lose your session or language choice. Account authentication and case-specific permissions restrict access to materials.",
    ] },
  },
  {
    ko: { title: "이용자의 권리와 고충 처리", blocks: [
      "이용자 또는 적법한 대리인은 열람, 정정·삭제, 처리정지 또는 동의 철회를 요청할 수 있습니다. 계정 설정에서 제공되는 동의 항목을 변경할 수 있습니다. 요청 처리에는 본인 또는 대리권 확인이 필요할 수 있습니다. 법에 따라 제한될 때에는 그 이유를 안내합니다. 공식 개인정보 담당 연락처는 확정되는 대로 안내합니다.",
      "개인정보보호위원회는 개인정보 보호를 담당합니다. 피해 상담과 신고는 개인정보침해신고센터에서, 분쟁 조정은 개인정보분쟁조정위원회에서 안내받을 수 있습니다.",
    ] },
    en: { title: "Your rights and complaints", blocks: [
      "You or an authorised representative may request access, correction, deletion, restriction of processing or withdrawal of consent. You can change supported consent choices in account settings. A request may require verification of identity or authority. If a legal restriction applies, we will explain why. The official privacy contact will be provided once confirmed.",
      "Korea’s Personal Information Protection Commission oversees privacy protection. The Personal Information Infringement Report Center handles reports and advice. The Personal Information Dispute Mediation Committee handles mediation requests.",
    ] },
  },
  {
    ko: { title: "최종 방침과 변경 안내", blocks: [
      "이 안내는 한국 의뢰인을 위한 임시 안내이며 시행일은 정해지지 않았습니다. 최종 방침에는 시행일과 변경 사항을 표시하고, 추가 동의가 필요한 경우 별도로 안내할 예정입니다.",
    ] },
    en: { title: "Final notice and changes", blocks: [
      "This interim information for Korean clients has no effective date. The final notice will identify its effective date and changes. Any change requiring additional consent will be presented separately.",
    ] },
  },
];

const copy = {
  ko: { title: "개인정보처리방침", description: "한국 의뢰인을 위한 개인정보 처리 임시 안내입니다.", updated: "임시 안내 · 최종 방침 준비 중 · 시행일 미정" },
  en: { title: "Privacy Policy", description: "Interim privacy information for clients of the Korean service.", updated: "Interim information · Final notice in preparation · No effective date" },
};

export function koreanPrivacyInformation(lang: Lang, notice?: KrAiTransferNotice | null): PrivacyNotice {
  const sections = topics.map((topic) => topic[lang]);
  if (notice) {
    const title = lang === "ko" ? "서비스 제공업체와 국외 이전" : "Service providers and overseas transfers";
    const index = sections.findIndex((section) => section.title === title);
    if (index >= 0) sections[index] = { ...sections[index], blocks: [lang === "ko" ? notice.ko : notice.en, ...sections[index].blocks] };
  }
  return { ...copy[lang], version: "preparing", sections };
}
