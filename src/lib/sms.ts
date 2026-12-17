/**
 * SMS 발송 유틸리티
 *
 * 지금은 실제 SMS 발송 서비스(API 키)가 연결되어 있지 않아서, 문자를 실제로 보내지 않고
 * 서버 콘솔에 로그만 남기는 "mock" 모드로 동작합니다. 나중에 알리고(Aligo)/NCP SENS 같은
 * 서비스에 가입해서 API 키를 SMS_API_KEY(및 관련 값) 환경 변수로 넣어주면,
 * 아래 sendSms 함수 내부만 실제 API 호출로 바꾸면 됩니다 (호출하는 쪽 코드는 수정할 필요 없음).
 */
export async function sendSms(phone: string, message: string): Promise<void> {
  if (process.env.SMS_API_KEY) {
    // TODO: 실제 SMS API 연동 지점
    // 예) 알리고(Aligo): https://smartsms.aligo.in/smsapi.html
    // 예) NCP SENS: https://api.ncloud-docs.com/docs/ai-application-service-sens-smsv2
    // 여기에 실제 발송 API를 호출하는 fetch(...) 코드를 추가하세요.
    console.log(`[SMS] (실제 발송 대상 - API 연동 필요) to ${phone}: ${message}`);
    return;
  }
  // API 키가 없는 개발/테스트 환경: 실제로 보내지 않고 콘솔에만 출력
  console.log(`[SMS mock] to ${phone}: ${message}`);
}

/**
 * 6자리 인증번호 생성
 */
export function generateOtpCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * 전화번호 형식을 하이픈/공백 없이 숫자만 남기도록 정리 (010-1234-5678 -> 01012345678)
 * 저장/조회 시 항상 이 함수를 거쳐서 비교하므로, 입력 형식이 달라도(하이픈 유무 등) 동일하게 매칭됩니다.
 */
export function normalizePhone(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}
