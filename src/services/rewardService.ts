import { config } from '../config';
import { db } from '../database';

/**
 * Centralized Reward Service
 * 
 * ARCHITECTURAL GUARANTEE:
 * - Single source of truth for reward amounts
 * - Atomic balance transfers (pending → approved)
 * - No reward logic duplication
 * - Balance integrity verification
 */
export class RewardService {
    /**
     * Get reward amount for submission type
     * SINGLE SOURCE OF TRUTH - reads from config only
     */
    getRewardAmount(submissionType: 'video' | 'voice'): number {
        if (submissionType === 'video') {
            return config.earnings.videoTaskReward;
        } else if (submissionType === 'voice') {
            return config.earnings.voiceTaskReward;
        }
        throw new Error(`Invalid submission type: ${submissionType}`);
    }

    /**
     * Add reward to pending balance
     * Called when submission is created
     */
    async addToPendingBalance(userId: number, amount: number): Promise<void> {
        await db.query(
            'UPDATE users SET pending_balance = pending_balance + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [amount, userId]
        );
        console.log(`Added ${amount} OORT to pending balance for user ${userId}`);
    }

    /**
     * Move reward from pending to approved
     * Called when admin approves submission
     * ATOMIC TRANSACTION - ensures data integrity
     */
    async approveReward(userId: number, submissionId: number): Promise<number> {
        await db.query('BEGIN');

        try {
            // Get submission reward amount
            const result = await db.query(
                'SELECT reward_amount, user_id FROM submissions WHERE id = $1',
                [submissionId]
            );

            if (result.rows.length === 0) {
                throw new Error('Submission not found');
            }

            const submission = result.rows[0];
            const rewardAmount = parseFloat(submission.reward_amount);

            // Verify user ID matches
            if (submission.user_id !== userId) {
                throw new Error('User ID mismatch');
            }

            // Move from pending to approved (ATOMIC)
            await db.query(
                `UPDATE users 
                 SET balance = balance + $1, 
                     pending_balance = pending_balance - $1,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2`,
                [rewardAmount, userId]
            );

            await db.query('COMMIT');

            console.log(`Approved ${rewardAmount} OORT for user ${userId} (submission ${submissionId})`);

            return rewardAmount;
        } catch (error) {
            await db.query('ROLLBACK');
            console.error('Error approving reward:', error);
            throw error;
        }
    }

    /**
     * Remove reward from pending balance
     * Called when admin rejects submission
     */
    async rejectReward(userId: number, submissionId: number): Promise<number> {
        const result = await db.query(
            'SELECT reward_amount, user_id FROM submissions WHERE id = $1',
            [submissionId]
        );

        if (result.rows.length === 0) {
            throw new Error('Submission not found');
        }

        const submission = result.rows[0];
        const rewardAmount = parseFloat(submission.reward_amount);

        // Verify user ID matches
        if (submission.user_id !== userId) {
            throw new Error('User ID mismatch');
        }

        await db.query(
            'UPDATE users SET pending_balance = pending_balance - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [rewardAmount, userId]
        );

        console.log(`Rejected ${rewardAmount} OORT for user ${userId} (submission ${submissionId})`);

        return rewardAmount;
    }

    /**
     * Verify balance integrity
     * Ensures pending_balance matches sum of pending submissions
     */
    async verifyBalanceIntegrity(userId: number): Promise<{
        isValid: boolean;
        pendingBalance: number;
        calculatedPending: number;
        difference: number;
    }> {
        const result = await db.query(
            `SELECT 
                u.pending_balance,
                COALESCE(SUM(s.reward_amount), 0) as calculated_pending
             FROM users u
             LEFT JOIN submissions s ON s.user_id = u.id AND s.status = 'pending'
             WHERE u.id = $1
             GROUP BY u.id, u.pending_balance`,
            [userId]
        );

        if (result.rows.length === 0) {
            return {
                isValid: false,
                pendingBalance: 0,
                calculatedPending: 0,
                difference: 0
            };
        }

        const { pending_balance, calculated_pending } = result.rows[0];
        const pendingBal = parseFloat(pending_balance);
        const calcPending = parseFloat(calculated_pending);
        const diff = Math.abs(pendingBal - calcPending);

        return {
            isValid: diff < 0.01, // Allow for floating point precision
            pendingBalance: pendingBal,
            calculatedPending: calcPending,
            difference: diff
        };
    }

    /**
     * Fix balance integrity for a user
     * Recalculates pending_balance from pending submissions
     */
    async fixBalanceIntegrity(userId: number): Promise<void> {
        const result = await db.query(
            `SELECT COALESCE(SUM(reward_amount), 0) as calculated_pending
             FROM submissions
             WHERE user_id = $1 AND status = 'pending'`,
            [userId]
        );

        const calculatedPending = parseFloat(result.rows[0].calculated_pending);

        await db.query(
            'UPDATE users SET pending_balance = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [calculatedPending, userId]
        );

        console.log(`Fixed pending balance for user ${userId}: ${calculatedPending} OORT`);
    }

    /**
     * Get user balance breakdown
     * Returns approved, pending, and total balances
     */
    async getBalanceBreakdown(userId: number): Promise<{
        approved: number;
        pending: number;
        total: number;
        pendingCount: number;
    }> {
        const result = await db.query(
            `SELECT 
                u.balance as approved,
                u.pending_balance as pending,
                (u.balance + u.pending_balance) as total,
                COUNT(s.id) as pending_count
             FROM users u
             LEFT JOIN submissions s ON s.user_id = u.id AND s.status = 'pending'
             WHERE u.id = $1
             GROUP BY u.id, u.balance, u.pending_balance`,
            [userId]
        );

        if (result.rows.length === 0) {
            return {
                approved: 0,
                pending: 0,
                total: 0,
                pendingCount: 0
            };
        }

        const row = result.rows[0];
        return {
            approved: parseFloat(row.approved),
            pending: parseFloat(row.pending),
            total: parseFloat(row.total),
            pendingCount: parseInt(row.pending_count)
        };
    }
}

export const rewardService = new RewardService();
