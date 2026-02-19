# Quick Start Guide

Get the Telegram Micro Tasks Bot running in 15 minutes!

## Prerequisites

- Node.js 18+ installed
- PostgreSQL installed and running
- AWS account (or use local storage for testing)
- Telegram account

## Step 1: Install Dependencies (2 minutes)

```bash
cd c:/Users/pc-clcik/Desktop/MGame/telegram-bot
npm install
```

## Step 2: Create Telegram Bot (3 minutes)

1. Open Telegram, search for `@BotFather`
2. Send `/newbot`
3. Choose a name: `My Micro Tasks Bot`
4. Choose a username: `my_micro_tasks_bot`
5. Copy the **token** (looks like: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

## Step 3: Set Up Database (3 minutes)

### Option A: Local PostgreSQL

```bash
# Windows (PowerShell)
psql -U postgres
```

```sql
CREATE DATABASE telegram_tasks_db;
\q
```

### Option B: Quick Docker PostgreSQL

```bash
docker run --name telegram-db -e POSTGRES_PASSWORD=mypassword -p 5432:5432 -d postgres
```

## Step 4: Configure Environment (2 minutes)

```bash
# Copy example file
cp .env.example .env
```

Edit `.env` with minimum required values:

```env
TELEGRAM_BOT_TOKEN=your_token_from_step_2
DB_PASSWORD=mypassword
JWT_SECRET=your_random_32_character_secret_key_here
```

**Generate JWT Secret:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Step 5: Run the Bot (1 minute)

```bash
npm run dev
```

You should see:
```
✅ Configuration valid
✅ Database connected and initialized
✅ Bot started successfully
```

## Step 6: Test the Bot (4 minutes)

1. Open Telegram
2. Search for your bot username
3. Send `/start`
4. You should receive a welcome message!

Try these commands:
- `/tasks` - See available tasks
- `/balance` - Check your balance
- `/help` - Get help

---

## Troubleshooting

### "Missing required environment variables"
- Make sure you filled in `TELEGRAM_BOT_TOKEN`, `DB_PASSWORD`, and `JWT_SECRET` in `.env`

### "Database connection failed"
- Check if PostgreSQL is running
- Verify `DB_PASSWORD` matches your PostgreSQL password
- Try: `psql -U postgres -d telegram_tasks_db` to test connection

### "Bot not responding"
- Check if bot token is correct
- Make sure bot is running (`npm run dev`)
- Check console for errors

### "Port already in use"
- Change `API_PORT=3001` to another port in `.env`

---

## What's Next?

The bot foundation is ready! To make it fully functional:

1. **Implement Handlers** (see `PROJECT_STATUS.md`)
   - Video submission handler
   - Voice submission handler
   - Question handler

2. **Build Admin Panel**
   - Review submissions
   - Manage users
   - Create tasks

3. **Add Sample Data**
   - Create daily tasks
   - Add questions

See `PROJECT_STATUS.md` for detailed next steps.

---

## Development Commands

```bash
# Development mode (auto-reload)
npm run dev

# Build for production
npm run build

# Run production build
npm start

# Run tests
npm test

# Lint code
npm run lint

# Format code
npm run format
```

---

## Need Help?

- 📖 Full setup: `docs/SETUP.md`
- 📊 Project status: `PROJECT_STATUS.md`
- 🗄️ Database schema: `docs/database-schema.md`
- 🤖 Bot commands: `docs/bot-commands.md`

---

**You're all set!** The bot is running and ready for development. 🚀
