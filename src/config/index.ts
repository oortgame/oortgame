import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

export const config = {
    // Bot Configuration
    telegram: {
        botToken: process.env.TELEGRAM_BOT_TOKEN || '',
        adminIds: process.env.BOT_ADMIN_IDS?.split(',').map(id => parseInt(id.trim())) || [],
    },

    // Database Configuration
    database: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432'),
        name: process.env.DB_NAME || 'telegram_tasks_db',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        ssl: process.env.DB_SSL === 'true',
    },

    // Supabase Storage Configuration
    supabase: {
        url: process.env.SUPABASE_URL || '',
        serviceKey: process.env.SUPABASE_SERVICE_KEY || '',
        anonKey: process.env.SUPABASE_ANON_KEY || '',
    },

    // API Configuration
    api: {
        port: parseInt(process.env.API_PORT || '3001'),
        host: process.env.API_HOST || '0.0.0.0',
        jwtSecret: process.env.JWT_SECRET || '',
        jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
        corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    },

    // DataHub Configuration
    datahub: {
        referralCode: process.env.DATAHUB_REFERRAL_CODE || '8RF6R9TA',
        registerUrl: process.env.DATAHUB_REGISTER_URL || 'https://datahub.oortech.com/register',
        apiUrl: process.env.DATAHUB_API_URL || '',
        apiKey: process.env.DATAHUB_API_KEY || '',
    },

    // Task Configuration
    tasks: {
        maxVideoSizeMB: parseInt(process.env.MAX_VIDEO_SIZE_MB || '50'),
        maxVoiceSizeMB: parseInt(process.env.MAX_VOICE_SIZE_MB || '10'),
        minVideoDurationSec: parseInt(process.env.MIN_VIDEO_DURATION_SEC || '10'),
        maxVideoDurationSec: parseInt(process.env.MAX_VIDEO_DURATION_SEC || '20'),
        minVoiceDurationSec: parseInt(process.env.MIN_VOICE_DURATION_SEC || '10'),
        maxVoiceDurationSec: parseInt(process.env.MAX_VOICE_DURATION_SEC || '20'),
    },

    // Earnings Configuration
    earnings: {
        videoTaskReward: parseFloat(process.env.VIDEO_TASK_REWARD || '9'),
        voiceTaskReward: parseFloat(process.env.VOICE_TASK_REWARD || '6'),
        // MIN_TRANSFER_AMOUNT matches both .env and .env.example key names
        minWithdrawalAmount: parseFloat(process.env.MIN_TRANSFER_AMOUNT || process.env.MIN_WITHDRAWAL_AMOUNT || '150'),
        // Ticket conversion: 3 correct answers = 1 DataHub Ticket
        correctAnswersPerTicket: parseInt(process.env.CORRECT_ANSWERS_PER_TICKET || '3'),
        // Minimum DataHub Tickets required for withdrawal
        minTicketsToWithdraw: parseInt(process.env.MIN_TICKETS_TO_WITHDRAW || '3'),
    },

    // Daily Limits
    limits: {
        maxVideoTasksPerDay: parseInt(process.env.MAX_VIDEO_TASKS_PER_DAY || '1'),
        maxVoiceTasksPerDay: parseInt(process.env.MAX_VOICE_TASKS_PER_DAY || '2'),
        maxQuestionAttemptsPerDay: parseInt(process.env.MAX_QUESTION_ATTEMPTS_PER_DAY || '3'),
    },

    // Ad Configuration
    ads: {
        provider: process.env.AD_PROVIDER || 'custom',
        minDurationSec: parseInt(process.env.AD_MIN_DURATION_SEC || '15'),
        videoUrl: process.env.AD_VIDEO_URL || '',
    },

    // Security
    security: {
        rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
        rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
        bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10'),
    },

    // Logging
    logging: {
        level: process.env.LOG_LEVEL || 'info',
        file: process.env.LOG_FILE || 'logs/app.log',
    },

    // Environment
    nodeEnv: process.env.NODE_ENV || 'development',
    isDevelopment: process.env.NODE_ENV !== 'production',
    isProduction: process.env.NODE_ENV === 'production',
};

// Validation
export function validateConfig(): void {
    const required = [
        { key: 'TELEGRAM_BOT_TOKEN', value: config.telegram.botToken },
        { key: 'DB_PASSWORD', value: config.database.password },
        { key: 'JWT_SECRET', value: config.api.jwtSecret },
    ];

    const missing = required.filter(({ value }) => !value);

    if (missing.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missing.map(({ key }) => key).join(', ')}`
        );
    }

    if (config.api.jwtSecret.length < 32) {
        throw new Error('JWT_SECRET must be at least 32 characters long');
    }
}
