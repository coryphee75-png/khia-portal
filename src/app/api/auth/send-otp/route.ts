import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { sendSms, generateOtpCode, normalizePhone } from '@/lib/sms';
import { ApiResponse } from '@/types';

/**
 * POST /api/auth/send-otp
 * 아이디 찾기(find_id) / 비밀번호 찾기(reset_password) 1단계 - 로그인 불필요
 * body:
 *  - purpose: 'find_id'         → { name, phone }
 *  - purpose: 'reset_password'  → { loginId, phone }
 *
 * 입력한 정보(이름+전화번호 또는 아이디+전화번호)와 일치하는 계정이 있을 때만 인증번호를 발송합니다.
 * 실제 SMS 연동 전(SMS_API_KEY 미설정)에는 테스트를 위해 응답에 devCode로 인증번호를 함께 내려줍니다.
 */
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<{ devCode?: string }>>> {
  try {
    const body = await req.json();
    const purpose = String(body.purpose || '');
    const phone = normalizePhone(String(body.phone || ''));

    if (!['find_id', 'reset_password'].includes(purpose)) {
      return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
    }
    if (!phone || phone.length < 9) {
      return NextResponse.json({ success: false, error: '전화번호를 올바르게 입력해주세요.' }, { status: 400 });
    }

    let matched: { id: number } | null = null;

    if (purpose === 'find_id') {
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ success: false, error: '이름을 입력해주세요.' }, { status: 400 });
      }
      matched = await queryOne<{ id: number }>('SELECT id FROM users WHERE name = $1 AND phone = $2', [
        name,
        phone,
      ]);
    } else {
      const loginId = String(body.loginId || '').trim().toLowerCase();
      if (!loginId) {
        return NextResponse.json({ success: false, error: '아이디를 입력해주세요.' }, { status: 400 });
      }
      matched = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = $1 AND phone = $2', [
        loginId,
        phone,
      ]);
    }

    if (!matched) {
      return NextResponse.json(
        { success: false, error: '입력하신 정보와 일치하는 계정을 찾을 수 없습니다.' },
        { status: 404 }
      );
    }

    const code = generateOtpCode();
    await query(
      `INSERT INTO otp_codes (phone, purpose, code, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '5 minutes')`,
      [phone, purpose, code]
    );

    await sendSms(phone, `[My KHIA] 인증번호는 ${code}입니다. 5분 이내에 입력해주세요.`);

    // SMS_API_KEY가 설정되지 않은 개발/테스트 환경에서는 화면에서 바로 확인할 수 있도록 코드를 함께 내려줌
    const devCode = process.env.SMS_API_KEY ? undefined : code;
    return NextResponse.json({ success: true, data: devCode ? { devCode } : {} });
  } catch (error) {
    console.error('send-otp error:', error);
    return NextResponse.json({ success: false, error: '인증번호 발송에 실패했습니다.' }, { status: 500 });
  }
}
