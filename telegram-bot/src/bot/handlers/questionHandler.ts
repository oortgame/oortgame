import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { db } from '../../database';
import { config } from '../../config';

// ─────────────────────────────────────────────────────────────────────────────
// QUESTION SERVICE — auto-seeds today's question if missing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns today's active question, auto-assigning one from the bank if needed.
 * This is the ONLY place that queries datahub_questions — never returns null
 * as long as the question_bank has at least one row.
 */
async function getTodayQuestion(): Promise<any | null> {
    const today = new Date().toISOString().split('T')[0];

    // Try to get today's question
    let result = await db.query(
        `SELECT * FROM datahub_questions
         WHERE question_date = $1 AND is_active = TRUE
         LIMIT 1`,
        [today]
    );

    if (result.rows.length > 0) {
        return result.rows[0];
    }

    // Auto-assign: pick from question_bank, avoiding last 30 days if possible
    const bankResult = await db.query(
        `SELECT qb.*
         FROM question_bank qb
         WHERE qb.is_active = TRUE
           AND qb.id NOT IN (
               SELECT dq.question_bank_id
               FROM datahub_questions dq
               WHERE dq.question_bank_id IS NOT NULL
                 AND dq.question_date >= (CURRENT_DATE - INTERVAL '30 days')
           )
         ORDER BY RANDOM()
         LIMIT 1`
    );

    let bankQuestion = bankResult.rows[0];

    // Fallback: all questions used recently — pick any
    if (!bankQuestion) {
        const fallback = await db.query(
            `SELECT * FROM question_bank WHERE is_active = TRUE ORDER BY RANDOM() LIMIT 1`
        );
        bankQuestion = fallback.rows[0];
    }

    if (!bankQuestion) {
        // question_bank is empty — this should never happen after migration
        console.error('[QuestionHandler] question_bank is empty! Run migration 002.');
        return null;
    }

    // Insert today's question from the bank
    const insertResult = await db.query(
        `INSERT INTO datahub_questions
             (question_date, question_text, option_a, option_b,
              option_c, option_d, correct_answer, explanation,
              is_active, question_bank_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9)
         RETURNING *`,
        [
            today,
            bankQuestion.question_text,
            bankQuestion.option_a,
            bankQuestion.option_b,
            bankQuestion.option_c,
            bankQuestion.option_d,
            bankQuestion.correct_answer,
            bankQuestion.explanation,
            bankQuestion.id,
        ]
    );

    console.log(`[QuestionHandler] Auto-assigned question for ${today}: "${bankQuestion.question_text.substring(0, 50)}..."`);
    return insertResult.rows[0];
}

/**
 * Verify that the user has a valid ad_view record for today
 * before allowing access to the question.
 */
async function hasWatchedAdToday(userId: number): Promise<boolean> {
    const today = new Date().toISOString().split('T')[0];
    const result = await db.query(
        `SELECT id FROM ad_views
         WHERE user_id = $1 AND view_date = $2 AND completed = TRUE
         LIMIT 1`,
        [userId, today]
    );
    return result.rows.length > 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 1: Show ad + "I Watched" button
// ─────────────────────────────────────────────────────────────────────────────

export async function showAdAndQuestion(
    bot: TelegramBot,
    chatId: number,
    userId: number
): Promise<void> {
    try {
        const today = new Date().toISOString().split('T')[0];

        // Check daily attempt limit
        const attempts = await db.query(
            `SELECT COUNT(*) as count FROM question_attempts
             WHERE user_id = $1 AND attempt_date = $2`,
            [userId, today]
        );
        const attemptCount = parseInt(attempts.rows[0].count);

        if (attemptCount >= config.limits.maxQuestionAttemptsPerDay) {
            const now = new Date();
            const tomorrow = new Date(now);
            tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
            tomorrow.setUTCHours(0, 0, 0, 0);
            const msLeft = tomorrow.getTime() - now.getTime();
            const h = Math.floor(msLeft / 3600000);
            const m = Math.floor((msLeft % 3600000) / 60000);

            await bot.sendMessage(
                chatId,
                `✅ *All Question Attempts Used*\n\nYou've used all ${config.limits.maxQuestionAttemptsPerDay} attempts for today.\n\n🕐 Resets in: *${h}h ${m}m*\n\nCome back tomorrow!`,
                { parse_mode: 'Markdown' }
            );
            return;
        }

        // Pre-load today's question (auto-seeds if missing)
        const question = await getTodayQuestion();
        if (!question) {
            console.error('[QuestionHandler] No question available and bank is empty.');
            await bot.sendMessage(
                chatId,
                '⚠️ Questions are being prepared. Please try again in a few minutes.'
            );
            return;
        }

        // Build ad message
        const adUrl = config.ads.videoUrl;
        const adContent = adUrl
            ? `[▶️ Watch the Ad](${adUrl})`
            : `📺 *Advertisement*\n\n_[Ad content will appear here once configured]_`;

        const adMessage =
            `📺 *Watch This Ad First*\n\n` +
            `${adContent}\n\n` +
            `⏱️ Please watch for at least ${config.ads.minDurationSec} seconds.\n\n` +
            `After watching, tap the button below to answer today's question and earn a ticket.`;

        await bot.sendMessage(chatId, adMessage, {
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [
                    [{ text: '✅ I Watched the Ad — Continue', callback_data: `ad_watched_${userId}` }],
                ],
            },
        });

    } catch (error) {
        console.error('[QuestionHandler] Error in showAdAndQuestion:', error);
        await bot.sendMessage(chatId, '❌ An error occurred. Please try again.');
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 2: Record ad view + show question
// ─────────────────────────────────────────────────────────────────────────────

export async function handleAdWatched(
    bot: TelegramBot,
    query: TelegramBot.CallbackQuery
): Promise<void> {
    const chatId = query.message!.chat.id;
    const messageId = query.message!.message_id;
    const data = query.data!;

    // Parse userId from callback: "ad_watched_<userId>"
    const parts = data.split('_');
    const userId = parseInt(parts[2]);

    if (isNaN(userId)) {
        await bot.sendMessage(chatId, '❌ Invalid session. Please use /tasks to start again.');
        return;
    }

    try {
        const today = new Date().toISOString().split('T')[0];

        // Check attempt limit again (guard against double-tap)
        const attempts = await db.query(
            `SELECT COUNT(*) as count FROM question_attempts
             WHERE user_id = $1 AND attempt_date = $2`,
            [userId, today]
        );
        const attemptCount = parseInt(attempts.rows[0].count);

        if (attemptCount >= config.limits.maxQuestionAttemptsPerDay) {
            try { await bot.deleteMessage(chatId, messageId); } catch (_) { }
            await bot.sendMessage(
                chatId,
                `✅ You've already used all ${config.limits.maxQuestionAttemptsPerDay} question attempts today. Come back tomorrow!`
            );
            return;
        }

        // Record ad view — only insert if not already recorded today
        const existingAdView = await db.query(
            `SELECT id FROM ad_views WHERE user_id = $1 AND view_date = $2 LIMIT 1`,
            [userId, today]
        );
        if (existingAdView.rows.length === 0) {
            await db.query(
                `INSERT INTO ad_views (user_id, view_date, completed, duration_seconds)
                 VALUES ($1, $2, TRUE, $3)`,
                [userId, today, config.ads.minDurationSec]
            );
        }

        // Delete the ad message
        try { await bot.deleteMessage(chatId, messageId); } catch (_) { }

        // Load today's question (auto-seeds if missing)
        const question = await getTodayQuestion();

        if (!question) {
            console.error('[QuestionHandler] No question available after ad watched.');
            await bot.sendMessage(
                chatId,
                '⚠️ Questions are being prepared. Please try again in a few minutes.'
            );
            return;
        }

        // Show the question
        await showQuestion(bot, chatId, userId, question, attemptCount);

    } catch (error) {
        console.error('[QuestionHandler] Error in handleAdWatched:', error);
        await bot.sendMessage(chatId, '❌ An error occurred. Please use /tasks to try again.');
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 3: Render the question
// ─────────────────────────────────────────────────────────────────────────────

async function showQuestion(
    bot: TelegramBot,
    chatId: number,
    _userId: number,
    question: any,
    currentAttemptCount: number
): Promise<void> {
    const message =
        `❓ *DataHub Question* (Attempt ${currentAttemptCount + 1}/${config.limits.maxQuestionAttemptsPerDay})\n\n` +
        `${question.question_text}\n\n` +
        `Select your answer:`;

    const keyboard: TelegramBot.InlineKeyboardButton[][] = [
        [{ text: `A) ${question.option_a}`, callback_data: `question_${question.id}_A` }],
        [{ text: `B) ${question.option_b}`, callback_data: `question_${question.id}_B` }],
    ];

    if (question.option_c) {
        keyboard.push([{ text: `C) ${question.option_c}`, callback_data: `question_${question.id}_C` }]);
    }
    if (question.option_d) {
        keyboard.push([{ text: `D) ${question.option_d}`, callback_data: `question_${question.id}_D` }]);
    }

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: keyboard },
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// STEP 4: Handle answer + apply reward
// ─────────────────────────────────────────────────────────────────────────────

export async function handleQuestionAnswer(
    bot: TelegramBot,
    query: TelegramBot.CallbackQuery
): Promise<void> {
    const chatId = query.message!.chat.id;
    const messageId = query.message!.message_id;
    const telegramId = query.from.id;
    const data = query.data!;

    try {
        const user = await userService.findByTelegramId(telegramId);
        if (!user) {
            await bot.sendMessage(chatId, 'Please use /start first to register.');
            return;
        }

        // Parse: "question_<questionId>_<answer>"
        const parts = data.split('_');
        if (parts.length < 3) {
            await bot.sendMessage(chatId, '❌ Invalid answer format. Please use /tasks to try again.');
            return;
        }

        const questionId = parseInt(parts[1]);
        const userAnswer = parts[2];

        if (isNaN(questionId) || !['A', 'B', 'C', 'D'].includes(userAnswer)) {
            await bot.sendMessage(chatId, '❌ Invalid answer. Please use /tasks to try again.');
            return;
        }

        const today = new Date().toISOString().split('T')[0];

        // Guard: check attempt limit
        const existingAttempts = await db.query(
            `SELECT COUNT(*) as count FROM question_attempts
             WHERE user_id = $1 AND attempt_date = $2`,
            [user.id, today]
        );
        const attemptCount = parseInt(existingAttempts.rows[0].count);

        if (attemptCount >= config.limits.maxQuestionAttemptsPerDay) {
            try { await bot.deleteMessage(chatId, messageId); } catch (_) { }
            await bot.sendMessage(
                chatId,
                `✅ You've already used all ${config.limits.maxQuestionAttemptsPerDay} question attempts today. Come back tomorrow!`
            );
            return;
        }

        // Guard: verify ad was watched today
        const adWatched = await hasWatchedAdToday(user.id);
        if (!adWatched) {
            try { await bot.deleteMessage(chatId, messageId); } catch (_) { }
            await bot.sendMessage(
                chatId,
                '⚠️ Please watch the ad first before answering. Use /tasks to start again.'
            );
            return;
        }

        // Fetch the question
        const questionResult = await db.query(
            'SELECT * FROM datahub_questions WHERE id = $1',
            [questionId]
        );

        if (questionResult.rows.length === 0) {
            await bot.sendMessage(chatId, '❌ Question not found. Please use /tasks to try again.');
            return;
        }

        const question = questionResult.rows[0];
        const isCorrect = userAnswer === question.correct_answer;

        // Record the attempt — tickets_earned is computed below, insert 0 for now
        // and update if a ticket threshold is crossed.
        await db.query(
            `INSERT INTO question_attempts
                 (user_id, question_id, attempt_date, user_answer, is_correct, ad_watched, tickets_earned)
             VALUES ($1, $2, $3, $4, $5, TRUE, 0)`,
            [user.id, questionId, today, userAnswer, isCorrect]
        );

        // Apply ticket reward: 3 correct answers = 1 DataHub Ticket (deterministic threshold check)
        // Count ALL correct answers for this user (including the one just recorded),
        // compute how many tickets should be held, award the delta.
        let ticketsEarned = 0;
        if (isCorrect) {
            const correctAnswersResult = await db.query(
                `SELECT COUNT(*) as count FROM question_attempts
                 WHERE user_id = $1 AND is_correct = TRUE`,
                [user.id]
            );
            const totalCorrect = parseInt(correctAnswersResult.rows[0].count);
            const ticketsShouldHave = Math.floor(totalCorrect / config.earnings.correctAnswersPerTicket);
            // Current tickets BEFORE this answer was recorded
            const currentUser = await userService.findById(user.id);
            const currentTickets = currentUser ? currentUser.tickets : user.tickets;

            if (ticketsShouldHave > currentTickets) {
                ticketsEarned = ticketsShouldHave - currentTickets;
                await userService.updateTickets(user.id, ticketsEarned);
            }
        }

        // Delete question message
        try { await bot.deleteMessage(chatId, messageId); } catch (_) { }

        // Compute progress toward next ticket
        const correctAfterThisResult = await db.query(
            `SELECT COUNT(*) as count FROM question_attempts
             WHERE user_id = $1 AND is_correct = TRUE`,
            [user.id]
        );
        const totalCorrectAfter = parseInt(correctAfterThisResult.rows[0].count);
        const correctInCurrentCycle = totalCorrectAfter % config.earnings.correctAnswersPerTicket;
        const correctNeededForNext = correctInCurrentCycle === 0
            ? 0  // just earned one
            : config.earnings.correctAnswersPerTicket - correctInCurrentCycle;

        // Build result message
        const explanationText = question.explanation
            ? `\n\n💡 *Explanation:*\n${question.explanation}`
            : '';

        let resultMessage: string;
        if (isCorrect) {
            if (ticketsEarned > 0) {
                resultMessage =
                    `✅ *Correct Answer!*\n\n` +
                    `🎫 *+${ticketsEarned} DataHub Ticket${ticketsEarned !== 1 ? 's' : ''} earned!*\n` +
                    `(Every ${config.earnings.correctAnswersPerTicket} correct answers = 1 ticket)${explanationText}\n\n` +
                    `Use /balance to check your tickets.`;
            } else {
                resultMessage =
                    `✅ *Correct Answer!*\n\n` +
                    `📊 Progress: *${config.earnings.correctAnswersPerTicket - correctNeededForNext}/${config.earnings.correctAnswersPerTicket}* correct answers\n` +
                    `🎫 *${correctNeededForNext} more correct answer${correctNeededForNext !== 1 ? 's' : ''} to earn your next ticket!*${explanationText}`;
            }
        } else {
            resultMessage =
                `❌ *Incorrect Answer*\n\n` +
                `The correct answer was: *${question.correct_answer}*${explanationText}\n\n` +
                `Progress: *${config.earnings.correctAnswersPerTicket - correctNeededForNext}/${config.earnings.correctAnswersPerTicket}* correct answers toward your next ticket.`;
        }

        await bot.sendMessage(chatId, resultMessage, { parse_mode: 'Markdown' });

        // Show remaining attempts
        const newAttemptCount = attemptCount + 1;
        const remaining = config.limits.maxQuestionAttemptsPerDay - newAttemptCount;

        if (remaining > 0) {
            await bot.sendMessage(
                chatId,
                `📊 You have *${remaining}* more question attempt${remaining > 1 ? 's' : ''} today.\n\nUse /tasks to try again — you must watch the ad before each attempt.`,
                { parse_mode: 'Markdown' }
            );
        } else {
            await bot.sendMessage(
                chatId,
                `📊 You've used all question attempts for today. Come back tomorrow for more!`
            );
        }

    } catch (error) {
        console.error('[QuestionHandler] Error in handleQuestionAnswer:', error);
        await bot.sendMessage(chatId, '❌ An error occurred. Please use /tasks to try again.');
    }
}
