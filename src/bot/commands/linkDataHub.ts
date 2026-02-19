import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { config } from '../../config';
import validator from 'validator';

// Store user states for multi-step conversation
const userStates = new Map<number, { step: string; data?: any }>();

/**
 * Called by callbackHandler when user taps "Link My DataHub Account" inline button.
 * Puts the user into awaiting_email state so the next text message is captured.
 */
export function setUserAwaitingEmail(telegramId: number): void {
    userStates.set(telegramId, { step: 'awaiting_email' });
}

/**
 * /link_datahub command handler
 */
export async function linkDataHubCommand(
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

    // Set user state to expect email
    userStates.set(telegramId, { step: 'awaiting_email' });
}

/**
 * Handle email input — called from the main bot message handler.
 * Returns true if this message was consumed by the linking flow.
 */
export async function handleDataHubEmailInput(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<boolean> {
    const telegramId = msg.from!.id;
    const chatId = msg.chat.id;
    const state = userStates.get(telegramId);

    if (!state || state.step !== 'awaiting_email') {
        return false;
    }

    const email = msg.text?.trim();

    if (!email || !validator.isEmail(email)) {
        await bot.sendMessage(
            chatId,
            '❌ Invalid email format. Please enter a valid email address (e.g. user@example.com).'
        );
        // Keep state active so user can retry
        return true;
    }

    try {
        const user = await userService.findByTelegramId(telegramId);
        if (!user) {
            userStates.delete(telegramId);
            return false;
        }

        await userService.linkDataHub(user.id, email);

        await bot.sendMessage(
            chatId,
            `✅ *DataHub Account Linked!*\n\n📧 Email: ${email}\n\nYou can now transfer your points once you reach ${config.earnings.minWithdrawalAmount.toFixed(0)} OORT Points!\n\nUse /balance to check your progress.`,
            { parse_mode: 'Markdown' }
        );

        userStates.delete(telegramId);
        return true;
    } catch (error: any) {
        await bot.sendMessage(
            chatId,
            `❌ ${error.message || 'Failed to link DataHub account. Please try again.'}`
        );
        userStates.delete(telegramId);
        return true;
    }
}
