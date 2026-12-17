'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  BRANCH_LABELS,
  Branch,
  ExamDetail,
  ExamType,
  QUESTION_TYPES,
  QUESTION_TYPE_HINTS,
  QUESTION_TYPE_LABELS,
  QuestionType,
} from '@/lib/grading';
import styles from '../../grading.module.css';

interface QuestionDraft {
  key: number;
  id?: string;
  maxScore: string;
  questionType: QuestionType;
  label: string;
  answerKey: string;
  rubricText: string;
}

interface AreaDraft {
  key: number;
  id?: string;
  name: string;
  questions: QuestionDraft[];
}

interface ClassOption {
  id: string;
  name: string;
  grade: number;
  branch: Branch;
}

let keySeq = 1;
const nextKey = () => keySeq++;

function makeQuestions(count: number, score: string, questionType: QuestionType = 'choice'): QuestionDraft[] {
  return Array.from({ length: count }, () => ({
    key: nextKey(),
    maxScore: score,
    questionType,
    label: '',
    answerKey: '',
    rubricText: '',
  }));
}

/**
 * /grading/[examId]/edit - 시험 수정
 * 기존 영역/문항은 id를 그대로 유지한 채 내용만 바꾸므로 이미 채점된 결과가 보존됩니다.
 * 문항/영역을 삭제하면 그 문항에 대한 채점 결과도 함께 삭제됩니다(저장 시 확인 필요).
 */
export default function EditExamPage() {
  const params = useParams();
  const examId = String(params.examId);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('regular');
  const [classId, setClassId] = useState('');
  const [branch, setBranch] = useState<Branch>('Sejong');
  const [examDate, setExamDate] = useState('');
  const [areas, setAreas] = useState<AreaDraft[]>([]);

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [examRes, optionsRes] = await Promise.all([
          fetch(`/api/grading/exams/${examId}`),
          fetch('/api/grading/options'),
        ]);
        const examResult = await examRes.json();
        if (!examRes.ok || !examResult.success) {
          throw new Error(examResult?.error || '시험을 불러올 수 없습니다.');
        }
        const exam: ExamDetail = examResult.data;

        setTitle(exam.title);
        setExamType(exam.examType);
        setClassId(exam.classId ?? '');
        setBranch(exam.branch);
        setExamDate(exam.examDate ?? '');
        setAreas(
          exam.areas.map((a) => ({
            key: nextKey(),
            id: a.id,
            name: a.name,
            questions: a.questions.map((q) => ({
              key: nextKey(),
              id: q.id,
              maxScore: String(q.maxScore),
              questionType: q.questionType,
              label: q.label,
              answerKey: q.answerKey,
              rubricText: q.rubricText,
            })),
          }))
        );

        const optionsResult = await optionsRes.json();
        if (optionsRes.ok && optionsResult.success) {
          setClasses(optionsResult.data.classes);
          setOptionsLoaded(true);
        }
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : '오류가 발생했습니다.');
      } finally {
        setLoading(false);
      }
    })();
  }, [examId]);

  const total = useMemo(
    () => areas.reduce((sum, a) => sum + a.questions.reduce((s, q) => s + (Number(q.maxScore) || 0), 0), 0),
    [areas]
  );

  const updateArea = (key: number, patch: Partial<AreaDraft>) =>
    setAreas((prev) => prev.map((a) => (a.key === key ? { ...a, ...patch } : a)));

  const updateQuestion = (areaKey: number, qKey: number, patch: Partial<QuestionDraft>) =>
    setAreas((prev) =>
      prev.map((a) =>
        a.key === areaKey
          ? { ...a, questions: a.questions.map((q) => (q.key === qKey ? { ...q, ...patch } : q)) }
          : a
      )
    );

  const addQuestions = (areaKey: number, count: number, score: string, questionType: QuestionType) =>
    setAreas((prev) =>
      prev.map((a) =>
        a.key === areaKey
          ? { ...a, questions: [...a.questions, ...makeQuestions(count, score, questionType)] }
          : a
      )
    );

  const removeQuestion = (areaKey: number, qKey: number) =>
    setAreas((prev) =>
      prev.map((a) => (a.key === areaKey ? { ...a, questions: a.questions.filter((q) => q.key !== qKey) } : a))
    );

  const addArea = () =>
    setAreas((prev) => [...prev, { key: nextKey(), name: '', questions: makeQuestions(5, '4') }]);

  const removeArea = (key: number) => setAreas((prev) => prev.filter((a) => a.key !== key));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) return setError('시험 이름을 입력해주세요.');
    if (examType === 'regular' && !classId) return setError('정기시험은 반을 선택해주세요.');
    if (areas.length === 0) return setError('영역을 1개 이상 추가해주세요.');

    setSaving(true);
    try {
      const res = await fetch(`/api/grading/exams/${examId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          examType,
          classId: examType === 'regular' ? classId : null,
          branch,
          examDate: examDate || null,
          areas: areas.map((a) => ({
            id: a.id,
            name: a.name,
            questions: a.questions.map((q) => ({
              id: q.id,
              maxScore: Number(q.maxScore),
              questionType: q.questionType,
              label: q.label,
              answerKey: q.answerKey,
              rubricText: q.rubricText,
            })),
          })),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result?.error || '저장할 수 없습니다.');
      router.push(`/grading/${examId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '오류가 발생했습니다.');
      setSaving(false);
    }
  };

  if (loading) return <div className={styles.status}>로딩 중...</div>;

  if (loadError) {
    return (
      <div className={styles.page}>
        <Link href={`/grading/${examId}`} className={styles.backLink}>
          ← 시험 상세
        </Link>
        <div className={styles.error}>{loadError}</div>
      </div>
    );
  }

  return (
    <form className={styles.page} onSubmit={handleSubmit}>
      <Link href={`/grading/${examId}`} className={styles.backLink}>
        ← 시험 상세
      </Link>
      <div className={styles.titleRow}>
        <div>
          <h1>시험 수정</h1>
          <p className={styles.subtitle}>
            기존 문항은 내용만 바꾸면 채점 결과가 그대로 유지됩니다. 문항이나 영역을 삭제하면 그 부분의
            채점 결과도 함께 삭제되니 주의하세요.
          </p>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* 기본 정보 */}
      <div className={styles.card}>
        <div className={styles.formGrid}>
          <label className={`${styles.field} ${styles.fieldFull}`}>
            시험 이름
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>

          <label className={styles.field}>
            시험 종류
            <select value={examType} onChange={(e) => setExamType(e.target.value as ExamType)}>
              <option value="regular">정기시험 (반 단위)</option>
              <option value="placement">배치고사 (반 배정 전 신입생)</option>
            </select>
          </label>

          <label className={styles.field}>
            시험일
            <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
          </label>

          {examType === 'regular' ? (
            <label className={`${styles.field} ${styles.fieldFull}`}>
              반
              <select value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">반을 선택하세요</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{BRANCH_LABELS[c.branch]}] {c.name} ({c.grade}학년)
                  </option>
                ))}
              </select>
              {optionsLoaded && classes.length === 0 && (
                <span className={styles.subtitle}>담당 반이 없습니다. 관리자에게 반 배정을 요청하세요.</span>
              )}
            </label>
          ) : (
            <label className={`${styles.field} ${styles.fieldFull}`}>
              지점
              <select value={branch} onChange={(e) => setBranch(e.target.value as Branch)}>
                <option value="Sejong">{BRANCH_LABELS.Sejong}</option>
                <option value="Gwangyo">{BRANCH_LABELS.Gwangyo}</option>
              </select>
            </label>
          )}
        </div>
      </div>

      {/* 영역 / 문항 */}
      <div className={styles.sectionTitle}>
        <h2>영역 및 문항</h2>
        <button type="button" className={styles.ghostBtn} onClick={addArea}>
          + 영역 추가
        </button>
      </div>

      {areas.map((area) => (
        <AreaEditor
          key={area.key}
          area={area}
          onRename={(name) => updateArea(area.key, { name })}
          onRemove={() => removeArea(area.key)}
          onUpdateQuestion={(qKey, patch) => updateQuestion(area.key, qKey, patch)}
          onRemoveQuestion={(qKey) => removeQuestion(area.key, qKey)}
          onAddQuestions={(count, score, type) => addQuestions(area.key, count, score, type)}
        />
      ))}

      <div className={styles.stickyBar}>
        <span className={styles.totalLabel}>
          총 {areas.reduce((n, a) => n + a.questions.length, 0)}문항 · 만점 {total}점
        </span>
        <button type="submit" className={styles.primaryBtn} disabled={saving}>
          {saving ? '저장 중...' : '수정 저장'}
        </button>
      </div>
    </form>
  );
}

function AreaEditor({
  area,
  onRename,
  onRemove,
  onUpdateQuestion,
  onRemoveQuestion,
  onAddQuestions,
}: {
  area: AreaDraft;
  onRename: (name: string) => void;
  onRemove: () => void;
  onUpdateQuestion: (qKey: number, patch: Partial<QuestionDraft>) => void;
  onRemoveQuestion: (qKey: number) => void;
  onAddQuestions: (count: number, score: string, questionType: QuestionType) => void;
}) {
  const [bulkCount, setBulkCount] = useState('5');
  const [bulkScore, setBulkScore] = useState('4');
  const [bulkType, setBulkType] = useState<QuestionType>('choice');
  const areaTotal = area.questions.reduce((s, q) => s + (Number(q.maxScore) || 0), 0);

  return (
    <div className={`${styles.card} ${styles.areaCard}`}>
      <div className={styles.areaHeader}>
        <input
          className={styles.input}
          value={area.name}
          onChange={(e) => onRename(e.target.value)}
          placeholder="영역 이름 (예: Reading)"
        />
        <span className={styles.areaTotal}>
          {area.questions.length}문항 · {areaTotal}점
        </span>
        <button type="button" className={styles.dangerBtn} onClick={onRemove}>
          영역 삭제
        </button>
      </div>

      {area.questions.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.qTable}>
            <thead>
              <tr>
                <th>번호</th>
                <th>유형</th>
                <th>배점</th>
                <th>정답 / 평가 항목</th>
                <th>루브릭 (채점 기준, 선택)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {area.questions.map((q, i) => (
                <tr key={q.key}>
                  <td className={styles.qNo}>{i + 1}</td>
                  <td className={styles.qType}>
                    <select
                      className={styles.input}
                      value={q.questionType}
                      title={QUESTION_TYPE_HINTS[q.questionType]}
                      onChange={(e) => onUpdateQuestion(q.key, { questionType: e.target.value as QuestionType })}
                    >
                      {QUESTION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {QUESTION_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={styles.qScore}>
                    <input
                      className={styles.input}
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={q.maxScore}
                      onChange={(e) => onUpdateQuestion(q.key, { maxScore: e.target.value })}
                    />
                  </td>
                  <td>
                    {q.questionType === 'rubric' || q.questionType === 'teacher' ? (
                      <input
                        className={styles.input}
                        value={q.label}
                        onChange={(e) => onUpdateQuestion(q.key, { label: e.target.value })}
                        placeholder="평가 항목 (예: Content)"
                      />
                    ) : (
                      <input
                        className={styles.input}
                        value={q.answerKey}
                        onChange={(e) => onUpdateQuestion(q.key, { answerKey: e.target.value })}
                        placeholder="예: B / apple"
                      />
                    )}
                  </td>
                  <td>
                    <textarea
                      className={styles.input}
                      rows={1}
                      value={q.rubricText}
                      onChange={(e) => onUpdateQuestion(q.key, { rubricText: e.target.value })}
                      placeholder="예: 주어+동사 완전한 문장이면 만점, 철자 오류 1개당 -1"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => onRemoveQuestion(q.key)}
                      aria-label={`${i + 1}번 문항 삭제`}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className={styles.bulkRow}>
        문항
        <input
          className={styles.input}
          type="number"
          min="1"
          value={bulkCount}
          onChange={(e) => setBulkCount(e.target.value)}
        />
        개를 배점
        <input
          className={styles.input}
          type="number"
          min="0.5"
          step="0.5"
          value={bulkScore}
          onChange={(e) => setBulkScore(e.target.value)}
        />
        점,
        <select
          className={styles.input}
          style={{ width: 'auto' }}
          value={bulkType}
          onChange={(e) => setBulkType(e.target.value as QuestionType)}
        >
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        유형으로
        <button
          type="button"
          className={styles.ghostBtn}
          onClick={() =>
            onAddQuestions(Math.max(1, Math.min(100, Number(bulkCount) || 1)), bulkScore, bulkType)
          }
        >
          추가
        </button>
      </div>
    </div>
  );
}
