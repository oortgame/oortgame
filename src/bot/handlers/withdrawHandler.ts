import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { db } from '../../database';
import { config } from '../../config';

export async function handleWithdrawConfirm(
    bot: TelegramBot,
    query: TelegramBot.CallbackQuery
): Promise<void> {
    const chatId = query.message!.chat.id;
    const messageId = query.message!.message_id;
    const data = query.data!;

    try {
        if (data === 'withdraw_cancel') {
            try { await bot.deleteMessage(chatId, messageId); } catch (_) { }
            await bot.sendMessage(chatId, '❌ Transfer cancelled.');
            return;
        }

        // Parse user ID from callback data: "withdraw_confirm_<userId>"
        const parts = data.split('_');
        const userId = parseInt(parts[2]);

        if (isNaN(userId)) {
            await bot.sendMessage(chatId, '❌ Invalid withdrawal request. Please try /withdraw again.');
            return;
        }

        const user = await userService.findById(userId);
        if (!user) {
            await bot.sendMessage(chatId, '❌ User not found. Please try /withdraw again.');
            return;
        }

        // Robustly parse balance/tickets — PostgreSQL DECIMAL/INTEGER may come back as strings
        const balance = parseFloat(String(user.balance)) || 0;
        const tickets = parseInt(String(user.tickets)) || 0;
        const minWithdrawal = config.earnings.minWithdrawalAmount;  // 150 OORT
        const minTickets = config.earnings.minTicketsToWithdraw;    // 3 tickets

        // Verify user still meets requirements
        if (!user.datahub_verified) {
            await bot.sendMessage(
                chatId,
                '❌ DataHub account not linked. Please use /link_datahub first.'
            );
            return;
        }

        if (balance < minWithdrawal) {
            await bot.sendMessage(
                chatId,
                `❌ Insufficient OORT Points. Minimum: ${minWithdrawal.toFixed(0)} OORT\nYour balance: ${balance.toFixed(0)} OORT`
            );
            return;
        }

        if (tickets < minTickets) {
            await bot.sendMessage(
                chatId,
                `❌ Insufficient DataHub Tickets. Minimum: ${minTickets} tickets\nYour tickets: ${tickets}`
            );
            return;
        }

        // Create withdrawal record
        const withdrawalResult = await db.query(
            `INSERT INTO withdrawals (user_id, amount, status, datahub_email)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
            [user.id, balance, 'pending', user.datahub_email]
        );

        const withdrawalId = withdrawalResult.rows[0].id;

        // Deduct balance from user (freeze it)
        await db.query(
            'UPDATE users SET balance = 0, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
            [user.id]
        );

        // Delete confirmation message
        try { await bot.deleteMessage(chatId, messageId); } catch (_) { }

        // Send success message to user (plain text — email may contain _ that breaks Markdown)
        await bot.sendMessage(
            chatId,
            `Transfer Request Submitted!\n\n` +
            `OORT Points: ${balance.toFixed(0)}\n` +
            `DataHub Email: ${user.datahub_email}\n` +
            `Request ID: #${withdrawalId}\n\n` +
            `Your transfer will be processed within 24-48 hours.\n\n` +
            `You will receive your points in your DataHub account.\n\n` +
            `Thank you for contributing to AI development!`
        );

        // Notify admins
        for (const adminId of config.telegram.adminIds) {
            try {
                await bot.sendMessage(
                    adminId,
                    `New Transfer Request\n\n` +
                    `Request ID: #${withdrawalId}\n` +
                    `User: ${user.first_name || 'Unknown'} (@${user.username || 'no_username'})\n` +
                    `Telegram ID: ${user.telegram_id}\n` +
                    `OORT Points: ${balance.toFixed(0)}\n` +
                    `DataHub Email: ${user.datahub_email}\n\n` +
                    `Please process this transfer.\n\n` +
                    `Use: /approve_withdrawal ${withdrawalId}`
                );
            } catch (error) {
                console.error(`Failed to notify admin ${adminId}:`, error);
            }
        }

    } catch (error) {
        console.error('Error handling withdrawal confirmation:', error);
        try { await bot.deleteMessage(chatId, query.message!.message_id); } catch (_) { }
        await bot.sendMessage(
            chatId,
            '❌ An error occurred while processing your transfer. Please try /withdraw again or contact support.'
        );
    }
}
