import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { normalizePhone } from '@/lib/sms';
import { ApiResponse } from '@/types';

// 아이디 일부를 가려서 보여줌 (예: parent@example.com -> par***********m)
function maskId(id: string): string {
  if (id.length <= 2) return id[0] + '*';
  const visible = Math.max(1, Math.floor(id.length / 3));
  return id.slice(0, visible) + '*'.repeat(Math.max(1, id.length - visible - 1)) + id.slice(-1);
}

/**
 * POST /api/auth/find-id
 * body: { name, phone }
 * /api/auth/verify-otp(purpose=find_id)로 인증을 마친 뒤에만 결과가 반환됩니다.
 */
export async function POST(req: NextRequest): Promise<NextResponse<ApiResponse<{ maskedId: string }>>> {
  try {
    const body = await req.json();
    const name = String(body.name || '').trim();
    const phone = normalizePhone(String(body.phone || ''));

    if (!name || !phone) {
      return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
    }

    const verifiedOtp = await queryOne<{ id: number }>(
      `SELECT id FROM otp_codes
       WHERE phone = $1 AND purpose = 'find_id' AND verified = TRUE AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [phone]
    );
    if (!verifiedOtp) {
      return NextResponse.json({ success: false, error: '전화번호 인증을 먼저 진행해주세요.' }, { status: 400 });
    }

    const user = await queryOne<{ email: string }>('SELECT email FROM users WHERE name = $1 AND phone = $2', [
      name,
      phone,
    ]);
    if (!user) {
      return NextResponse.json({ success: false, error: '일치하는 계정을 찾을 수 없습니다.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: { maskedId: maskId(user.email) } });
  } catch (error) {
    console.error('find-id error:', error);
    return NextResponse.json({ success: false, error: '아이디 조회에 실패했습니다.' }, { status: 500 });
  }
}
