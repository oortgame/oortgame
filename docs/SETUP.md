# Setup Guide

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v18 or higher)
- **npm** (v9 or higher)
- **PostgreSQL** (v14 or higher)
- **AWS Account** (for S3 storage)

## Step 1: Clone or Download the Project

Navigate to the project directory:

```bash
cd c:/Users/pc-clcik/Desktop/MGame/telegram-bot
```

## Step 2: Install Dependencies

```bash
npm install
```

## Step 3: Create Telegram Bot

1. Open Telegram and search for [@BotFather](https://t.me/BotFather)
2. Send `/newbot` command
3. Follow the prompts to create your bot
4. Copy the **Bot Token** (you'll need this for `.env`)
5. Send `/setcommands` to BotFather and paste:

```
start - Start the bot
tasks - View available tasks
balance - Check your balance
withdraw - Withdraw earnings
link_datahub - Link DataHub account
stats - View your statistics
help - Get help
```

## Step 4: Set Up PostgreSQL Database

### Option A: Local PostgreSQL

1. Install PostgreSQL on your machine
2. Create a new database:

```sql
CREATE DATABASE telegram_tasks_db;
```

3. Note your database credentials

### Option B: Cloud PostgreSQL (Recommended for Production)

Use services like:
- **AWS RDS**
- **Google Cloud SQL**
- **Heroku Postgres**
- **Supabase**

## Step 5: Set Up AWS S3

1. Log in to AWS Console
2. Navigate to S3
3. Create a new bucket (e.g., `telegram-tasks-media`)
4. Create two folders inside:
   - `videos/`
   - `voices/`
5. Create an IAM user with S3 access:
   - Go to IAM → Users → Add User
   - Enable programmatic access
   - Attach policy: `AmazonS3FullAccess` (or create custom policy)
   - Save **Access Key ID** and **Secret Access Key**

## Step 6: Configure Environment Variables

1. Copy the example environment file:

```bash
cp .env.example .env
```

2. Edit `.env` and fill in your values:

```env
# Bot Configuration
TELEGRAM_BOT_TOKEN=your_bot_token_from_botfather
BOT_ADMIN_IDS=your_telegram_id

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=telegram_tasks_db
DB_USER=postgres
DB_PASSWORD=your_password

# AWS S3 Configuration
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
S3_BUCKET_NAME=telegram-tasks-media

# API Configuration
JWT_SECRET=generate_a_random_32_char_string_here

# DataHub Configuration
DATAHUB_REFERRAL_CODE=8RF6R9TA
```

### How to Get Your Telegram ID

1. Search for [@userinfobot](https://t.me/userinfobot) on Telegram
2. Start the bot
3. It will show your Telegram ID

### How to Generate JWT Secret

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Step 7: Initialize Database

The database tables will be created automatically when you first run the bot.

## Step 8: Run the Bot

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm run build
npm start
```

## Step 9: Test the Bot

1. Open Telegram
2. Search for your bot by username
3. Send `/start` command
4. Verify you receive the welcome message

## Step 10: Set Up Admin Panel (Optional for MVP)

The admin panel setup is in the `admin-panel/` directory. See `admin-panel/README.md` for instructions.

## Troubleshooting

### Bot Not Responding

- Check if `TELEGRAM_BOT_TOKEN` is correct
- Ensure bot is running (`npm run dev`)
- Check console for errors

### Database Connection Failed

- Verify PostgreSQL is running
- Check database credentials in `.env`
- Ensure database exists

### S3 Upload Failed

- Verify AWS credentials
- Check bucket name and region
- Ensure IAM user has S3 permissions

### Port Already in Use

- Change `API_PORT` in `.env` to a different port

## Next Steps

1. **Add Daily Tasks**: Manually insert tasks into `daily_tasks` table
2. **Configure Ads**: Set up ad provider integration
3. **Set Up Admin Panel**: For reviewing submissions
4. **Deploy to Production**: See `DEPLOYMENT.md`

## Security Checklist

- [ ] Change all default passwords
- [ ] Use strong JWT secret (32+ characters)
- [ ] Enable SSL for database in production
- [ ] Set up firewall rules
- [ ] Enable AWS S3 bucket encryption
- [ ] Set up monitoring and logging
- [ ] Configure rate limiting
- [ ] Set up backup strategy

## Support

For issues or questions:
- Check the documentation in `docs/`
- Review error logs
- Contact the development team

## Environment-Specific Notes

### Development
- Use local PostgreSQL
- Set `NODE_ENV=development`
- Enable verbose logging

### Production
- Use cloud database (RDS, etc.)
- Set `NODE_ENV=production`
- Enable SSL for database
- Set up monitoring (CloudWatch, etc.)
- Configure auto-scaling
- Set up backup strategy
