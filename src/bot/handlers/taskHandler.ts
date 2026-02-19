import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { db } from '../../database';

export async function handleTaskSelection(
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

        // Parse task type from callback data
        const taskType = data.replace('task_', '');

        switch (taskType) {
            case 'video':
                await handleVideoTaskSelection(bot, chatId, user.id);
                break;

            case 'voice':
                await handleVoiceTaskSelection(bot, chatId, user.id);
                break;

            case 'question':
                await handleQuestionTaskSelection(bot, chatId, user.id);
                break;

            default:
                await bot.sendMessage(chatId, '❌ Unknown task type.');
        }

        // Delete the task selection message
        await bot.deleteMessage(chatId, messageId);
    } catch (error) {
        console.error('Error handling task selection:', error);
        await bot.sendMessage(chatId, '❌ An error occurred. Please try again.');
    }
}

async function handleVideoTaskSelection(
    bot: TelegramBot,
    chatId: number,
    userId: number
): Promise<void> {
    // Check if user already submitted video today
    const today = new Date().toISOString().split('T')[0];
    const existing = await db.query(
        `SELECT id FROM submissions 
     WHERE user_id = $1 AND submission_type = 'video' 
     AND DATE(created_at) = $2`,
        [userId, today]
    );

    if (existing.rows.length > 0) {
        await bot.sendMessage(
            chatId,
            '⚠️ You have already submitted a video contribution today. Come back tomorrow!'
        );
        return;
    }

    // Get today's video task
    const taskResult = await db.query(
        `SELECT * FROM daily_tasks 
     WHERE task_type = 'video' 
     AND task_date = $1 
     AND is_active = TRUE 
     LIMIT 1`,
        [today]
    );

    let taskDescription = 'Record yourself performing a simple action.';

    if (taskResult.rows.length > 0) {
        taskDescription = taskResult.rows[0].task_description;
    }

    const message = `
📹 *Video Contribution* - 9 OORT Points

*Instructions:*
${taskDescription}

*Requirements:*
• Duration: 10-20 seconds
• Use rear camera (not front)
• Face should NOT be visible
• Record live (no gallery uploads)
• Clear action matching instructions

Please record and send your video now.
  `.trim();

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
    });
}

async function handleVoiceTaskSelection(
    bot: TelegramBot,
    chatId: number,
    userId: number
): Promise<void> {
    // Check how many voice tasks submitted today
    const today = new Date().toISOString().split('T')[0];
    const existing = await db.query(
        `SELECT COUNT(*) as count FROM submissions 
     WHERE user_id = $1 AND submission_type = 'voice' 
     AND DATE(created_at) = $2`,
        [userId, today]
    );

    const count = parseInt(existing.rows[0].count);

    if (count >= 2) {
        await bot.sendMessage(
            chatId,
            '⚠️ You have already submitted 2 voice contributions today. Come back tomorrow!'
        );
        return;
    }

    // Get today's voice task
    const taskResult = await db.query(
        `SELECT * FROM daily_tasks 
     WHERE task_type = 'voice_${count + 1}' 
     AND task_date = $1 
     AND is_active = TRUE 
     LIMIT 1`,
        [today]
    );

    let voiceText = 'The quick brown fox jumps over the lazy dog. Artificial intelligence is transforming our world.';

    if (taskResult.rows.length > 0 && taskResult.rows[0].voice_text) {
        voiceText = taskResult.rows[0].voice_text;
    }

    const message = `
🎤 *Voice Contribution ${count + 1}* - 6 OORT Points

*Please read the following text clearly:*

"${voiceText}"

*Requirements:*
• Duration: 10-20 seconds
• Natural voice (no AI)
• Clear pronunciation
• Read the text as shown

Please record and send your voice message now.
  `.trim();

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
    });
}

async function handleQuestionTaskSelection(
    bot: TelegramBot,
    chatId: number,
    userId: number
): Promise<void> {
    // Import question handler
    const { showAdAndQuestion } = await import('./questionHandler');
    await showAdAndQuestion(bot, chatId, userId);
}
