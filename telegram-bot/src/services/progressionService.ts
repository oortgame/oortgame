import { db } from '../database';

/**
 * Progression Service
 * Handles level-ups, streaks, and achievements
 */
export class ProgressionService {
    /**
     * Guarantee a user_progression row exists before any read/write.
     * Uses INSERT ... ON CONFLICT DO NOTHING — safe to call multiple times.
     */
    private async ensureProgressionRow(userId: number): Promise<void> {
        await db.query(
            `INSERT INTO user_progression (user_id)
             VALUES ($1)
             ON CONFLICT (user_id) DO NOTHING`,
            [userId]
        );
    }

    /**
     * Update user progression after submission approval
     */
    async updateOnApproval(userId: number): Promise<void> {
        // Guarantee row exists — fixes 'current_streak undefined' crash
        await this.ensureProgressionRow(userId);

        // Update contribution count
        await db.query(
            `UPDATE user_progression 
             SET total_approved_contributions = total_approved_contributions + 1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE user_id = $1`,
            [userId]
        );

        // Update streak
        await this.updateStreak(userId);

        // Recalculate level
        await this.updateLevel(userId);

        // Check and unlock achievements
        await this.checkAchievements(userId);
    }

    /**
     * Update user progression after submission rejection
     */
    async updateOnRejection(userId: number): Promise<void> {
        // Guarantee row exists before update
        await this.ensureProgressionRow(userId);

        await db.query(
            `UPDATE user_progression 
             SET total_rejected_contributions = total_rejected_contributions + 1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE user_id = $1`,
            [userId]
        );

        // Check achievements (some are based on approval rate)
        await this.checkAchievements(userId);
    }

    /**
     * Update streak based on last contribution date
     */
    async updateStreak(userId: number): Promise<void> {
        const result = await db.query(
            `SELECT last_contribution_date FROM user_progression WHERE user_id = $1`,
            [userId]
        );

        const lastDate = result.rows[0]?.last_contribution_date;
        const today = new Date().toISOString().split('T')[0];

        if (!lastDate) {
            // First contribution
            await db.query(
                `UPDATE user_progression 
                 SET current_streak = 1, 
                     longest_streak = 1, 
                     last_contribution_date = $1
                 WHERE user_id = $2`,
                [today, userId]
            );
            return;
        }

        const lastDateStr = new Date(lastDate).toISOString().split('T')[0];

        if (lastDateStr === today) {
            // Already contributed today, no change
            return;
        }

        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];

        if (lastDateStr === yesterdayStr) {
            // Consecutive day
            await db.query(
                `UPDATE user_progression 
                 SET current_streak = current_streak + 1,
                     longest_streak = GREATEST(longest_streak, current_streak + 1),
                     last_contribution_date = $1
                 WHERE user_id = $2`,
                [today, userId]
            );
        } else {
            // Streak broken, reset to 1
            await db.query(
                `UPDATE user_progression 
                 SET current_streak = 1,
                     last_contribution_date = $1
                 WHERE user_id = $2`,
                [today, userId]
            );
        }
    }

    /**
     * Update level based on total approved contributions
     */
    async updateLevel(userId: number): Promise<void> {
        await db.query(
            `UPDATE user_progression 
             SET level = CASE 
                 WHEN total_approved_contributions >= 200 THEN 7
                 WHEN total_approved_contributions >= 100 THEN 6
                 WHEN total_approved_contributions >= 50 THEN 5
                 WHEN total_approved_contributions >= 30 THEN 4
                 WHEN total_approved_contributions >= 15 THEN 3
                 WHEN total_approved_contributions >= 5 THEN 2
                 ELSE 1
             END
             WHERE user_id = $1`,
            [userId]
        );
    }

    /**
     * Check and unlock achievements
     */
    async checkAchievements(userId: number): Promise<string[]> {
        const unlockedAchievements: string[] = [];

        // Guarantee row exists before read
        await this.ensureProgressionRow(userId);

        // Get user progression — now always exists
        const progressionResult = await db.query(
            `SELECT * FROM user_progression WHERE user_id = $1`,
            [userId]
        );
        const progression = progressionResult.rows[0];

        // Guard: should never be null after ensureProgressionRow, but be safe
        if (!progression) {
            console.error(`[ProgressionService] progression row still missing for user ${userId}`);
            return [];
        }

        // Get user data
        const userResult = await db.query(
            `SELECT * FROM users WHERE id = $1`,
            [userId]
        );
        const user = userResult.rows[0];

        // Guard: user must exist
        if (!user) {
            console.error(`[ProgressionService] user row missing for userId ${userId}`);
            return [];
        }

        // Get submission counts
        const submissionResult = await db.query(
            `SELECT 
                COUNT(CASE WHEN submission_type = 'video' AND status = 'approved' THEN 1 END) as video_count,
                COUNT(CASE WHEN submission_type = 'voice' AND status = 'approved' THEN 1 END) as voice_count,
                COUNT(CASE WHEN status = 'approved' THEN 1 END) as approved_count,
                COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected_count
             FROM submissions
             WHERE user_id = $1`,
            [userId]
        );
        const stats = submissionResult.rows[0];

        // Get consecutive approvals
        const consecutiveResult = await db.query(
            `SELECT COUNT(*) as consecutive
             FROM (
                 SELECT status
                 FROM submissions
                 WHERE user_id = $1
                 ORDER BY created_at DESC
                 LIMIT 10
             ) recent
             WHERE status = 'approved'`,
            [userId]
        );
        const consecutiveApprovals = parseInt(consecutiveResult.rows[0].consecutive);

        // Check each achievement — safely parse all values
        const currentStreak = parseInt(String(progression.current_streak ?? 0));
        const longestStreak = parseInt(String(progression.longest_streak ?? 0));
        const totalApproved = parseInt(String(progression.total_approved_contributions ?? 0));
        const currentLevel = parseInt(String(progression.level ?? 1));
        const videoCount = parseInt(String(stats.video_count ?? 0));
        const voiceCount = parseInt(String(stats.voice_count ?? 0));
        const approvedCount = parseInt(String(stats.approved_count ?? 0));
        const rejectedCount = parseInt(String(stats.rejected_count ?? 0));

        void longestStreak; // available for future use

        const achievements = [
            { key: 'first_video', condition: videoCount >= 1 },
            { key: 'first_voice', condition: voiceCount >= 1 },
            { key: 'streak_7', condition: currentStreak >= 7 },
            { key: 'streak_30', condition: currentStreak >= 30 },
            { key: 'contributions_10', condition: totalApproved >= 10 },
            { key: 'contributions_50', condition: totalApproved >= 50 },
            { key: 'contributions_100', condition: totalApproved >= 100 },
            { key: 'contributions_500', condition: totalApproved >= 500 },
            { key: 'perfect_10', condition: consecutiveApprovals >= 10 },
            { key: 'first_withdrawal', condition: false }, // Unlocked separately
            { key: 'datahub_linked', condition: Boolean(user.datahub_verified) },
            { key: 'level_5', condition: currentLevel >= 5 },
            { key: 'level_7', condition: currentLevel >= 7 },
            {
                key: 'approval_rate_95',
                condition: (approvedCount + rejectedCount) >= 20 &&
                    (approvedCount / (approvedCount + rejectedCount)) >= 0.95
            }
        ];

        for (const achievement of achievements) {
            if (achievement.condition) {
                try {
                    const unlocked = await this.unlockAchievement(userId, achievement.key);
                    if (unlocked) {
                        unlockedAchievements.push(achievement.key);
                    }
                } catch (achErr) {
                    // Never let an achievement error abort the whole approval
                    console.error(`[ProgressionService] Failed to unlock achievement '${achievement.key}':`, achErr);
                }
            }
        }

        return unlockedAchievements;
    }

    /**
     * Unlock achievement if not already unlocked
     */
    async unlockAchievement(userId: number, achievementKey: string): Promise<boolean> {
        // Get achievement ID
        const achievementResult = await db.query(
            `SELECT id FROM achievements WHERE achievement_key = $1`,
            [achievementKey]
        );

        if (achievementResult.rows.length === 0) {
            return false;
        }

        const achievementId = achievementResult.rows[0].id;

        // Check if already unlocked
        const existingResult = await db.query(
            `SELECT id FROM user_achievements WHERE user_id = $1 AND achievement_id = $2`,
            [userId, achievementId]
        );

        if (existingResult.rows.length > 0) {
            return false; // Already unlocked
        }

        // Unlock achievement
        await db.query(
            `INSERT INTO user_achievements (user_id, achievement_id, unlocked_at)
             VALUES ($1, $2, CURRENT_TIMESTAMP)`,
            [userId, achievementId]
        );

        return true;
    }

    /**
     * Get unlocked achievements for user
     */
    async getUnlockedAchievements(userId: number): Promise<any[]> {
        const result = await db.query(
            `SELECT a.*, ua.unlocked_at
             FROM user_achievements ua
             JOIN achievements a ON ua.achievement_id = a.id
             WHERE ua.user_id = $1
             ORDER BY ua.unlocked_at DESC`,
            [userId]
        );

        return result.rows;
    }

    /**
     * Create notification for user
     */
    async createNotification(
        userId: number,
        type: string,
        title: string,
        message: string,
        metadata?: any
    ): Promise<void> {
        await db.query(
            `INSERT INTO notifications (user_id, notification_type, title, message, metadata)
             VALUES ($1, $2, $3, $4, $5)`,
            [userId, type, title, message, metadata ? JSON.stringify(metadata) : null]
        );
    }
}

export const progressionService = new ProgressionService();
