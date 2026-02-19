import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { config } from '../../config';

export async function tasksCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    const user = await userService.findByTelegramId(telegramId);
    if (!user) {
        await bot.sendMessage(chatId, 'Please use /start first to register.');
        return;
    }

    const taskStatus = await userService.getTodayTaskStatus(user.id);

    const message = `
📋 *Today's Contribution Opportunities*

*Video Contribution* - ${config.earnings.videoTaskReward} OORT Points
${taskStatus.videoCompleted ? '✅ Completed' : '🔓 Available'}
Record a 10-20 second video following today's instructions.

*Voice Contributions* - ${config.earnings.voiceTaskReward} OORT Points each
${taskStatus.voiceCompleted >= 1 ? '✅' : '🔓'} Voice Contribution 1
${taskStatus.voiceCompleted >= 2 ? '✅' : '🔓'} Voice Contribution 2
Read the provided text in your natural voice.

*DataHub Questions* - Earn Tickets
${taskStatus.questionsAttempted}/3 attempts used
Answer AI/RLHF questions after watching content.

${taskStatus.videoCompleted && taskStatus.voiceCompleted >= 2 && taskStatus.questionsAttempted >= 3
            ? '🎉 All contributions completed for today! Come back tomorrow.'
            : 'Select a contribution below to get started:'}
  `.trim();

    const keyboard: TelegramBot.InlineKeyboardButton[][] = [];

    // Video contribution button
    if (!taskStatus.videoCompleted) {
        keyboard.push([{ text: '📹 Video Contribution', callback_data: 'task_video' }]);
    }

    // Voice contribution buttons
    if (taskStatus.voiceCompleted < config.limits.maxVoiceTasksPerDay) {
        keyboard.push([
            { text: `🎤 Voice Contribution ${taskStatus.voiceCompleted + 1}`, callback_data: 'task_voice' }
        ]);
    }

    // DataHub question button
    if (taskStatus.questionsAttempted < config.limits.maxQuestionAttemptsPerDay) {
        keyboard.push([
            { text: `❓ DataHub Question (${taskStatus.questionsAttempted}/3)`, callback_data: 'task_question' }
        ]);
    }

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: keyboard.length > 0 ? keyboard : [[{ text: '✅ All Done!', callback_data: 'noop' }]],
        },
    });
}
