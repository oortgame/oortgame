import TelegramBot from 'node-telegram-bot-api';
import { userService } from '../../services/userService';
import { storageService } from '../../services/storageService';
import { rewardService } from '../../services/rewardService';
import { db } from '../../database';
import { config } from '../../config';
import axios from 'axios';

export async function handleVideoSubmission(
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

        // Check if user already submitted video today
        const today = new Date().toISOString().split('T')[0];
        const existing = await db.query(
            `SELECT id FROM submissions 
       WHERE user_id = $1 AND submission_type = 'video' 
       AND DATE(created_at) = $2`,
            [user.id, today]
        );

        if (existing.rows.length > 0) {
            await bot.sendMessage(
                chatId,
                '⚠️ You have already submitted a video contribution today. Come back tomorrow!'
            );
            return;
        }

        const video = msg.video!;

        // Validate duration
        const duration = video.duration;
        if (duration < config.tasks.minVideoDurationSec || duration > config.tasks.maxVideoDurationSec) {
            await bot.sendMessage(
                chatId,
                `❌ Video duration must be between ${config.tasks.minVideoDurationSec}-${config.tasks.maxVideoDurationSec} seconds.\n\nYour video: ${duration} seconds.\n\nPlease record a new video.`
            );
            return;
        }

        // Validate file size
        const fileSizeMB = video.file_size! / (1024 * 1024);
        if (fileSizeMB > config.tasks.maxVideoSizeMB) {
            await bot.sendMessage(
                chatId,
                `❌ Video size must be less than ${config.tasks.maxVideoSizeMB}MB.\n\nYour video: ${fileSizeMB.toFixed(2)}MB.\n\nPlease record a smaller video.`
            );
            return;
        }

        // Send processing message
        const processingMsg = await bot.sendMessage(
            chatId,
            '⏳ Processing your video contribution...'
        );

        try {
            // Download video from Telegram
            const fileId = video.file_id;
            const file = await bot.getFile(fileId);
            const filePath = file.file_path!;
            const fileUrl = `https://api.telegram.org/file/bot${config.telegram.botToken}/${filePath}`;

            const response = await axios.get(fileUrl, { responseType: 'arraybuffer' });
            const fileBuffer = Buffer.from(response.data);

            // Upload to S3
            const { url, key } = await storageService.uploadVideo(
                fileBuffer,
                user.id,
                'mp4'
            );

            // Get task ID if exists
            const taskResult = await db.query(
                `SELECT id FROM daily_tasks 
         WHERE task_type = 'video' 
         AND task_date = $1 
         AND is_active = TRUE 
         LIMIT 1`,
                [today]
            );

            const taskId = taskResult.rows.length > 0 ? taskResult.rows[0].id : null;

            // Get reward amount from centralized service
            const rewardAmount = rewardService.getRewardAmount('video');

            // Create submission record with reward_amount
            await db.query(
                `INSERT INTO submissions 
         (user_id, task_id, submission_type, file_url, file_key, duration_seconds, status, reward_amount, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                    user.id,
                    taskId,
                    'video',
                    url,
                    key,
                    duration,
                    'pending',
                    rewardAmount,
                    JSON.stringify({
                        file_size: video.file_size,
                        width: video.width,
                        height: video.height,
                        telegram_file_id: fileId,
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
                `✅ *Video Contribution Submitted!*\n\n📹 Duration: ${duration} seconds\n💎 Reward: ${rewardAmount} OORT Points\n\n⏳ Your contribution is now pending review.\n\nYou will be notified once it's approved and points are added to your account.\n\nUse /balance to check your status.`,
                { parse_mode: 'Markdown' }
            );

            // Notify admins (send to admin Telegram IDs)
            for (const adminId of config.telegram.adminIds) {
                try {
                    await bot.sendMessage(
                        adminId,
                        `🔔 *New Video Contribution*\n\nUser: ${user.first_name || 'Unknown'} (@${user.username || 'no_username'})\nTelegram ID: ${user.telegram_id}\nDuration: ${duration}s\n\nUse admin commands to review.`,
                        { parse_mode: 'Markdown' }
                    );
                } catch (error) {
                    console.error(`Failed to notify admin ${adminId}:`, error);
                }
            }

        } catch (uploadError) {
            console.error('Error uploading video:', uploadError);
            await bot.deleteMessage(chatId, processingMsg.message_id);
            await bot.sendMessage(
                chatId,
                '❌ Failed to upload video. Please try again later.'
            );
        }

    } catch (error) {
        console.error('Error handling video submission:', error);
        await bot.sendMessage(
            chatId,
            '❌ An error occurred while processing your video. Please try again.'
        );
    }
}
