import TelegramBot from 'node-telegram-bot-api';
import { config } from '../../config';
import { db } from '../../database';
import { userService } from '../../services/userService';
import { progressionService } from '../../services/progressionService';

// ─── Permission Guard ─────────────────────────────────────────────────────────

function isAdmin(telegramId: number): boolean {
    return config.telegram.adminIds.includes(telegramId);
}

// ─── Shared: Log Admin Action ─────────────────────────────────────────────────
// Uses admin_telegram_id (BIGINT, no FK) to avoid FK mismatch with users.id.
// target_user_id is the internal DB user id (correct FK reference).

async function logAdminAction(
    adminTelegramId: number,
    actionType: string,
    targetUserId: number,
    details: object
): Promise<void> {
    try {
        await db.query(
            `INSERT INTO admin_logs (admin_telegram_id, action_type, target_user_id, details)
             VALUES ($1, $2, $3, $4)`,
            [adminTelegramId, actionType, targetUserId, JSON.stringify(details)]
        );
    } catch (err) {
        console.error('[AdminLog] Failed to write admin log:', err);
    }
}

// ─── Shared: Build Submission Card ───────────────────────────────────────────

function buildSubmissionCard(sub: any): string {
    const type = sub.submission_type === 'video' ? '📹 Video' : '🎤 Voice';
    const date = new Date(sub.created_at).toUTCString();
    const reward = parseFloat(sub.reward_amount || 0).toFixed(2);

    return (
        `*Submission #${sub.id}*\n` +
        `${type} | 💰 ${reward} OORT\n` +
        `👤 ${sub.first_name || 'Unknown'} (@${sub.username || 'none'})\n` +
        `🆔 Telegram ID: \`${sub.telegram_id}\`\n` +
        `⏱ Duration: ${sub.duration_seconds ?? '?'}s\n` +
        `📅 Submitted: ${date}\n` +
        `🔗 [View File](${sub.file_url})`
    );
}

// ─── /admin_help ─────────────────────────────────────────────────────────────

export async function adminHelpCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const message =
        `🛡 *Admin Command Reference*\n\n` +
        `*Review Queue*\n` +
        `/admin_pending — List pending submissions (paginated)\n` +
        `/admin_review [id] — View single submission with Approve/Reject buttons\n\n` +
        `*Quick Actions*\n` +
        `/approve [id] — Approve a submission\n` +
        `/reject [id] [reason] — Reject a submission with reason\n\n` +
        `*User Management*\n` +
        `/ban [telegram_id] [reason] — Ban a user\n\n` +
        `*Statistics*\n` +
        `/stats_admin — System-wide statistics\n\n` +
        `💡 Tip: Use /admin_pending to get inline Approve/Reject buttons directly on each card.`;

    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
}

// ─── /admin_pending [page] ────────────────────────────────────────────────────

const PENDING_PAGE_SIZE = 5;

export async function adminPendingCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const args = msg.text?.split(' ') || [];
    const page = Math.max(1, parseInt(args[1] || '1') || 1);
    const offset = (page - 1) * PENDING_PAGE_SIZE;

    // Total count
    const countResult = await db.query(
        `SELECT COUNT(*) as count FROM submissions WHERE status = 'pending'`
    );
    const totalCount = parseInt(countResult.rows[0].count);

    if (totalCount === 0) {
        await bot.sendMessage(chatId, '✅ No pending submissions! Queue is clear.');
        return;
    }

    const totalPages = Math.ceil(totalCount / PENDING_PAGE_SIZE);

    // Fetch page
    const result = await db.query(
        `SELECT s.id, s.submission_type, s.file_url, s.duration_seconds,
                s.reward_amount, s.created_at,
                u.telegram_id, u.username, u.first_name
         FROM submissions s
         JOIN users u ON s.user_id = u.id
         WHERE s.status = 'pending'
         ORDER BY s.created_at ASC
         LIMIT $1 OFFSET $2`,
        [PENDING_PAGE_SIZE, offset]
    );

    await bot.sendMessage(
        chatId,
        `📋 *Pending Submissions* — Page ${page}/${totalPages} (${totalCount} total)\n\nSending ${result.rows.length} card(s)…`,
        { parse_mode: 'Markdown' }
    );

    // Send each submission as its own message with inline buttons
    for (const sub of result.rows) {
        const card = buildSubmissionCard(sub);

        const keyboard: TelegramBot.InlineKeyboardMarkup = {
            inline_keyboard: [
                [
                    { text: '✅ Approve', callback_data: `admin_approve_${sub.id}` },
                    { text: '❌ Reject', callback_data: `admin_reject_prompt_${sub.id}` },
                ],
                [
                    { text: '🔍 Full Review', callback_data: `admin_review_${sub.id}` },
                ],
            ],
        };

        try {
            await bot.sendMessage(chatId, card, {
                parse_mode: 'Markdown',
                reply_markup: keyboard,
                disable_web_page_preview: true,
            });
        } catch (err) {
            console.error(`[AdminPending] Failed to send card for submission ${sub.id}:`, err);
        }
    }

    // Pagination controls
    const navButtons: TelegramBot.InlineKeyboardButton[] = [];
    if (page > 1) navButtons.push({ text: '⬅️ Previous', callback_data: `admin_pending_page_${page - 1}` });
    if (page < totalPages) navButtons.push({ text: 'Next ➡️', callback_data: `admin_pending_page_${page + 1}` });

    if (navButtons.length > 0) {
        await bot.sendMessage(chatId, `Page ${page}/${totalPages}`, {
            reply_markup: { inline_keyboard: [navButtons] },
        });
    }
}

// ─── /admin_review [submission_id] ───────────────────────────────────────────

export async function adminReviewCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const args = msg.text?.split(' ') || [];
    if (args.length < 2) {
        await bot.sendMessage(chatId, '❌ Usage: /admin_review [submission_id]');
        return;
    }

    const submissionId = parseInt(args[1]);
    if (isNaN(submissionId)) {
        await bot.sendMessage(chatId, '❌ Invalid submission ID.');
        return;
    }

    await sendReviewCard(bot, chatId, submissionId);
}

// ─── Shared: Send Review Card ─────────────────────────────────────────────────

export async function sendReviewCard(
    bot: TelegramBot,
    chatId: number,
    submissionId: number
): Promise<void> {
    const result = await db.query(
        `SELECT s.id, s.submission_type, s.file_url, s.duration_seconds,
                s.reward_amount, s.status, s.created_at,
                u.telegram_id, u.username, u.first_name
         FROM submissions s
         JOIN users u ON s.user_id = u.id
         WHERE s.id = $1`,
        [submissionId]
    );

    if (result.rows.length === 0) {
        await bot.sendMessage(chatId, `❌ Submission #${submissionId} not found.`);
        return;
    }

    const sub = result.rows[0];
    const card = buildSubmissionCard(sub);

    if (sub.status !== 'pending') {
        await bot.sendMessage(
            chatId,
            `${card}\n\n⚠️ Status: *${sub.status.toUpperCase()}* — already reviewed.`,
            { parse_mode: 'Markdown', disable_web_page_preview: true }
        );
        return;
    }

    const keyboard: TelegramBot.InlineKeyboardMarkup = {
        inline_keyboard: [
            [
                { text: '✅ Approve', callback_data: `admin_approve_${sub.id}` },
                { text: '❌ Reject', callback_data: `admin_reject_prompt_${sub.id}` },
            ],
        ],
    };

    await bot.sendMessage(chatId, card, {
        parse_mode: 'Markdown',
        reply_markup: keyboard,
        disable_web_page_preview: true,
    });
}

// ─── /approve [submission_id] ─────────────────────────────────────────────────

export async function adminApproveCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const args = msg.text?.split(' ') || [];
    if (args.length < 2) {
        await bot.sendMessage(chatId, '❌ Usage: /approve [submission_id]');
        return;
    }

    const submissionId = parseInt(args[1]);
    if (isNaN(submissionId)) {
        await bot.sendMessage(chatId, '❌ Invalid submission ID.');
        return;
    }

    await executeApprove(bot, chatId, telegramId, submissionId);
}

// ─── /reject [submission_id] [reason] ────────────────────────────────────────

export async function adminRejectCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const args = msg.text?.split(' ') || [];
    if (args.length < 3) {
        await bot.sendMessage(chatId, '❌ Usage: /reject [submission_id] [reason]');
        return;
    }

    const submissionId = parseInt(args[1]);
    if (isNaN(submissionId)) {
        await bot.sendMessage(chatId, '❌ Invalid submission ID.');
        return;
    }
    const reason = args.slice(2).join(' ');
    await executeReject(bot, chatId, telegramId, submissionId, reason);
}

// ─── Core: Execute Approve ───────────────────────────────────────────────────
// FULLY ATOMIC: status + balance transfer in one BEGIN/COMMIT.
// DOUBLE-CLICK SAFE: SELECT FOR UPDATE locks the row before status check.
// NON-FINANCIAL STEPS (progression, notifications) run after commit in
// isolated try/catch — a failure there never corrupts financial data.

export async function executeApprove(
    bot: TelegramBot,
    chatId: number,
    adminTelegramId: number,
    submissionId: number
): Promise<void> {

    let submission: any = null;
    let rewardAmount = 0;

    // ── Phase 1: Atomic financial transaction ──────────────────────────────
    try {
        await db.query('BEGIN');

        // Lock the row — prevents concurrent double-approval from button spam
        const lockResult = await db.query(
            `SELECT s.*, u.telegram_id as user_telegram_id, u.first_name
             FROM submissions s
             JOIN users u ON s.user_id = u.id
             WHERE s.id = $1
             FOR UPDATE`,
            [submissionId]
        );

        if (lockResult.rows.length === 0) {
            await db.query('ROLLBACK');
            await bot.sendMessage(chatId, `Submission #${submissionId} not found.`);
            return;
        }

        submission = lockResult.rows[0];

        // Idempotency check — inside the lock
        if (submission.status !== 'pending') {
            await db.query('ROLLBACK');
            await bot.sendMessage(
                chatId,
                `Submission #${submissionId} is already: ${submission.status}`
            );
            return;
        }

        // Mark approved
        await db.query(
            `UPDATE submissions
             SET status = 'approved', reviewed_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [submissionId]
        );

        // Read reward amount
        rewardAmount = parseFloat(String(submission.reward_amount)) || 0;

        // Transfer: pending_balance -> balance (GREATEST prevents negative)
        await db.query(
            `UPDATE users
             SET balance = balance + $1,
                 pending_balance = GREATEST(pending_balance - $1, 0),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [rewardAmount, submission.user_id]
        );

        // Log inside transaction for consistency
        await db.query(
            `INSERT INTO admin_logs (admin_telegram_id, action_type, target_user_id, details)
             VALUES ($1, 'APPROVE_SUBMISSION', $2, $3)`,
            [
                adminTelegramId,
                submission.user_id,
                JSON.stringify({ submission_id: submissionId, reward_amount: rewardAmount }),
            ]
        );

        await db.query('COMMIT');

    } catch (txError) {
        try { await db.query('ROLLBACK'); } catch (_) { }
        console.error('[AdminApprove] Transaction failed, rolled back:', txError);
        await bot.sendMessage(
            chatId,
            `Failed to approve submission #${submissionId}. No data was changed.\n` +
            `Error: ${txError instanceof Error ? txError.message : 'Unknown error'}`
        );
        return;
    }

    // ── Phase 2: Post-commit progression (non-financial, isolated) ─────────
    let unlockedAchievements: string[] = [];
    try {
        await progressionService.updateOnApproval(submission.user_id);
        unlockedAchievements = await progressionService.checkAchievements(submission.user_id);
    } catch (progError) {
        // Non-critical: money already moved, just log it
        console.error('[AdminApprove] Progression update failed (non-critical):', progError);
    }

    // ── Phase 3: Notifications (plain text — no Markdown entity errors) ────
    const achievementNote = unlockedAchievements.length > 0
        ? `\nAchievements unlocked: ${unlockedAchievements.length}`
        : '';

    await bot.sendMessage(
        chatId,
        `Submission #${submissionId} APPROVED\n\n${rewardAmount} OORT transferred to user balance.${achievementNote}`
    );

    let userMessage =
        `Your submission has been approved!\n\n` +
        `${rewardAmount} OORT has been added to your balance.\n\n` +
        `Thank you for your contribution! Use /start to check your updated stats.`;

    if (unlockedAchievements.length > 0) {
        userMessage += `\n\nNew achievements unlocked!`;
        for (const achievementKey of unlockedAchievements) {
            try {
                const achResult = await db.query(
                    `SELECT title, icon FROM achievements WHERE achievement_key = $1`,
                    [achievementKey]
                );
                if (achResult.rows.length > 0) {
                    const ach = achResult.rows[0];
                    userMessage += `\n${String(ach.icon ?? '')} ${String(ach.title ?? achievementKey)}`;
                }
            } catch (_) { }
        }
    }

    try {
        await bot.sendMessage(submission.user_telegram_id, userMessage);
    } catch (notifyErr) {
        console.error(`[AdminApprove] Failed to notify user ${submission.user_telegram_id}:`, notifyErr);
    }
}

// ─── Core: Execute Reject ─────────────────────────────────────────────────────
// FULLY ATOMIC: status + pending_balance deduction in one BEGIN/COMMIT.
// DOUBLE-CLICK SAFE: SELECT FOR UPDATE locks the row before status check.

export async function executeReject(
    bot: TelegramBot,
    chatId: number,
    adminTelegramId: number,
    submissionId: number,
    reason: string
): Promise<void> {

    let submission: any = null;
    let rewardAmount = 0;

    // ── Phase 1: Atomic financial transaction ────────────────────────────────
    try {
        await db.query('BEGIN');

        // Lock the row — prevents concurrent double-reject
        const lockResult = await db.query(
            `SELECT s.*, u.telegram_id as user_telegram_id, u.first_name
             FROM submissions s
             JOIN users u ON s.user_id = u.id
             WHERE s.id = $1
             FOR UPDATE`,
            [submissionId]
        );

        if (lockResult.rows.length === 0) {
            await db.query('ROLLBACK');
            await bot.sendMessage(chatId, `Submission #${submissionId} not found.`);
            return;
        }

        submission = lockResult.rows[0];

        // Idempotency check — inside the lock
        if (submission.status !== 'pending') {
            await db.query('ROLLBACK');
            await bot.sendMessage(
                chatId,
                `Submission #${submissionId} is already: ${submission.status}`
            );
            return;
        }

        // Mark rejected with reason
        await db.query(
            `UPDATE submissions
             SET status = 'rejected', rejection_reason = $1, reviewed_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [reason, submissionId]
        );

        // Read reward amount
        rewardAmount = parseFloat(String(submission.reward_amount)) || 0;

        // Remove from pending balance (GREATEST prevents going negative)
        await db.query(
            `UPDATE users
             SET pending_balance = GREATEST(pending_balance - $1, 0),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [rewardAmount, submission.user_id]
        );

        // Log inside transaction for consistency
        await db.query(
            `INSERT INTO admin_logs (admin_telegram_id, action_type, target_user_id, details)
             VALUES ($1, 'REJECT_SUBMISSION', $2, $3)`,
            [
                adminTelegramId,
                submission.user_id,
                JSON.stringify({ submission_id: submissionId, reason, reward_amount: rewardAmount }),
            ]
        );

        await db.query('COMMIT');

    } catch (txError) {
        try { await db.query('ROLLBACK'); } catch (_) { }
        console.error('[AdminReject] Transaction failed, rolled back:', txError);
        await bot.sendMessage(
            chatId,
            `Failed to reject submission #${submissionId}. No data was changed.\n` +
            `Error: ${txError instanceof Error ? txError.message : 'Unknown error'}`
        );
        return;
    }

    // ── Phase 2: Post-commit progression (non-financial, isolated) ───────────
    try {
        await progressionService.updateOnRejection(submission.user_id);
    } catch (progError) {
        console.error('[AdminReject] Progression update failed (non-critical):', progError);
    }

    // ── Phase 3: Notifications (plain text — avoids Markdown crash on reason) ─
    await bot.sendMessage(
        chatId,
        `Submission #${submissionId} REJECTED\n\nReason: ${reason}\n${rewardAmount} OORT removed from pending balance.`
    );

    try {
        await bot.sendMessage(
            submission.user_telegram_id,
            `Your submission was rejected.\n\nReason: ${reason}\n\nPlease review the requirements and try again.\nUse /tasks to see available tasks.`
        );
    } catch (notifyErr) {
        console.error(`[AdminReject] Failed to notify user ${submission.user_telegram_id}:`, notifyErr);
    }
}

// ─── /ban [telegram_id] [reason] ─────────────────────────────────────────────

export async function adminBanCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const args = msg.text?.split(' ') || [];
    if (args.length < 3) {
        await bot.sendMessage(chatId, '❌ Usage: /ban [telegram_id] [reason]');
        return;
    }

    const targetTelegramId = parseInt(args[1]);
    const reason = args.slice(2).join(' ');

    const user = await userService.findByTelegramId(targetTelegramId);
    if (!user) {
        await bot.sendMessage(chatId, '❌ User not found.');
        return;
    }

    await userService.banUser(user.id, reason, telegramId);

    await logAdminAction(telegramId, 'BAN_USER', user.id, { reason });

    await bot.sendMessage(
        chatId,
        `🚫 User ${user.first_name} (\`${targetTelegramId}\`) has been banned.\n\nReason: ${reason}`,
        { parse_mode: 'Markdown' }
    );

    try {
        await bot.sendMessage(
            targetTelegramId,
            `🚫 *Your account has been banned*\n\nReason: ${reason}\n\nIf you believe this is a mistake, please contact support.`,
            { parse_mode: 'Markdown' }
        );
    } catch (err) {
        console.error('[AdminBan] Failed to notify user:', err);
    }
}

// ─── /stats_admin ─────────────────────────────────────────────────────────────

export async function adminStatsCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    if (!isAdmin(telegramId)) {
        await bot.sendMessage(chatId, '❌ Unauthorized. Admin only.');
        return;
    }

    const today = new Date().toISOString().split('T')[0];

    const [totalUsers, pendingSubmissions, todaySubmissions, totalEarnings, totalWithdrawals] =
        await Promise.all([
            db.query('SELECT COUNT(*) as count FROM users'),
            db.query("SELECT COUNT(*) as count FROM submissions WHERE status = 'pending'"),
            db.query('SELECT COUNT(*) as count FROM submissions WHERE DATE(created_at) = $1', [today]),
            db.query('SELECT COALESCE(SUM(balance), 0) as total FROM users'),
            db.query("SELECT COALESCE(SUM(amount), 0) as total FROM withdrawals WHERE status = 'completed'"),
        ]);

    const message =
        `📊 *Admin Statistics*\n\n` +
        `*Users:*\n` +
        `Total: ${totalUsers.rows[0].count}\n\n` +
        `*Submissions:*\n` +
        `⏳ Pending: ${pendingSubmissions.rows[0].count}\n` +
        `📅 Today: ${todaySubmissions.rows[0].count}\n\n` +
        `*Financials:*\n` +
        `💰 Total Balance: ${parseFloat(totalEarnings.rows[0].total).toFixed(2)} OORT\n` +
        `💸 Total Paid Out: ${parseFloat(totalWithdrawals.rows[0].total).toFixed(2)} OORT\n\n` +
        `Use /admin_pending to review submissions.\n` +
        `Use /admin_help for all commands.`;

    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
}
