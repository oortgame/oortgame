import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { getMainMenuKeyboard, getMainMenuMessage } from '../menus/mainMenu';

export async function startCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;
    const username = msg.from!.username;
    const firstName = msg.from!.first_name;
    const lastName = msg.from!.last_name;

    try {
        // Check if user exists
        let user = await userService.findByTelegramId(telegramId);

        if (!user) {
            // Create new user
            user = await userService.create({
                telegram_id: telegramId,
                username: username || undefined,
                first_name: firstName || undefined,
                last_name: lastName || undefined
            });

            // Send welcome message for new users
            await bot.sendMessage(
                chatId,
                `🎉 *Welcome to OORT Data Collection!*\n\n` +
                `Hi ${firstName}! You've successfully registered.\n\n` +
                `🎮 *How it works:*\n` +
                `• Complete daily tasks (video & voice contributions)\n` +
                `• Earn OORT points for each contribution\n` +
                `• Level up and unlock achievements\n` +
                `• Withdraw your earnings once you reach 150 OORT\n\n` +
                `📋 *Daily Tasks:*\n` +
                `• 1 Video (10-20 sec) = 9 OORT\n` +
                `• 2 Voice messages (10-20 sec each) = 6 OORT each\n\n` +
                `All contributions are reviewed by our team before rewards are approved.\n\n` +
                `Let's get started! 🚀`,
                { parse_mode: 'Markdown' }
            );
        }

        // Send main menu
        await bot.sendMessage(
            chatId,
            getMainMenuMessage(firstName || 'User'),
            {
                parse_mode: 'Markdown',
                reply_markup: getMainMenuKeyboard()
            }
        );

    } catch (error) {
        console.error('Error in start command:', error);
        await bot.sendMessage(
            chatId,
            '❌ An error occurred during registration. Please try again.'
        );
    }
}
