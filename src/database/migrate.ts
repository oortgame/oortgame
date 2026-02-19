import { validateConfig } from '../config';
import { db } from './index';

/**
 * Standalone migration runner
 * Usage: npm run migrate
 */
async function runMigrations() {
    try {
        console.log('🔄 Database Migration Tool');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

        // Validate configuration
        console.log('📋 Validating configuration...');
        validateConfig();
        console.log('✅ Configuration valid');

        // Run migrations
        console.log('\n🗄️  Running migrations...');
        await db.runMigrations();

        console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('✅ All migrations completed successfully!');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        // Close database connection
        await db.close();
        process.exit(0);
    } catch (error) {
        console.error('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.error('❌ Migration failed:', error);
        console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        await db.close();
        process.exit(1);
    }
}

runMigrations();
