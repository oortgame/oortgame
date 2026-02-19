import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { rewardService } from '../../services/rewardService';
import { db } from '../../database';
import { config } from '../../config';
import { getMainMenuKeyboard, getBackButton, getMainMenuMessage } from '../menus/mainMenu';
// linkDataHub functions are loaded via dynamic import inside handleDataHubStartLink

// ── Admin reject-reason state ─────────────────────────────────────────────────
// Maps adminTelegramId → submissionId awaiting a rejection reason reply.
const pendingRejectState = new Map<number, number>();

export function getAdminPendingRejectState(): Map<number, number> {
    return pendingRejectState;
}

/**
 * Callback Query Router
 * Handles ALL inline button interactions — no dead callbacks.
 */
export async function handleCallbackQuery(
    bot: TelegramBot,
    query: TelegramBot.CallbackQuery
): Promise<void> {
    const chatId = query.message!.chat.id;
    const messageId = query.message!.message_id;
    const data = query.data!;
    const telegramId = query.from.id;

    try {
        // Answer callback to remove loading state
        await bot.answerCallbackQuery(query.id);

        // ── No-op button (e.g. "All Done!" placeholder) ──────────────────────
        if (data === 'noop') {
            return;
        }

        // ── Withdraw cancel (no user lookup needed) ───────────────────────────
        if (data === 'withdraw_cancel') {
            try { await bot.deleteMessage(chatId, messageId); } catch (_) { }
            await bot.sendMessage(chatId, '❌ Transfer cancelled.');
            return;
        }

        // Get user for all other actions
        const user = await userService.findByTelegramId(telegramId);
        if (!user) {
            await bot.sendMessage(chatId, 'Please use /start first to register.');
            return;
        }

        // ── Main menu routes ──────────────────────────────────────────────────
        if (data === 'menu_main') {
            await handleMainMenu(bot, chatId, messageId, user);
            return;
        }
        if (data === 'menu_tasks') {
            await handleTasksMenu(bot, chatId, messageId, user);
            return;
        }
        if (data === 'menu_stats') {
            await handleStatsMenu(bot, chatId, messageId, user);
            return;
        }
        if (data === 'menu_balance') {
            await handleBalanceMenu(bot, chatId, messageId, user);
            return;
        }
        if (data === 'menu_history') {
            await handleHistoryMenu(bot, chatId, messageId, user, 1);
            return;
        }
        if (data === 'menu_datahub') {
            await handleDataHubMenu(bot, chatId, messageId, user);
            return;
        }
        if (data === 'menu_withdraw') {
            await handleWithdrawMenu(bot, chatId, messageId, user);
            return;
        }

        // ── DataHub linking flow ──────────────────────────────────────────────
        if (data === 'datahub_start_link') {
            await handleDataHubStartLink(bot, chatId, user);
            return;
        }

        // ── Task callbacks ────────────────────────────────────────────────────
        if (data === 'task_video') {
            await handleVideoTaskCallback(bot, chatId, user.id);
            return;
        }
        if (data === 'task_voice') {
            await handleVoiceTaskCallback(bot, chatId, user.id);
            return;
        }
        if (data === 'task_question') {
            const { showAdAndQuestion } = await import('./questionHandler');
            await showAdAndQuestion(bot, chatId, user.id);
            return;
        }

        // ── Ad watched callback ───────────────────────────────────────────────
        if (data.startsWith('ad_watched_')) {
            const { handleAdWatched } = await import('./questionHandler');
            await handleAdWatched(bot, query);
            return;
        }

        // ── Question answer callback ──────────────────────────────────────────
        if (data.startsWith('question_')) {
            const { handleQuestionAnswer } = await import('./questionHandler');
            await handleQuestionAnswer(bot, query);
            return;
        }

        // ── Withdraw confirm callback ─────────────────────────────────────────
        if (data.startsWith('withdraw_confirm_')) {
            const { handleWithdrawConfirm } = await import('./withdrawHandler');
            await handleWithdrawConfirm(bot, query);
            return;
        }

        // ── History pagination ────────────────────────────────────────────────
        if (data.startsWith('history_page_')) {
            const page = parseInt(data.replace('history_page_', ''));
            if (!isNaN(page)) {
                await handleHistoryMenu(bot, chatId, messageId, user, page);
            }
            return;
        }

        // ── Admin: pending page navigation ────────────────────────────────────
        if (data.startsWith('admin_pending_page_')) {
            const page = parseInt(data.replace('admin_pending_page_', ''));
            if (!isNaN(page)) {
                const { adminPendingCommand } = await import('../commands/admin');
                // Synthesize a fake message with the page arg so we can reuse the command
                const fakeMsg = { ...query.message!, from: query.from, text: `/admin_pending ${page}` } as TelegramBot.Message;
                await adminPendingCommand(bot, fakeMsg);
            }
            return;
        }

        // ── Admin: inline approve ─────────────────────────────────────────────
        if (data.startsWith('admin_approve_')) {
            const submissionId = parseInt(data.replace('admin_approve_', ''));
            if (!isNaN(submissionId)) {
                const { executeApprove } = await import('../commands/admin');
                await executeApprove(bot, chatId, telegramId, submissionId);
            }
            return;
        }

        // ── Admin: inline reject prompt ───────────────────────────────────────
        if (data.startsWith('admin_reject_prompt_')) {
            const submissionId = parseInt(data.replace('admin_reject_prompt_', ''));
            if (!isNaN(submissionId)) {
                pendingRejectState.set(telegramId, submissionId);
                await bot.sendMessage(
                    chatId,
                    `❌ *Reject Submission #${submissionId}*\n\nPlease reply with the rejection reason now.\n\n_Your next message will be used as the reason._`,
                    { parse_mode: 'Markdown' }
                );
            }
            return;
        }

        // ── Admin: inline review card ─────────────────────────────────────────
        if (data.startsWith('admin_review_')) {
            const submissionId = parseInt(data.replace('admin_review_', ''));
            if (!isNaN(submissionId)) {
                const { sendReviewCard } = await import('../commands/admin');
                await sendReviewCard(bot, chatId, submissionId);
            }
            return;
        }

        // ── Fallback: log but don't crash the user ────────────────────────────
        console.warn(`[CallbackHandler] Unhandled callback data: "${data}" from user ${telegramId}`);
        await bot.sendMessage(chatId, '⚠️ This button is no longer active. Please use /start to refresh.');

    } catch (error) {
        console.error('Error handling callback query:', error);
        try {
            await bot.answerCallbackQuery(query.id, {
                text: '❌ An error occurred. Please try again.',
                show_alert: true
            });
        } catch (_) { }
    }
}

/**
 * Main Menu Handler
 */
async function handleMainMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any
): Promise<void> {
    await bot.editMessageText(
        getMainMenuMessage(user.first_name || 'User'),
        {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: getMainMenuKeyboard()
        }
    );
}

/**
 * Tasks Menu Handler — shows status with cooldown info
 */
async function handleTasksMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any
): Promise<void> {
    const now = new Date();
    const today = now.toISOString().split('T')[0];

    // Midnight reset time (next day 00:00 UTC)
    const tomorrow = new Date(now);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    tomorrow.setUTCHours(0, 0, 0, 0);
    const msUntilReset = tomorrow.getTime() - now.getTime();
    const hoursLeft = Math.floor(msUntilReset / 3600000);
    const minutesLeft = Math.floor((msUntilReset % 3600000) / 60000);
    const resetLabel = `${hoursLeft}h ${minutesLeft}m`;

    // Check submissions today
    const videoResult = await db.query(
        `SELECT COUNT(*) as count FROM submissions 
         WHERE user_id = $1 AND submission_type = 'video' AND DATE(created_at) = $2`,
        [user.id, today]
    );

    const voiceResult = await db.query(
        `SELECT COUNT(*) as count FROM submissions 
         WHERE user_id = $1 AND submission_type = 'voice' AND DATE(created_at) = $2`,
        [user.id, today]
    );

    const questionResult = await db.query(
        `SELECT COUNT(*) as count FROM question_attempts 
         WHERE user_id = $1 AND attempt_date = $2`,
        [user.id, today]
    );

    const videoCount = parseInt(videoResult.rows[0].count);
    const voiceCount = parseInt(voiceResult.rows[0].count);
    const questionCount = parseInt(questionResult.rows[0].count);

    const videoStatus = videoCount > 0
        ? `✅ Completed – resets in ${resetLabel}`
        : '📹 Available';
    const voice1Status = voiceCount >= 1
        ? `✅ Completed – resets in ${resetLabel}`
        : '🎤 Available';
    const voice2Status = voiceCount >= 2
        ? `✅ Completed – resets in ${resetLabel}`
        : voiceCount >= 1 ? '🎤 Available' : '🔒 Complete Voice 1 first';
    const questionStatus = questionCount >= 3
        ? `✅ All attempts used – resets in ${resetLabel}`
        : `❓ ${questionCount}/3 attempts used`;

    const message = `📋 *Daily Tasks*\n\n` +
        `*Video Contribution* — 9.00 OORT\n` +
        `${videoStatus}\n\n` +
        `*Voice Contribution 1* — 6.00 OORT\n` +
        `${voice1Status}\n\n` +
        `*Voice Contribution 2* — 6.00 OORT\n` +
        `${voice2Status}\n\n` +
        `*DataHub Questions* — Earn Tickets\n` +
        `${questionStatus}\n\n` +
        `💡 *How to submit:*\n` +
        `• Video: Record and send a 10-20 second video\n` +
        `• Voice: Record and send a 10-20 second voice message\n\n` +
        `All submissions are reviewed by admins before rewards are approved.\n\n` +
        `🔄 Tasks reset daily at midnight UTC.`;

    // Build action buttons only for available tasks
    const buttons: TelegramBot.InlineKeyboardButton[][] = [];

    if (videoCount === 0) {
        buttons.push([{ text: '📹 Start Video Contribution', callback_data: 'task_video' }]);
    }
    if (voiceCount < 2) {
        buttons.push([{ text: `🎤 Start Voice Contribution ${voiceCount + 1}`, callback_data: 'task_voice' }]);
    }
    if (questionCount < 3) {
        buttons.push([{ text: `❓ DataHub Question (${questionCount}/3)`, callback_data: 'task_question' }]);
    }

    buttons.push([{ text: '🏠 Main Menu', callback_data: 'menu_main' }]);

    await bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: buttons }
    });
}

/**
 * Stats Menu Handler
 */
async function handleStatsMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any
): Promise<void> {
    // Get user progression
    const progressionResult = await db.query(
        `SELECT * FROM user_progression WHERE user_id = $1`,
        [user.id]
    );

    const progression = progressionResult.rows[0];

    if (!progression) {
        await bot.editMessageText(
            '📊 *Your Stats*\n\nNo progression data yet. Start contributing to build your stats!',
            {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: 'Markdown',
                reply_markup: getBackButton()
            }
        );
        return;
    }

    // Get achievements count
    const achievementsResult = await db.query(
        `SELECT COUNT(*) as count FROM user_achievements WHERE user_id = $1`,
        [user.id]
    );

    const achievementsCount = parseInt(achievementsResult.rows[0].count);

    // Calculate level progress
    const levelThresholds = [0, 5, 15, 30, 50, 100, 200];
    const currentLevel = progression.level;
    const nextLevel = currentLevel < 7 ? currentLevel + 1 : 7;
    const currentThreshold = levelThresholds[currentLevel - 1] || 0;
    const nextThreshold = levelThresholds[nextLevel - 1] || 200;
    const progress = progression.total_approved_contributions - currentThreshold;
    const needed = nextThreshold - currentThreshold;
    const percentage = currentLevel < 7 ? Math.floor((progress / needed) * 100) : 100;

    const levelTitles = ['', 'Newcomer', 'Contributor', 'Regular', 'Dedicated', 'Expert', 'Master', 'Legend'];

    const message = `📊 *Your Stats*\n\n` +
        `🏆 *Level ${currentLevel}: ${levelTitles[currentLevel] || 'Unknown'}*\n` +
        `${currentLevel < 7 ? `Progress: ${percentage}% (${progress}/${needed})\n` : '🎉 Max Level!\n'}` +
        `\n` +
        `✅ *Contributions*\n` +
        `Approved: ${progression.total_approved_contributions}\n` +
        `Rejected: ${progression.total_rejected_contributions}\n` +
        `Approval Rate: ${progression.total_approved_contributions + progression.total_rejected_contributions > 0
            ? Math.floor((progression.total_approved_contributions / (progression.total_approved_contributions + progression.total_rejected_contributions)) * 100)
            : 0}%\n\n` +
        `🔥 *Streaks*\n` +
        `Current: ${progression.current_streak} days\n` +
        `Longest: ${progression.longest_streak} days\n\n` +
        `🏅 *Achievements*\n` +
        `Unlocked: ${achievementsCount}/14`;

    await bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        reply_markup: getBackButton()
    });
}

/**
 * Balance Menu Handler
 */
async function handleBalanceMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any
): Promise<void> {
    const balanceBreakdown = await rewardService.getBalanceBreakdown(user.id);

    const withdrawalThreshold = config.earnings.minWithdrawalAmount;
    const progressToWithdrawal = Math.min((balanceBreakdown.approved / withdrawalThreshold) * 100, 100);
    const progressBar = generateProgressBar(progressToWithdrawal);

    const message = `💰 *Your Balance*\n\n` +
        `✅ *Approved Balance*\n` +
        `${balanceBreakdown.approved.toFixed(2)} OORT\n` +
        `(Withdrawable)\n\n` +
        `⏳ *Pending Balance*\n` +
        `${balanceBreakdown.pending.toFixed(2)} OORT\n` +
        `(${balanceBreakdown.pendingCount} submissions under review)\n\n` +
        `📊 *Total Earned*\n` +
        `${balanceBreakdown.total.toFixed(2)} OORT\n\n` +
        `💸 *Withdrawal Progress*\n` +
        `${progressBar} ${progressToWithdrawal.toFixed(0)}%\n` +
        `${balanceBreakdown.approved.toFixed(2)} / ${withdrawalThreshold.toFixed(2)} OORT\n\n` +
        `${balanceBreakdown.approved >= withdrawalThreshold
            ? '✅ You can withdraw! Use the Withdraw menu.'
            : `💡 ${(withdrawalThreshold - balanceBreakdown.approved).toFixed(2)} OORT more to withdraw.`}`;

    await bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        reply_markup: getBackButton()
    });
}

/**
 * History Menu Handler
 */
async function handleHistoryMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any,
    page: number
): Promise<void> {
    const pageSize = 5;
    const offset = (page - 1) * pageSize;

    // Get total count
    const countResult = await db.query(
        `SELECT COUNT(*) as count FROM submissions WHERE user_id = $1`,
        [user.id]
    );
    const totalCount = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalCount / pageSize) || 1;

    // Get submissions for current page
    const submissionsResult = await db.query(
        `SELECT * FROM submissions 
         WHERE user_id = $1 
         ORDER BY created_at DESC 
         LIMIT $2 OFFSET $3`,
        [user.id, pageSize, offset]
    );

    if (submissionsResult.rows.length === 0) {
        const message = `📜 *Contribution History*\n\n` +
            `No contributions yet.\n\n` +
            `Start submitting videos and voice messages to earn OORT!`;

        await bot.editMessageText(message, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: getBackButton()
        });
        return;
    }

    let message = `📜 *Contribution History*\n\n` +
        `Page ${page}/${totalPages} (${totalCount} total)\n\n`;

    for (const submission of submissionsResult.rows) {
        const statusEmoji = submission.status === 'approved' ? '✅' :
            submission.status === 'rejected' ? '❌' : '⏳';
        const typeEmoji = submission.submission_type === 'video' ? '📹' : '🎤';
        const date = new Date(submission.created_at).toLocaleDateString();

        message += `${statusEmoji} ${typeEmoji} *${submission.submission_type.toUpperCase()}*\n`;
        message += `Date: ${date}\n`;
        message += `Reward: ${submission.reward_amount} OORT\n`;
        message += `Status: ${submission.status.toUpperCase()}\n`;

        if (submission.status === 'rejected' && submission.rejection_reason) {
            message += `Reason: ${submission.rejection_reason}\n`;
        }

        message += `\n`;
    }

    // Pagination buttons
    const buttons: TelegramBot.InlineKeyboardButton[][] = [];
    const navRow: TelegramBot.InlineKeyboardButton[] = [];

    if (page > 1) {
        navRow.push({ text: '⬅️ Previous', callback_data: `history_page_${page - 1}` });
    }
    if (page < totalPages) {
        navRow.push({ text: 'Next ➡️', callback_data: `history_page_${page + 1}` });
    }

    if (navRow.length > 0) {
        buttons.push(navRow);
    }
    buttons.push([{ text: '🏠 Main Menu', callback_data: 'menu_main' }]);

    await bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: buttons }
    });
}

/**
 * DataHub Menu Handler — unified with /link_datahub command flow
 */
async function handleDataHubMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any
): Promise<void> {
    if (user.datahub_verified) {
        const message = `🔗 *DataHub Account*\n\n` +
            `✅ *Status: Connected*\n\n` +
            `Your DataHub account is linked and verified!\n\n` +
            `📧 Email: ${user.datahub_email || 'N/A'}`;

        await bot.editMessageText(message, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: getBackButton()
        });
    } else {
        const message = `🔗 *Link DataHub Account*\n\n` +
            `Link your DataHub account to unlock withdrawals and additional benefits!\n\n` +
            `*Don't have an account yet?*\n` +
            `Register using our referral link:\n` +
            `[Create DataHub Account](${config.datahub.registerUrl}?referralCode=${config.datahub.referralCode})\n\n` +
            `*Already have an account?*\n` +
            `Tap the button below to link it now.`;

        await bot.editMessageText(message, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [
                    [{ text: '🔗 Link My DataHub Account', callback_data: 'datahub_start_link' }],
                    [{ text: '🏠 Main Menu', callback_data: 'menu_main' }],
                ]
            }
        });
    }
}

/**
 * DataHub Start Link — triggers the same flow as /link_datahub command
 */
async function handleDataHubStartLink(
    bot: TelegramBot,
    chatId: number,
    user: any
): Promise<void> {
    if (user.datahub_verified) {
        await bot.sendMessage(
            chatId,
            `✅ Your DataHub account is already linked!\n\n📧 Email: ${user.datahub_email}`,
            { parse_mode: 'Markdown' }
        );
        return;
    }

    const message = `🔗 *Link DataHub Account*\n\n` +
        `To transfer your OORT Points, you need a DataHub account.\n\n` +
        `*Don't have an account?*\n` +
        `Register here:\n` +
        `${config.datahub.registerUrl}?referralCode=${config.datahub.referralCode}\n\n` +
        `*Already have an account?*\n` +
        `Please reply with your DataHub email address.\n\n` +
        `Example: user@example.com`;

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
        reply_markup: {
            force_reply: true,
        },
    });

    // Import and trigger the state machine from linkDataHub command
    const { setUserAwaitingEmail } = await import('../commands/linkDataHub');
    setUserAwaitingEmail(user.telegram_id);
}

/**
 * Withdraw Menu Handler
 */
async function handleWithdrawMenu(
    bot: TelegramBot,
    chatId: number,
    messageId: number,
    user: any
): Promise<void> {
    const withdrawalThreshold = config.earnings.minWithdrawalAmount;
    // Safely parse balance — DB may return string
    const balance = parseFloat(String(user.balance)) || 0;
    const canWithdraw = balance >= withdrawalThreshold;

    const message = canWithdraw
        ? `💸 *Withdraw OORT*\n\n` +
        `✅ *Available Balance*\n` +
        `${balance.toFixed(2)} OORT\n\n` +
        `You can withdraw your earnings!\n\n` +
        `Use the command:\n` +
        `\`/withdraw\`\n\n` +
        `Your withdrawal will be processed within 24-48 hours.`
        : `💸 *Withdraw OORT*\n\n` +
        `❌ *Insufficient Balance*\n\n` +
        `Current: ${balance.toFixed(2)} OORT\n` +
        `Required: ${withdrawalThreshold.toFixed(2)} OORT\n` +
        `Needed: ${(withdrawalThreshold - balance).toFixed(2)} OORT\n\n` +
        `Keep contributing to reach the withdrawal threshold!`;

    await bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: 'Markdown',
        reply_markup: getBackButton()
    });
}

/**
 * Video Task Callback — shows instructions and prompts user to send video
 */
async function handleVideoTaskCallback(
    bot: TelegramBot,
    chatId: number,
    userId: number
): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const existing = await db.query(
        `SELECT id FROM submissions 
         WHERE user_id = $1 AND submission_type = 'video' 
         AND DATE(created_at) = $2`,
        [userId, today]
    );

    if (existing.rows.length > 0) {
        // Calculate time until reset
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
        tomorrow.setUTCHours(0, 0, 0, 0);
        const msLeft = tomorrow.getTime() - now.getTime();
        const h = Math.floor(msLeft / 3600000);
        const m = Math.floor((msLeft % 3600000) / 60000);

        await bot.sendMessage(
            chatId,
            `✅ *Video Contribution Already Submitted*\n\nYou've completed today's video task.\n\n🕐 Available again in: *${h}h ${m}m*\n\nCome back tomorrow!`,
            { parse_mode: 'Markdown' }
        );
        return;
    }

    // Get today's task description
    const taskResult = await db.query(
        `SELECT * FROM daily_tasks 
         WHERE task_type = 'video' 
         AND task_date = $1 
         AND is_active = TRUE 
         LIMIT 1`,
        [today]
    );

    const taskDescription = taskResult.rows.length > 0
        ? taskResult.rows[0].task_description
        : 'Record yourself performing a simple everyday action.';

    const message = `📹 *Video Contribution* — 9 OORT Points\n\n` +
        `*Today's Instructions:*\n` +
        `${taskDescription}\n\n` +
        `*Requirements:*\n` +
        `• Duration: 10-20 seconds\n` +
        `• Use rear camera (not front)\n` +
        `• Face should NOT be visible\n` +
        `• Record live (no gallery uploads)\n` +
        `• Clear action matching instructions\n\n` +
        `📤 Please record and send your video now.`;

    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
}

/**
 * Voice Task Callback — shows instructions and prompts user to send voice
 */
async function handleVoiceTaskCallback(
    bot: TelegramBot,
    chatId: number,
    userId: number
): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const existing = await db.query(
        `SELECT COUNT(*) as count FROM submissions 
         WHERE user_id = $1 AND submission_type = 'voice' 
         AND DATE(created_at) = $2`,
        [userId, today]
    );

    const count = parseInt(existing.rows[0].count);

    if (count >= 2) {
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
        tomorrow.setUTCHours(0, 0, 0, 0);
        const msLeft = tomorrow.getTime() - now.getTime();
        const h = Math.floor(msLeft / 3600000);
        const m = Math.floor((msLeft % 3600000) / 60000);

        await bot.sendMessage(
            chatId,
            `✅ *Both Voice Contributions Submitted*\n\nYou've completed all voice tasks for today.\n\n🕐 Available again in: *${h}h ${m}m*\n\nCome back tomorrow!`,
            { parse_mode: 'Markdown' }
        );
        return;
    }

    // Get today's voice task text
    const taskResult = await db.query(
        `SELECT * FROM daily_tasks 
         WHERE task_type = 'voice_${count + 1}' 
         AND task_date = $1 
         AND is_active = TRUE 
         LIMIT 1`,
        [today]
    );

    const voiceText = taskResult.rows.length > 0 && taskResult.rows[0].voice_text
        ? taskResult.rows[0].voice_text
        : 'The quick brown fox jumps over the lazy dog. Artificial intelligence is transforming our world.';

    const message = `🎤 *Voice Contribution ${count + 1}* — 6 OORT Points\n\n` +
        `*Please read the following text clearly:*\n\n` +
        `"${voiceText}"\n\n` +
        `*Requirements:*\n` +
        `• Duration: 10-20 seconds\n` +
        `• Natural voice (no AI)\n` +
        `• Clear pronunciation\n` +
        `• Read the text as shown\n\n` +
        `📤 Please record and send your voice message now.`;

    await bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
}

/**
 * Generate progress bar
 */
function generateProgressBar(percentage: number): string {
    const filled = Math.floor(percentage / 10);
    const empty = 10 - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
}
