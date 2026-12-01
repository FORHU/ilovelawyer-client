// Publish the same approved disclosure in the privacy notice and in the consent form.
export const transferVersion = "kr-ai-transfer-2026-12-v1";
export const transferDisclosure =
  process.env.NEXT_PUBLIC_KR_AI_TRANSFER_DISCLOSURE_KO?.trim();
export const transferPublished =
  process.env.NEXT_PUBLIC_KR_AI_TRANSFER_VERSION === transferVersion &&
  !!transferDisclosure;
export const sensitiveText =
  "사상·신념, 노동조합·정당 가입·탈퇴, 정치적 견해, 건강, 성생활, 유전정보, 범죄경력, 개인을 식별하기 위한 생체정보, 인종·민족에 관한 정보가 포함될 수 있습니다. 사건에 관한 질문과 서류를 분석하는 데 사용합니다. 주민등록번호를 입력하거나 올리지 마세요. 거부하거나 철회해도 사건 생성, 서류 업로드 및 변호사 요청은 이용할 수 있습니다.";
