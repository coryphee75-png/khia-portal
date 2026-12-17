-- 아이디/비밀번호 찾기(SMS 인증) 기능 추가 마이그레이션
-- 이미 배포된 DB(Neon 등)에는 schema.sql을 다시 실행하는 대신 이 파일만 실행하면 됩니다.
-- (신규 DB는 schema.sql에 이미 반영되어 있어 이 파일이 필요 없습니다)

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);

CREATE TABLE IF NOT EXISTS otp_codes (
  id SERIAL PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('find_id', 'reset_password')),
  code VARCHAR(10) NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_purpose ON otp_codes(phone, purpose);
