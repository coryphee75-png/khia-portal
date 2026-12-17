import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { ApiResponse } from '@/types';
import { canManageExam } from '@/lib/gradingQueries';
import { AutofillCriteriaResult, autofillExamCriteria, GradingError } from '@/lib/aiGrader';

// 답지/루브릭 파일을 읽고 분석하는 데 시간이 걸릴 수 있음 (Vercel 함수 최대 실행 시간)
export const maxDuration = 300;

/**
 * POST /api/grading/exams/[id]/autofill-criteria
 * "시험 자료"에 올린 답지(answer_key)/루브릭(rubric) 파일을 AI가 읽어
 * 영역·문항의 정답/루브릭 칸을 자동으로 채워 넣음 (이미 채워진 칸은 AI가 찾지 못하면 그대로 둠)
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<ApiResponse<AutofillCriteriaResult>>> {
  const session = await auth();
  const { id } = await params;
  const examId = Number(id);
  if (!Number.isFinite(examId) || examId <= 0) {
    return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
  }
  if (!(await canManageExam(session, examId))) {
    return NextResponse.json({ success: false, error: '접근 권한이 없습니다.' }, { status: 403 });
  }

  try {
    const result = await autofillExamCriteria(examId);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error('Autofill criteria error:', error);
    let message: string;
    if (error instanceof GradingError) {
      message = error.message;
    } else {
      const detail = error instanceof Error ? error.message : String(error);
      message = `자동 채우기 중 오류가 발생했습니다: ${detail}`;
    }
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
