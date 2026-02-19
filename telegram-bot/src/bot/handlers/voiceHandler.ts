import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { storageService } from '../../services/storageService';
import { rewardService } from '../../services/rewardService';
import { db } from '../../database';
import { config } from '../../config';
import axios from 'axios';

export async function handleVoiceSubmission(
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

        // Check how many voice tasks submitted today
        const today = new Date().toISOString().split('T')[0];
        const existing = await db.query(
            `SELECT COUNT(*) as count FROM submissions 
       WHERE user_id = $1 AND submission_type = 'voice' 
       AND DATE(created_at) = $2`,
            [user.id, today]
        );

        const count = parseInt(existing.rows[0].count);

        if (count >= config.limits.maxVoiceTasksPerDay) {
            await bot.sendMessage(
                chatId,
                '⚠️ You have already submitted 2 voice contributions today. Come back tomorrow!'
            );
            return;
        }

        const voice = msg.voice!;

        // Validate duration
        const duration = voice.duration;
        if (duration < config.tasks.minVoiceDurationSec || duration > config.tasks.maxVoiceDurationSec) {
            await bot.sendMessage(
                chatId,
                `❌ Voice duration must be between ${config.tasks.minVoiceDurationSec}-${config.tasks.maxVoiceDurationSec} seconds.\n\nYour voice: ${duration} seconds.\n\nPlease record a new voice message.`
            );
            return;
        }

        // Validate file size
        const fileSizeMB = voice.file_size! / (1024 * 1024);
        if (fileSizeMB > config.tasks.maxVoiceSizeMB) {
            await bot.sendMessage(
                chatId,
                `❌ Voice size must be less than ${config.tasks.maxVoiceSizeMB}MB.\n\nYour voice: ${fileSizeMB.toFixed(2)}MB.\n\nPlease record a shorter message.`
            );
            return;
        }

        // Send processing message
        const processingMsg = await bot.sendMessage(
            chatId,
            '⏳ Processing your voice contribution...'
        );

        try {
            // Download voice from Telegram
            const fileId = voice.file_id;
            const file = await bot.getFile(fileId);
            const filePath = file.file_path!;
            const fileUrl = `https://api.telegram.org/file/bot${config.telegram.botToken}/${filePath}`;

            const response = await axios.get(fileUrl, { responseType: 'arraybuffer' });
            const fileBuffer = Buffer.from(response.data);

            // Upload to S3
            const { url, key } = await storageService.uploadVoice(
                fileBuffer,
                user.id,
                'ogg'
            );

            // Get task ID if exists
            const taskResult = await db.query(
                `SELECT id FROM daily_tasks 
         WHERE task_type = 'voice_${count + 1}' 
         AND task_date = $1 
         AND is_active = TRUE 
         LIMIT 1`,
                [today]
            );

            const taskId = taskResult.rows.length > 0 ? taskResult.rows[0].id : null;

            // Get reward amount from centralized service
            const rewardAmount = rewardService.getRewardAmount('voice');

            // Create submission record with reward_amount
            await db.query(
                `INSERT INTO submissions 
         (user_id, task_id, submission_type, file_url, file_key, duration_seconds, status, reward_amount, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                    user.id,
                    taskId,
                    'voice',
                    url,
                    key,
                    duration,
                    'pending',
                    rewardAmount,
                    JSON.stringify({
                        file_size: voice.file_size,
                        mime_type: voice.mime_type,
                        telegram_file_id: fileId,
                        task_number: count + 1,
                    }),
                ]
            );

            // Add to pending balance
            await rewardService.addToPendingBalance(user.id, rewardAmount);

            // Delete processing message
            await bot.deleteMessage(chatId, processingMsg.message_id);

            // Send success message
            await bot.sendMessage(
                chatId,
                `✅ *Voice Contribution ${count + 1} Submitted!*\n\n🎤 Duration: ${duration} seconds\n💎 Reward: ${rewardAmount} OORT Points\n\n⏳ Your contribution is now pending review.\n\nYou will be notified once it's approved and points are added to your account.\n\n${count + 1 < config.limits.maxVoiceTasksPerDay ? 'You can submit one more voice contribution today!' : 'All voice contributions completed for today!'}\n\nUse /balance to check your status.`,
                { parse_mode: 'Markdown' }
            );

            // Notify admins
            for (const adminId of config.telegram.adminIds) {
                try {
                    await bot.sendMessage(
                        adminId,
                        `🔔 *New Voice Contribution*\n\nUser: ${user.first_name || 'Unknown'} (@${user.username || 'no_username'})\nTelegram ID: ${user.telegram_id}\nContribution: Voice ${count + 1}\nDuration: ${duration}s\n\nUse admin commands to review.`,
                        { parse_mode: 'Markdown' }
                    );
                } catch (error) {
                    console.error(`Failed to notify admin ${adminId}:`, error);
                }
            }

        } catch (uploadError) {
            console.error('Error uploading voice:', uploadError);
            await bot.deleteMessage(chatId, processingMsg.message_id);
            await bot.sendMessage(
                chatId,
                '❌ Failed to upload voice. Please try again later.'
            );
        }

    } catch (error) {
        console.error('Error handling voice submission:', error);
        await bot.sendMessage(
            chatId,
            '❌ An error occurred while processing your voice. Please try again.'
        );
    }
}
