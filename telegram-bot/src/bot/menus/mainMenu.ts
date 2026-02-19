import TelegramBot from 'node-telegram-bot-api';

/**
 * Main Menu - Persistent inline keyboard
 * Game-oriented navigation hub
 */
export function getMainMenuKeyboard(): TelegramBot.InlineKeyboardMarkup {
    return {
        inline_keyboard: [
            [
                { text: '📋 Tasks', callback_data: 'menu_tasks' },
                { text: '📊 My Stats', callback_data: 'menu_stats' }
            ],
            [
                { text: '💰 My Balance', callback_data: 'menu_balance' },
                { text: '📜 My History', callback_data: 'menu_history' }
            ],
            [
                { text: '🔗 Link DataHub', callback_data: 'menu_datahub' },
                { text: '💸 Withdraw', callback_data: 'menu_withdraw' }
            ]
        ]
    };
}

/**
 * Back to Main Menu button
 */
export function getBackButton(): TelegramBot.InlineKeyboardMarkup {
    return {
        inline_keyboard: [
            [{ text: '🏠 Main Menu', callback_data: 'menu_main' }]
        ]
    };
}

/**
 * Main menu welcome message
 */
export function getMainMenuMessage(firstName: string): string {
    return `🎮 *Welcome, ${firstName}!*\n\nChoose an option from the menu below:`;
}
