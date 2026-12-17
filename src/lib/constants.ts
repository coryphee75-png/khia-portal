// 라우트 상수
export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  SIGNUP: '/signup',
  LINK_CHILD: '/link-child',
  PARENT_DASHBOARD: '/dashboard',
  TEACHER_DASHBOARD: '/teacher',
  STUDENT_DASHBOARD: '/student',
  ADMIN_DASHBOARD: '/admin',
  HOMEWORKS: '/homeworks',
  NOTES: '/notes',
  EVALUATIONS: '/evaluations',
  ALBUMS: '/albums',
  GRADING: '/grading',
} as const;

/**
 * 역할별 로그인 후 이동할 대시보드 경로를 반환합니다.
 */
export function getDashboardRoute(role?: string): string {
  switch (role) {
    case 'admin':
      return ROUTES.ADMIN_DASHBOARD;
    case 'teacher':
      return ROUTES.TEACHER_DASHBOARD;
    case 'student':
      return ROUTES.STUDENT_DASHBOARD;
    case 'parent':
    default:
      return ROUTES.PARENT_DASHBOARD;
  }
}

/**
 * 특정 반의 콘텐츠 관리 페이지 경로
 */
export function getClassManageRoute(classId: string | number): string {
  return `/manage/classes/${classId}`;
}

// 등급 색상 매핑
export const GRADE_COLORS: Record<string, string> = {
  'A+': '#ff6b6b',
  'A': '#ff8787',
  'B+': '#ffa94d',
  'B': '#ffd43b',
  'C+': '#a9e34b',
  'C': '#74b9ff',
  'D': '#a29bfe',
  'F': '#fd79a8',
} as const;

// 등급 레벨
export const GRADE_LEVELS = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F'] as const;

// 숙제 카테고리 (영어 전문 학원 - 이 목록 외 과목은 사용하지 않음)
export const HOMEWORK_CATEGORIES = [
  'Vocabulary',
  'Anchor',
  'AR',
  'Workbook',
  'Reading Comprehension',
] as const;

// 영역(과목) 구분 (영어 전문 학원 - 이 목록 외 과목은 사용하지 않음)
export const SUBJECT_AREAS = [
  'Voca',
  'Reading',
  'Grammar',
  'Writing',
  'Speaking',
  'Listening',
] as const;

/**
 * 점수(0~100)를 기준으로 등급을 자동 계산합니다. (성적표 자동 생성용)
 */
export function gradeFromScore(score: number): string {
  if (Number.isNaN(score)) return '';
  if (score >= 97) return 'A+';
  if (score >= 93) return 'A';
  if (score >= 90) return 'B+';
  if (score >= 87) return 'B';
  if (score >= 83) return 'C+';
  if (score >= 80) return 'C';
  if (score >= 70) return 'D';
  return 'F';
}

// 사용자 역할
export const USER_ROLES = {
  PARENT: 'parent',
  TEACHER: 'teacher',
  STUDENT: 'student',
  ADMIN: 'admin',
} as const;

// API 엔드포인트
export const API_ENDPOINTS = {
  AUTH_LOGIN: '/api/auth/login',
  AUTH_LOGOUT: '/api/auth/logout',
  PARENT_DASHBOARD: '/api/parent/dashboard',
  TEACHER_DASHBOARD: '/api/teacher/dashboard',
  STUDENT_DASHBOARD: '/api/student/dashboard',
  HOMEWORKS: '/api/parent/homeworks',
  NOTES: '/api/parent/notes',
  EVALUATIONS: '/api/parent/evaluations',
  ALBUMS: '/api/parent/albums',
} as const;

// 페이지네이션
export const PAGINATION = {
  DEFAULT_PAGE_SIZE: 10,
  MAX_PAGE_SIZE: 100,
} as const;

// 시간 설정
export const TIME_CONFIG = {
  SESSION_TIMEOUT: 30 * 60 * 1000, // 30분
  REFRESH_INTERVAL: 5 * 60 * 1000, // 5분
} as const;
