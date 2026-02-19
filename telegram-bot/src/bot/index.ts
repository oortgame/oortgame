import TelegramBot from 'node-telegram-bot-api';
import { config } from '../config';
import { userService } from '../services/userService';
import { startCommand } from './commands/start';
import { tasksCommand } from './commands/tasks';
import { balanceCommand } from './commands/balance';
import { helpCommand } from './commands/help';
import { statsCommand } from './commands/stats';
import { withdrawCommand } from './commands/withdraw';
import { linkDataHubCommand, handleDataHubEmailInput } from './commands/linkDataHub';
import {
    adminPendingCommand,
    adminApproveCommand,
    adminRejectCommand,
    adminBanCommand,
    adminStatsCommand,
    adminHelpCommand,
    adminReviewCommand,
    executeReject,
} from './commands/admin';
import { getAdminPendingRejectState } from './handlers/callbackHandler';

export class Bot {
    private bot: TelegramBot;

    constructor() {
        this.bot = new TelegramBot(config.telegram.botToken, { polling: true });
        this.setupCommands();
        this.setupHandlers();
    }

    private setupCommands(): void {
        // Set bot commands for menu
        this.bot.setMyCommands([
            { command: 'start', description: 'Start the bot' },
            { command: 'tasks', description: 'View available tasks' },
            { command: 'balance', description: 'Check your balance' },
            { command: 'withdraw', description: 'Transfer to DataHub' },
            { command: 'link_datahub', description: 'Link DataHub account' },
            { command: 'stats', description: 'View your statistics' },
            { command: 'help', description: 'Get help' },
        ]);
    }

    private setupHandlers(): void {
        // ── /help — no DB dependency, never crashes ───────────────────────────
        this.bot.onText(/\/help/, async (msg) => {
            try {
                await helpCommand(this.bot, msg);
            } catch (error) {
                console.error('Error in help command:', error);
                await this.bot.sendMessage(
                    msg.chat.id,
                    'OORT AI Data Contributor Program\n\nUse /start to begin.\nContact your administrator for support.'
                );
            }
        });

        // ── Standard commands (with ban check) ───────────────────────────────
        this.bot.onText(/\/start/, async (msg) => {
            await this.handleCommand(msg, startCommand);
        });

        this.bot.onText(/\/tasks/, async (msg) => {
            await this.handleCommand(msg, tasksCommand);
        });

        this.bot.onText(/\/balance/, async (msg) => {
            await this.handleCommand(msg, balanceCommand);
        });

        this.bot.onText(/\/stats/, async (msg) => {
            await this.handleCommand(msg, statsCommand);
        });

        this.bot.onText(/\/withdraw/, async (msg) => {
            await this.handleCommand(msg, withdrawCommand);
        });

        this.bot.onText(/\/link_datahub/, async (msg) => {
            await this.handleCommand(msg, linkDataHubCommand);
        });

        // ── Admin commands ────────────────────────────────────────────────────
        this.bot.onText(/\/admin_pending/, async (msg) => {
            await this.handleCommand(msg, adminPendingCommand);
        });

        this.bot.onText(/\/approve/, async (msg) => {
            await this.handleCommand(msg, adminApproveCommand);
        });

        this.bot.onText(/\/reject/, async (msg) => {
            await this.handleCommand(msg, adminRejectCommand);
        });

        this.bot.onText(/\/ban/, async (msg) => {
            await this.handleCommand(msg, adminBanCommand);
        });

        this.bot.onText(/\/stats_admin/, async (msg) => {
            await this.handleCommand(msg, adminStatsCommand);
        });

        this.bot.onText(/\/admin_help/, async (msg) => {
            await this.handleCommand(msg, adminHelpCommand);
        });

        this.bot.onText(/\/admin_review/, async (msg) => {
            await this.handleCommand(msg, adminReviewCommand);
        });

        // ── Callback query handler ────────────────────────────────────────────
        this.bot.on('callback_query', async (query) => {
            await this.handleCallbackQuery(query);
        });

        // ── Text message handler ─────────────────────────────────────────────────────
        this.bot.on('message', async (msg) => {
            // Only process plain text messages that are not commands
            if (!msg.text || msg.text.startsWith('/')) return;

            try {
                const senderTelegramId = msg.from!.id;

                // ── Admin reject-reason capture ─────────────────────────────────────
                // If an admin clicked the ❌ Reject button, their next plain-text
                // message is captured here as the rejection reason.
                if (config.telegram.adminIds.includes(senderTelegramId)) {
                    const pendingRejectState = getAdminPendingRejectState();
                    const pendingSubmissionId = pendingRejectState.get(senderTelegramId);
                    if (pendingSubmissionId !== undefined) {
                        pendingRejectState.delete(senderTelegramId);
                        await executeReject(
                            this.bot,
                            msg.chat.id,
                            senderTelegramId,
                            pendingSubmissionId,
                            msg.text.trim()
                        );
                        return;
                    }
                }

                // Check if this message is part of the DataHub linking flow
                const consumed = await handleDataHubEmailInput(this.bot, msg);
                if (consumed) return;

                // Future: add other multi-step conversation handlers here
            } catch (error) {
                console.error('Error handling text message:', error);
            }
        });

        // ── Media handlers ────────────────────────────────────────────────────
        this.bot.on('video', async (msg) => {
            await this.handleVideo(msg);
        });

        this.bot.on('voice', async (msg) => {
            await this.handleVoice(msg);
        });

        // ── Error handler ─────────────────────────────────────────────────────
        this.bot.on('polling_error', (error) => {
            console.error('Polling error:', error);
        });

        console.log('Bot handlers setup complete');
    }

    /**
     * Wraps a command handler with ban-check and error handling.
     * NOTE: /help bypasses this wrapper intentionally.
     */
    private async handleCommand(
        msg: TelegramBot.Message,
        handler: (bot: TelegramBot, msg: TelegramBot.Message) => Promise<void>
    ): Promise<void> {
        try {
            // Check if user is banned
            const user = await userService.findByTelegramId(msg.from!.id);
            if (user?.is_banned) {
                await this.bot.sendMessage(
                    msg.chat.id,
                    `❌ Your account has been banned.\n\nReason: ${user.ban_reason || 'Violation of terms'}\n\nIf you believe this is a mistake, please contact support.`
                );
                return;
            }

            await handler(this.bot, msg);
        } catch (error) {
            console.error('Error handling command:', error);
            await this.bot.sendMessage(
                msg.chat.id,
                '❌ An error occurred. Please try again later.'
            );
        }
    }

    private async handleCallbackQuery(query: TelegramBot.CallbackQuery): Promise<void> {
        try {
            const { handleCallbackQuery } = await import('./handlers/callbackHandler');
            await handleCallbackQuery(this.bot, query);
        } catch (error) {
            console.error('Error handling callback query:', error);
            try {
                await this.bot.answerCallbackQuery(query.id, {
                    text: '❌ An error occurred. Please try again.',
                    show_alert: true
                });
            } catch (_) { }
        }
    }

    private async handleVideo(msg: TelegramBot.Message): Promise<void> {
        try {
            const { handleVideoSubmission } = await import('./handlers/videoHandler');
            await handleVideoSubmission(this.bot, msg);
        } catch (error) {
            console.error('Error handling video:', error);
            await this.bot.sendMessage(
                msg.chat.id,
                '❌ Failed to process video. Please try again.'
            );
        }
    }

    private async handleVoice(msg: TelegramBot.Message): Promise<void> {
        try {
            const { handleVoiceSubmission } = await import('./handlers/voiceHandler');
            await handleVoiceSubmission(this.bot, msg);
        } catch (error) {
            console.error('Error handling voice:', error);
            await this.bot.sendMessage(
                msg.chat.id,
                '❌ Failed to process voice. Please try again.'
            );
        }
    }

    public getBot(): TelegramBot {
        return this.bot;
    }

    public async stop(): Promise<void> {
        await this.bot.stopPolling();
    }
}
