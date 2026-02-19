import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { config } from '../../config';

// ─── Markdown-safe text ───────────────────────────────────────────────────────
// Telegram Markdown V1 crashes on _, *, `, [ appearing in dynamic values
// (e.g. email addresses with dots/underscores, amounts with decimals).
// ALL withdraw messages use plain text only — no parse_mode.

export async function withdrawCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id;

    try {
        const user = await userService.findByTelegramId(telegramId);
        if (!user) {
            await bot.sendMessage(chatId, 'Please use /start first to register.');
            return;
        }

        // Robustly parse balance — PostgreSQL DECIMAL may come back as a string
        const balance = parseFloat(String(user.balance)) || 0;
        const tickets = parseInt(String(user.tickets)) || 0;
        const minWithdrawal = config.earnings.minWithdrawalAmount;   // 150 OORT
        const minTickets = config.earnings.minTicketsToWithdraw;     // 3 tickets

        // Check if DataHub account is linked
        if (!user.datahub_verified) {
            await bot.sendMessage(
                chatId,
                `⚠️ DataHub Account Required\n\n` +
                `You must link your DataHub account before transferring points.\n\n` +
                `Use /link_datahub to get started.\n\n` +
                `Don't have an account yet? Register here:\n` +
                `${config.datahub.registerUrl}?referralCode=${config.datahub.referralCode}`
            );
            return;
        }

        // Check minimum OORT balance
        if (balance < minWithdrawal) {
            await bot.sendMessage(
                chatId,
                `⚠️ Insufficient OORT Points\n\n` +
                `Minimum transfer: ${minWithdrawal.toFixed(0)} OORT Points\n` +
                `Your balance: ${balance.toFixed(0)} OORT Points\n\n` +
                `Earn ${(minWithdrawal - balance).toFixed(0)} more OORT Points to transfer!`
            );
            return;
        }

        // Check minimum DataHub Tickets
        if (tickets < minTickets) {
            await bot.sendMessage(
                chatId,
                `⚠️ Insufficient DataHub Tickets\n\n` +
                `Minimum tickets required: ${minTickets} DataHub Tickets\n` +
                `Your tickets: ${tickets}\n\n` +
                `Answer more DataHub Questions to earn tickets!\n` +
                `(Every 3 correct answers = 1 ticket)`
            );
            return;
        }

        // Plain text confirmation — email may contain _ . @ that break Markdown V1
        const message =
            `💎 Transfer to DataHub\n\n` +
            `OORT Points: ${balance.toFixed(0)}\n` +
            `DataHub Tickets: ${tickets}\n` +
            `DataHub Account: ${user.datahub_email}\n\n` +
            `Your points will be transferred to your DataHub account within 24-48 hours.\n\n` +
            `Confirm transfer?`;

        await bot.sendMessage(chatId, message, {
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '✅ Confirm Transfer', callback_data: `withdraw_confirm_${user.id}` },
                        { text: '❌ Cancel', callback_data: 'withdraw_cancel' },
                    ],
                ],
            },
        });

    } catch (error) {
        console.error('Error in withdrawCommand:', error);
        const errMsg = error instanceof Error ? error.message : 'Unknown error';
        await bot.sendMessage(
            chatId,
            `❌ Withdrawal Error\n\nUnable to process your request right now. Please try again in a moment.\n\nError: ${errMsg}`
        );
    }
}
