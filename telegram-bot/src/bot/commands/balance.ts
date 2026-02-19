import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { config } from '../../config';

export async function balanceCommand(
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
💎 *Your Contribution Points*

OORT Points: *${user.balance.toFixed(0)}*
🎫 DataHub Tickets: *${user.tickets}*

*Completed Today:*
📹 Video Contribution: ${taskStatus.videoCompleted ? '✅' : '❌'}
🎤 Voice Contribution 1: ${taskStatus.voiceCompleted >= 1 ? '✅' : '❌'}
🎤 Voice Contribution 2: ${taskStatus.voiceCompleted >= 2 ? '✅' : '❌'}
❓ Questions: ${taskStatus.questionsAttempted}/3

${user.datahub_verified
            ? '✅ DataHub account linked'
            : '⚠️ Link your DataHub account to transfer points'}

Minimum transfer: *${config.earnings.minWithdrawalAmount.toFixed(0)} OORT Points*

${user.balance >= config.earnings.minWithdrawalAmount && user.datahub_verified
            ? 'You can transfer now! Use /withdraw'
            : user.balance >= config.earnings.minWithdrawalAmount
                ? 'Link your DataHub account to transfer: /link_datahub'
                : `Earn ${(config.earnings.minWithdrawalAmount - user.balance).toFixed(0)} more OORT Points to transfer`}
  `.trim();

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
    });
}
