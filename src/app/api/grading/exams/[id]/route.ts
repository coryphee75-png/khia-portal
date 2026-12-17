import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getClient, query, queryOne } from '@/lib/db';
import { ApiResponse } from '@/types';
import { Branch, CreateExamInput, ExamDetail, ExamType, QUESTION_TYPES, QuestionType } from '@/lib/grading';
import {
  canManageExam,
  EXAM_SUMMARY_SELECT,
  ExamFileRow,
  ExamSummaryRow,
  mapExamFile,
  mapExamSummary,
} from '@/lib/gradingQueries';
import { removeStoredFile } from '@/lib/gradingStorage';
import { canManageClass } from '@/lib/permissions';

const BRANCHES: Branch[] = ['Sejong', 'Gwangyo'];
const EXAM_TYPES: ExamType[] = ['placement', 'regular'];

async function resolveExamId(params: Promise<{ id: string }>): Promise<number | null> {
  const { id } = await params;
  const examId = Number(id);
  return Number.isFinite(examId) && examId > 0 ? examId : null;
}

/**
 * GET /api/grading/exams/[id]
 * 시험 상세 (영역/문항 포함) - 관리자, 해당 시험 담당 선생님
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<ApiResponse<ExamDetail>>> {
  const session = await auth();
  const examId = await resolveExamId(params);
  if (!examId) {
    return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
  }
  if (!(await canManageExam(session, examId))) {
    return NextResponse.json({ success: false, error: '접근 권한이 없습니다.' }, { status: 403 });
  }

  const row = await queryOne<ExamSummaryRow>(`${EXAM_SUMMARY_SELECT} WHERE e.id = $1`, [examId]);
  if (!row) {
    return NextResponse.json({ success: false, error: '시험을 찾을 수 없습니다.' }, { status: 404 });
  }

  const areaRows = await query<{ id: number; name: string; max_score: string; order_no: number }>(
    'SELECT id, name, max_score, order_no FROM exam_areas WHERE exam_id = $1 ORDER BY order_no, id',
    [examId]
  );
  const questionRows = await query<{
    id: number;
    area_id: number;
    question_no: number;
    max_score: string;
    question_type: QuestionType;
    label: string | null;
    answer_key: string | null;
    rubric_text: string | null;
  }>(
    `SELECT q.* FROM exam_questions q JOIN exam_areas a ON q.area_id = a.id
     WHERE a.exam_id = $1 ORDER BY q.area_id, q.question_no`,
    [examId]
  );

  const fileRows = await query<ExamFileRow>(
    'SELECT * FROM exam_files WHERE exam_id = $1 ORDER BY kind, created_at',
    [examId]
  );

  const detail: ExamDetail = {
    ...mapExamSummary(row),
    areas: areaRows.map((a) => ({
      id: String(a.id),
      name: a.name,
      maxScore: Number(a.max_score),
      orderNo: a.order_no,
      questions: questionRows
        .filter((q) => q.area_id === a.id)
        .map((q) => ({
          id: String(q.id),
          questionNo: q.question_no,
          maxScore: Number(q.max_score),
          questionType: q.question_type ?? 'choice',
          label: q.label ?? '',
          answerKey: q.answer_key ?? '',
          rubricText: q.rubric_text ?? '',
        })),
    })),
    files: fileRows.map(mapExamFile),
  };

  return NextResponse.json({ success: true, data: detail });
}

/**
 * PUT /api/grading/exams/[id]
 * 시험 수정 (기본 정보 + 영역/문항/정답/루브릭) - 관리자, 해당 시험 담당 선생님
 * - 영역/문항에 기존 id를 함께 보내면 그 행을 그대로 UPDATE하므로 이미 채점된 문항의 점수가 유지됩니다.
 * - id가 없거나 더 이상 보내지 않은 영역/문항은 각각 새로 추가되거나 삭제됩니다(삭제 시 해당 채점 결과도 함께 삭제).
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<ApiResponse<{ id: string }>>> {
  const session = await auth();
  const examId = await resolveExamId(params);
  if (!examId) {
    return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
  }
  if (!(await canManageExam(session, examId))) {
    return NextResponse.json({ success: false, error: '접근 권한이 없습니다.' }, { status: 403 });
  }

  let body: CreateExamInput;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
  }

  const title = String(body.title || '').trim();
  const examType = body.examType;
  const examDate = body.examDate ? String(body.examDate).slice(0, 10) : null;

  if (!title) {
    return NextResponse.json({ success: false, error: '시험 이름을 입력해주세요.' }, { status: 400 });
  }
  if (!EXAM_TYPES.includes(examType)) {
    return NextResponse.json({ success: false, error: '시험 종류를 선택해주세요.' }, { status: 400 });
  }

  // 영역/문항 검증 (기존 id가 있으면 함께 보관)
  const areasIn = Array.isArray(body.areas) ? body.areas : [];
  const cleanAreas = areasIn
    .map((a) => ({
      id: a?.id ? Number(a.id) : null,
      name: String(a?.name || '').trim(),
      questions: (Array.isArray(a?.questions) ? a.questions : []).map((q) => ({
        id: q?.id ? Number(q.id) : null,
        maxScore: Number(q?.maxScore),
        questionType: (QUESTION_TYPES.includes(q?.questionType as QuestionType)
          ? q!.questionType
          : 'choice') as QuestionType,
        label: String(q?.label ?? '').trim().slice(0, 100),
        answerKey: String(q?.answerKey ?? '').trim(),
        rubricText: String(q?.rubricText ?? '').trim(),
      })),
    }))
    .filter((a) => a.name);

  if (cleanAreas.length === 0) {
    return NextResponse.json({ success: false, error: '영역을 1개 이상 입력해주세요.' }, { status: 400 });
  }
  for (const a of cleanAreas) {
    if (a.questions.length === 0) {
      return NextResponse.json(
        { success: false, error: `"${a.name}" 영역에 문항을 1개 이상 추가해주세요.` },
        { status: 400 }
      );
    }
    if (a.questions.some((q) => !Number.isFinite(q.maxScore) || q.maxScore <= 0)) {
      return NextResponse.json(
        { success: false, error: `"${a.name}" 영역의 문항 배점은 0보다 커야 합니다.` },
        { status: 400 }
      );
    }
  }

  // 반 / 지점 결정 (시험 생성과 동일한 규칙)
  let classId: number | null = null;
  let branch: Branch;
  if (examType === 'regular') {
    classId = Number(body.classId);
    if (!Number.isFinite(classId) || classId <= 0) {
      return NextResponse.json({ success: false, error: '정기시험은 반을 선택해주세요.' }, { status: 400 });
    }
    if (!(await canManageClass(session, classId))) {
      return NextResponse.json({ success: false, error: '담당 반의 시험만 만들 수 있습니다.' }, { status: 403 });
    }
    const cls = await queryOne<{ branch: Branch }>('SELECT branch FROM classes WHERE id = $1', [classId]);
    if (!cls) {
      return NextResponse.json({ success: false, error: '반을 찾을 수 없습니다.' }, { status: 404 });
    }
    branch = cls.branch;
  } else {
    if (!BRANCHES.includes(body.branch as Branch)) {
      return NextResponse.json({ success: false, error: '배치고사 지점을 선택해주세요.' }, { status: 400 });
    }
    branch = body.branch as Branch;
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE exams SET title = $1, exam_type = $2, class_id = $3, branch = $4, exam_date = $5, updated_at = NOW()
       WHERE id = $6`,
      [title, examType, classId, branch, examDate, examId]
    );

    const existingAreaRows = await client.query<{ id: number }>(
      'SELECT id FROM exam_areas WHERE exam_id = $1',
      [examId]
    );
    const existingAreaIds = new Set(existingAreaRows.rows.map((r) => r.id));
    const keepAreaIds = new Set<number>();

    for (let i = 0; i < cleanAreas.length; i++) {
      const a = cleanAreas[i];
      const areaMax = a.questions.reduce((sum, q) => sum + q.maxScore, 0);

      let areaId: number;
      if (a.id && existingAreaIds.has(a.id)) {
        areaId = a.id;
        await client.query('UPDATE exam_areas SET name = $1, max_score = $2, order_no = $3 WHERE id = $4', [
          a.name,
          areaMax,
          i + 1,
          areaId,
        ]);
      } else {
        const inserted = await client.query<{ id: number }>(
          `INSERT INTO exam_areas (exam_id, name, max_score, order_no) VALUES ($1, $2, $3, $4) RETURNING id`,
          [examId, a.name, areaMax, i + 1]
        );
        areaId = inserted.rows[0].id;
      }
      keepAreaIds.add(areaId);

      const existingQRows = await client.query<{ id: number }>(
        'SELECT id FROM exam_questions WHERE area_id = $1',
        [areaId]
      );
      const existingQIds = new Set(existingQRows.rows.map((r) => r.id));
      const keepQIds = new Set<number>();

      for (let j = 0; j < a.questions.length; j++) {
        const q = a.questions[j];
        if (q.id && existingQIds.has(q.id)) {
          await client.query(
            `UPDATE exam_questions
               SET question_no = $1, max_score = $2, question_type = $3, label = $4, answer_key = $5, rubric_text = $6
             WHERE id = $7`,
            [j + 1, q.maxScore, q.questionType, q.label || null, q.answerKey || null, q.rubricText || null, q.id]
          );
          keepQIds.add(q.id);
        } else {
          const inserted = await client.query<{ id: number }>(
            `INSERT INTO exam_questions (area_id, question_no, max_score, question_type, label, answer_key, rubric_text)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [areaId, j + 1, q.maxScore, q.questionType, q.label || null, q.answerKey || null, q.rubricText || null]
          );
          keepQIds.add(inserted.rows[0].id);
        }
      }

      const removedQIds = [...existingQIds].filter((id) => !keepQIds.has(id));
      if (removedQIds.length) {
        await client.query('DELETE FROM exam_questions WHERE id = ANY($1::int[])', [removedQIds]);
      }
    }

    const removedAreaIds = [...existingAreaIds].filter((id) => !keepAreaIds.has(id));
    if (removedAreaIds.length) {
      await client.query('DELETE FROM exam_areas WHERE id = ANY($1::int[])', [removedAreaIds]);
    }

    await client.query('COMMIT');
    return NextResponse.json({ success: true, data: { id: String(examId) } });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update exam error:', error);
    return NextResponse.json({ success: false, error: '시험을 수정할 수 없습니다.' }, { status: 500 });
  } finally {
    client.release();
  }
}

/**
 * DELETE /api/grading/exams/[id]
 * 시험 삭제 (영역/문항/제출본/채점결과까지 함께 삭제) - 관리자, 해당 시험 담당 선생님
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse<ApiResponse<null>>> {
  const session = await auth();
  const examId = await resolveExamId(params);
  if (!examId) {
    return NextResponse.json({ success: false, error: '잘못된 요청입니다.' }, { status: 400 });
  }
  if (!(await canManageExam(session, examId))) {
    return NextResponse.json({ success: false, error: '접근 권한이 없습니다.' }, { status: 403 });
  }
  const files = await query<{ url: string }>(
    `SELECT url FROM exam_files WHERE exam_id = $1
     UNION ALL SELECT unnest(scan_image_urls) FROM submissions WHERE exam_id = $1`,
    [examId]
  );
  await query('DELETE FROM exams WHERE id = $1', [examId]);
  await Promise.all(files.map((f) => removeStoredFile(f.url)));
  return NextResponse.json({ success: true, data: null });
}
