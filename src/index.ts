import { config, validateConfig } from './config';
import { db } from './database';
import { Bot } from './bot';

async function main() {
    try {
        console.log('🚀 Starting Telegram Micro Tasks Bot...');

        // Validate configuration
        console.log('📋 Validating configuration...');
        validateConfig();
        console.log('✅ Configuration valid');

        // Initialize database
        console.log('🗄️  Connecting to database...');
        await db.initialize();
        console.log('✅ Database connected and initialized');

        // Run migrations
        console.log('🔄 Running database migrations...');
        await db.runMigrations();
        console.log('✅ Migrations completed');

        // Start bot
        console.log('🤖 Starting bot...');
        const bot = new Bot();
        console.log('✅ Bot started successfully');

        console.log(`
╔════════════════════════════════════════╗
║  Telegram Micro Tasks Bot is running! ║
║  Environment: ${config.nodeEnv.padEnd(24)}║
╚════════════════════════════════════════╝
    `);

        // Graceful shutdown
        process.on('SIGINT', async () => {
            console.log('\n🛑 Shutting down gracefully...');
            await bot.stop();
            await db.close();
            console.log('✅ Shutdown complete');
            process.exit(0);
        });

        process.on('SIGTERM', async () => {
            console.log('\n🛑 Shutting down gracefully...');
            await bot.stop();
            await db.close();
            console.log('✅ Shutdown complete');
            process.exit(0);
        });

    } catch (error) {
        console.error('❌ Fatal error:', error);
        process.exit(1);
    }
}

main();
