import { db } from '../database';

export interface User {
    id: number;
    telegram_id: number;
    username?: string;
    first_name?: string;
    last_name?: string;
    datahub_email?: string;
    datahub_verified: boolean;
    balance: number;
    tickets: number;
    is_banned: boolean;
    ban_reason?: string;
    ip_address?: string;
    created_at: Date;
    updated_at: Date;
}

export class UserService {
    async findByTelegramId(telegramId: number): Promise<User | null> {
        const result = await db.query(
            'SELECT * FROM users WHERE telegram_id = $1',
            [telegramId]
        );
        return result.rows[0] || null;
    }

    async findById(id: number): Promise<User | null> {
        const result = await db.query(
            'SELECT * FROM users WHERE id = $1',
            [id]
        );
        return result.rows[0] || null;
    }

    async create(data: {
        telegram_id: number;
        username?: string;
        first_name?: string;
        last_name?: string;
    }): Promise<User> {
        const result = await db.query(
            `INSERT INTO users (telegram_id, username, first_name, last_name)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
            [data.telegram_id, data.username, data.first_name, data.last_name]
        );
        return result.rows[0];
    }

    async updateBalance(userId: number, amount: number): Promise<void> {
        await db.query(
            'UPDATE users SET balance = balance + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [amount, userId]
        );
    }

    async updateTickets(userId: number, tickets: number): Promise<void> {
        await db.query(
            'UPDATE users SET tickets = tickets + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [tickets, userId]
        );
    }

    async linkDataHub(userId: number, email: string): Promise<void> {
        // Check if email is already linked to another account
        const existing = await db.query(
            'SELECT id FROM users WHERE datahub_email = $1 AND id != $2',
            [email, userId]
        );

        if (existing.rows.length > 0) {
            throw new Error('This DataHub email is already linked to another account');
        }

        await db.query(
            'UPDATE users SET datahub_email = $1, datahub_verified = TRUE, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [email, userId]
        );
    }

    async banUser(userId: number, reason: string, adminId: number): Promise<void> {
        await db.query(
            'UPDATE users SET is_banned = TRUE, ban_reason = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [reason, userId]
        );

        // Log admin action (using telegram ID — no FK constraint)
        await db.query(
            `INSERT INTO admin_logs (admin_telegram_id, action_type, target_user_id, details)
       VALUES ($1, $2, $3, $4)`,
            [adminId, 'BAN_USER', userId, JSON.stringify({ reason })]
        );
    }

    async unbanUser(userId: number, adminId: number): Promise<void> {
        await db.query(
            'UPDATE users SET is_banned = FALSE, ban_reason = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
            [userId]
        );

        // Log admin action (using telegram ID — no FK constraint)
        await db.query(
            `INSERT INTO admin_logs (admin_telegram_id, action_type, target_user_id, details)
       VALUES ($1, $2, $3, $4)`,
            [adminId, 'UNBAN_USER', userId, JSON.stringify({})]
        );
    }

    async getStats(userId: number): Promise<{
        totalEarned: number;
        totalTickets: number;
        daysActive: number;
        tasksCompleted: number;
    }> {
        const user = await this.findById(userId);
        if (!user) {
            throw new Error('User not found');
        }

        const submissionsResult = await db.query(
            `SELECT COUNT(*) as total, COUNT(DISTINCT DATE(created_at)) as days
       FROM submissions
       WHERE user_id = $1 AND status = 'approved'`,
            [userId]
        );

        return {
            totalEarned: parseFloat(user.balance.toString()),
            totalTickets: user.tickets,
            daysActive: parseInt(submissionsResult.rows[0].days) || 0,
            tasksCompleted: parseInt(submissionsResult.rows[0].total) || 0,
        };
    }

    async getTodayTaskStatus(userId: number): Promise<{
        videoCompleted: boolean;
        voiceCompleted: number;
        questionsAttempted: number;
    }> {
        const today = new Date().toISOString().split('T')[0];

        // Check video tasks
        const videoResult = await db.query(
            `SELECT COUNT(*) as count
       FROM submissions
       WHERE user_id = $1 AND submission_type = 'video'
       AND DATE(created_at) = $2`,
            [userId, today]
        );

        // Check voice tasks
        const voiceResult = await db.query(
            `SELECT COUNT(*) as count
       FROM submissions
       WHERE user_id = $1 AND submission_type = 'voice'
       AND DATE(created_at) = $2`,
            [userId, today]
        );

        // Check question attempts
        const questionResult = await db.query(
            `SELECT COUNT(*) as count
       FROM question_attempts
       WHERE user_id = $1 AND attempt_date = $2`,
            [userId, today]
        );

        return {
            videoCompleted: parseInt(videoResult.rows[0].count) > 0,
            voiceCompleted: parseInt(voiceResult.rows[0].count),
            questionsAttempted: parseInt(questionResult.rows[0].count),
        };
    }
}

export const userService = new UserService();
