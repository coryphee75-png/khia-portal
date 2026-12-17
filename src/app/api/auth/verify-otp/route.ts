import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { normalizePhone } from '@/lib/sms';
import { ApiResponse } from '@/types';

/**
 * POST /api/auth/verify-otp
 * body: { phone, code, purpose }
 *
 * 인증번호를 확인하고, 맞으면 이후 10분간 "인증된 상태"로 표시해서
 * find-id / reset-password 단계에서 다시 활용할 수 있게 합니다.
 */
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<object>>> {
  try {
    const body = await req.json();
    const phone = normalizePhone(String(body.phone || ''));
    const code = String(body.code || '').trim();
    const purpose = String(body.purpose || '');

    if (!phone || !code || !['find_id', 'reset_password'].includes(purpose)) {
      return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
    }

    const row = await queryOne<{ id: number }>(
      `SELECT id FROM otp_codes
       WHERE phone = $1 AND purpose = $2 AND code = $3 AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [phone, purpose, code]
    );

    if (!row) {
      return NextResponse.json(
        { success: false, error: '인증번호가 올바르지 않거나 만료되었습니다.' },
        { status: 400 }
      );
    }

    await query(`UPDATE otp_codes SET verified = TRUE, expires_at = NOW() + INTERVAL '10 minutes' WHERE id = $1`, [
      row.id,
    ]);

    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    console.error('verify-otp error:', error);
    return NextResponse.json({ success: false, error: '인증에 실패했습니다.' }, { status: 500 });
  }
}
