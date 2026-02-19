import TelegramBot from 'node-telegram-bot-api';

/**
 * /help command — fully self-contained, no DB or external service calls.
 * Must never crash.
 */
export async function helpCommand(
    bot: TelegramBot,
    msg: TelegramBot.Message
): Promise<void> {
    const chatId = msg.chat.id;

    const message = `❓ *OORT AI Data Contributor Program — Help*

*How It Works:*
1. Complete daily contributions to earn OORT Points
2. Link your DataHub account via /link\\_datahub
3. Transfer points when you reach the minimum threshold

━━━━━━━━━━━━━━━━━━━━

📹 *Video Contribution* — 9 OORT Points
• Record 10-20 seconds
• Use rear camera
• Face must NOT be visible
• Record live (no gallery uploads)
• 1 per day

🎤 *Voice Contribution* — 6 OORT Points each
• Read the provided text naturally
• No AI-generated voices
• 10-20 seconds
• 2 per day

❓ *DataHub Questions* — Earn Tickets
• Watch content first
• Answer an AI/RLHF question
• Correct = 1 ticket
• 3 attempts per day

━━━━━━━━━━━━━━━━━━━━

⚠️ *Important Rules:*
• One account per person
• All contributions are manually reviewed
• No reused or recycled media
• Abuse results in a permanent ban

━━━━━━━━━━━━━━━━━━━━

*Commands:*
/start — Join the program
/tasks — View today's contribution opportunities
/balance — Check your OORT Points
/withdraw — Transfer points to DataHub
/link\\_datahub — Link your DataHub account
/stats — View your statistics
/help — Show this help

━━━━━━━━━━━━━━━━━━━━

*Need Support?*
Contact your program administrator.`;

    try {
        await bot.sendMessage(chatId, message, {
            parse_mode: 'Markdown',
        });
    } catch (error) {
        // Fallback: send plain text if Markdown parsing fails
        console.error('Help command Markdown error, sending plain text:', error);
        await bot.sendMessage(
            chatId,
            'OORT AI Data Contributor Program\n\nCommands:\n/start /tasks /balance /withdraw /link_datahub /stats /help\n\nContact your program administrator for support.'
        );
    }
}
