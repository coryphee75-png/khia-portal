import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { normalizePhone } from '@/lib/sms';
import { ApiResponse } from '@/types';
import bcrypt from 'bcryptjs';

/**
 * POST /api/auth/reset-password
 * body: { loginId, phone, newPassword }
 * /api/auth/verify-otp(purpose=reset_password)로 인증을 마친 뒤에만 변경이 적용됩니다.
 */
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<object>>> {
  try {
    const body = await req.json();
    const loginId = String(body.loginId || '').trim().toLowerCase();
    const phone = normalizePhone(String(body.phone || ''));
    const newPassword = String(body.newPassword || '');

    if (!loginId || !phone || !newPassword) {
      return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
    }
    if (newPassword.length < 4) {
      return NextResponse.json({ success: false, error: '비밀번호는 4자 이상이어야 합니다.' }, { status: 400 });
    }

    const verifiedOtp = await queryOne<{ id: number }>(
      `SELECT id FROM otp_codes
       WHERE phone = $1 AND purpose = 'reset_password' AND verified = TRUE AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [phone]
    );
    if (!verifiedOtp) {
      return NextResponse.json({ success: false, error: '전화번호 인증을 먼저 진행해주세요.' }, { status: 400 });
    }

    const user = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = $1 AND phone = $2', [
      loginId,
      phone,
    ]);
    if (!user) {
      return NextResponse.json({ success: false, error: '일치하는 계정을 찾을 수 없습니다.' }, { status: 404 });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, user.id]);
    // 재사용 방지: 사용한 인증을 소모 처리
    await query('UPDATE otp_codes SET verified = FALSE WHERE id = $1', [verifiedOtp.id]);

    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    console.error('reset-password error:', error);
    return NextResponse.json({ success: false, error: '비밀번호 변경에 실패했습니다.' }, { status: 500 });
  }
}
