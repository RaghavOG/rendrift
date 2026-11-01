-- Rendrift Migration 002: Authentication, Users & Public Video Feed
-- PostgreSQL 16+

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name          TEXT NOT NULL,
    avatar_url    TEXT,
    role          TEXT NOT NULL DEFAULT 'user',
    created_at    TIMESTAMPTZ DEFAULT now(),
    updated_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 2. Alter Jobs Table with Video Metadata & User Association
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS title TEXT DEFAULT 'Untitled Video';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT true;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS views INT DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;

CREATE INDEX IF NOT EXISTS idx_jobs_user_id ON jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_jobs_is_public ON jobs(is_public);

-- 3. Seed Demo SaaS User (password: password123)
-- bcrypt hash for 'password123': $2a$10$w1q5uC4qA7t4Hh2D.zS45.mQ1Z3E9Q2G5sV.V4qH8wL1Y7sV3p2Ky (or using pgcrypto)
INSERT INTO users (id, email, password_hash, name, avatar_url, role)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'demo@rendrift.io',
    crypt('password123', gen_salt('bf', 10)),
    'Alex Rivers',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    'creator'
)
ON CONFLICT (email) DO NOTHING;

-- Associate existing jobs with demo user
UPDATE jobs SET 
    user_id = '00000000-0000-0000-0000-000000000001',
    is_public = true,
    title = CASE 
        WHEN source_key ILIKE '%cousera%' THEN 'Distributed Systems & Microservices Deep Dive'
        WHEN source_key ILIKE '%clipchamp%' THEN 'Next-Gen Video Transcoding Architecture Demo'
        ELSE 'Adaptive Streaming Showcase'
    END
WHERE user_id IS NULL;
