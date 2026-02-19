-- ============================================
-- GAMIFICATION UPGRADE MIGRATION
-- Version: 001
-- Description: Add gamification tables and columns
-- ============================================

-- ============================================
-- 1. ALTER EXISTING TABLES
-- ============================================

-- Add pending_balance to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS pending_balance DECIMAL(10, 2) DEFAULT 0.00;

-- Add reward_amount to submissions table
ALTER TABLE submissions 
ADD COLUMN IF NOT EXISTS reward_amount DECIMAL(10, 2) DEFAULT 0.00;

-- Add notification columns to submissions for better tracking
ALTER TABLE submissions 
ADD COLUMN IF NOT EXISTS user_notified BOOLEAN DEFAULT FALSE;

-- ============================================
-- 2. CREATE USER PROGRESSION TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS user_progression (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    level INTEGER DEFAULT 1,
    total_approved_contributions INTEGER DEFAULT 0,
    total_rejected_contributions INTEGER DEFAULT 0,
    current_streak INTEGER DEFAULT 0,
    longest_streak INTEGER DEFAULT 0,
    last_contribution_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_progression_user_id ON user_progression(user_id);
CREATE INDEX IF NOT EXISTS idx_user_progression_level ON user_progression(level);

-- ============================================
-- 3. CREATE ACHIEVEMENTS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS achievements (
    id SERIAL PRIMARY KEY,
    achievement_key VARCHAR(100) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    icon VARCHAR(50) NOT NULL,
    requirement_type VARCHAR(50) NOT NULL,
    requirement_value INTEGER NOT NULL,
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_achievements_key ON achievements(achievement_key);
CREATE INDEX IF NOT EXISTS idx_achievements_active ON achievements(is_active);

-- ============================================
-- 4. CREATE USER ACHIEVEMENTS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS user_achievements (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_id INTEGER NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
    unlocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notified BOOLEAN DEFAULT FALSE,
    UNIQUE(user_id, achievement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_achievement_id ON user_achievements(achievement_id);

-- ============================================
-- 5. CREATE NOTIFICATIONS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    metadata JSONB,
    is_read BOOLEAN DEFAULT FALSE,
    sent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(notification_type);

-- ============================================
-- 6. SEED ACHIEVEMENTS DATA
-- ============================================

INSERT INTO achievements (achievement_key, title, description, icon, requirement_type, requirement_value, sort_order) VALUES
    ('first_video', 'First Steps', 'Submit your first video contribution', '🎬', 'video_count', 1, 1),
    ('first_voice', 'Voice Activated', 'Submit your first voice recording', '🎤', 'voice_count', 1, 2),
    ('streak_7', 'On Fire', 'Maintain a 7-day contribution streak', '🔥', 'streak', 7, 3),
    ('streak_30', 'Month Strong', 'Maintain a 30-day contribution streak', '📅', 'streak', 30, 4),
    ('contributions_10', 'Getting Started', 'Complete 10 approved contributions', '⭐', 'total_approved', 10, 5),
    ('contributions_50', 'Dedicated', 'Complete 50 approved contributions', '💪', 'total_approved', 50, 6),
    ('contributions_100', 'Centurion', 'Complete 100 approved contributions', '💯', 'total_approved', 100, 7),
    ('contributions_500', 'Elite', 'Complete 500 approved contributions', '💎', 'total_approved', 500, 8),
    ('perfect_10', 'Perfectionist', 'Get 10 approved submissions in a row', '🏆', 'perfect_streak', 10, 9),
    ('first_withdrawal', 'First Withdrawal', 'Complete your first withdrawal', '💰', 'withdrawal_count', 1, 10),
    ('datahub_linked', 'DataHub Connected', 'Link your DataHub account', '🌟', 'datahub_verified', 1, 11),
    ('level_5', 'Rising Star', 'Reach Level 5', '🚀', 'level', 5, 12),
    ('level_7', 'Legend', 'Reach Level 7', '👑', 'level', 7, 13),
    ('approval_rate_95', 'Sharpshooter', 'Achieve 95%+ approval rate (min 20 submissions)', '🎯', 'approval_rate', 95, 14)
ON CONFLICT (achievement_key) DO NOTHING;

-- ============================================
-- 7. CREATE FUNCTION TO AUTO-UPDATE TIMESTAMPS
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- ============================================
-- 8. CREATE TRIGGERS FOR AUTO-UPDATING TIMESTAMPS
-- ============================================

DROP TRIGGER IF EXISTS update_user_progression_updated_at ON user_progression;
CREATE TRIGGER update_user_progression_updated_at
    BEFORE UPDATE ON user_progression
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 9. BACKFILL USER PROGRESSION FOR EXISTING USERS
-- ============================================

-- Create progression records for existing users
INSERT INTO user_progression (user_id, total_approved_contributions, total_rejected_contributions, level)
SELECT 
    u.id,
    COALESCE(approved.count, 0) as total_approved,
    COALESCE(rejected.count, 0) as total_rejected,
    CASE 
        WHEN COALESCE(approved.count, 0) >= 200 THEN 7
        WHEN COALESCE(approved.count, 0) >= 100 THEN 6
        WHEN COALESCE(approved.count, 0) >= 50 THEN 5
        WHEN COALESCE(approved.count, 0) >= 30 THEN 4
        WHEN COALESCE(approved.count, 0) >= 15 THEN 3
        WHEN COALESCE(approved.count, 0) >= 5 THEN 2
        ELSE 1
    END as level
FROM users u
LEFT JOIN (
    SELECT user_id, COUNT(*) as count
    FROM submissions
    WHERE status = 'approved'
    GROUP BY user_id
) approved ON u.id = approved.user_id
LEFT JOIN (
    SELECT user_id, COUNT(*) as count
    FROM submissions
    WHERE status = 'rejected'
    GROUP BY user_id
) rejected ON u.id = rejected.user_id
ON CONFLICT (user_id) DO NOTHING;

-- ============================================
-- 10. BACKFILL REWARD AMOUNTS FOR EXISTING SUBMISSIONS
-- ============================================

-- Update existing video submissions with reward amount
UPDATE submissions
SET reward_amount = 9.00
WHERE submission_type = 'video' AND reward_amount = 0.00;

-- Update existing voice submissions with reward amount
UPDATE submissions
SET reward_amount = 6.00
WHERE submission_type = 'voice' AND reward_amount = 0.00;

-- ============================================
-- 11. BACKFILL PENDING BALANCES
-- ============================================

-- Calculate pending balance for users with pending submissions
UPDATE users u
SET pending_balance = COALESCE(pending.total, 0)
FROM (
    SELECT user_id, SUM(reward_amount) as total
    FROM submissions
    WHERE status = 'pending'
    GROUP BY user_id
) pending
WHERE u.id = pending.user_id;

-- ============================================
-- MIGRATION COMPLETE
-- ============================================

-- Verify migration
DO $$
BEGIN
    RAISE NOTICE 'Migration 001_gamification_upgrade.sql completed successfully';
    RAISE NOTICE 'Tables created: user_progression, achievements, user_achievements, notifications';
    RAISE NOTICE 'Columns added: users.pending_balance, submissions.reward_amount, submissions.user_notified';
    RAISE NOTICE 'Achievements seeded: % rows', (SELECT COUNT(*) FROM achievements);
    RAISE NOTICE 'User progressions created: % rows', (SELECT COUNT(*) FROM user_progression);
END $$;
