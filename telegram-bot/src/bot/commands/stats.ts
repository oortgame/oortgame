import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { format } from 'date-fns';

export async function statsCommand(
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

    const stats = await userService.getStats(user.id);
    const successRate = stats.tasksCompleted > 0
        ? ((stats.tasksCompleted / (stats.daysActive * 4)) * 100).toFixed(1)
        : '0.0';

    const message = `
📊 *Your Statistics*

*Contribution Rewards:*
Total OORT Points: *${stats.totalEarned.toFixed(0)}*
Total Tickets: *${stats.totalTickets}*

*Activity:*
Days Active: *${stats.daysActive}*
Contributions Completed: *${stats.tasksCompleted}*
Success Rate: *${successRate}%*

*Account:*
Join Date: *${format(new Date(user.created_at), 'dd/MM/yyyy')}*
DataHub: ${user.datahub_verified ? '✅ Linked' : '❌ Not Linked'}
Status: ${user.is_banned ? '🚫 Banned' : '✅ Active'}

Keep up the great work! 🎉
  `.trim();

    await bot.sendMessage(chatId, message, {
        parse_mode: 'Markdown',
    });
}
