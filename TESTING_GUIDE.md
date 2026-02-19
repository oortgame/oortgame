# Testing Guide - Telegram Micro Tasks Bot

## 🧪 Complete Testing Checklist

Use this guide to systematically test all bot functionality before launch.

---

## 📋 **Pre-Testing Setup**

### **1. Environment Check**
- [ ] `.env` file exists and is configured
- [ ] PostgreSQL is running
- [ ] AWS S3 bucket is accessible
- [ ] Telegram bot token is valid
- [ ] Admin Telegram ID is in `BOT_ADMIN_IDS`

### **2. Database Setup**
```bash
# Start PostgreSQL (if not running)
# Windows: Check Services or start manually

# Connect to database
psql -U postgres

# Create database (if not exists)
CREATE DATABASE telegram_tasks_db;

# Exit
\q
```

### **3. Install Dependencies**
```bash
cd c:/Users/pc-clcik/Desktop/MGame/telegram-bot
npm install
```

### **4. Add Sample Data**
```bash
psql -U postgres -d telegram_tasks_db -f sample-data.sql
```

### **5. Start Bot**
```bash
npm run dev
```

Expected output:
```
🚀 Starting Telegram Micro Tasks Bot...
📋 Validating configuration...
✅ Configuration valid
🗄️  Connecting to database...
✅ Database connected and initialized
🤖 Starting bot...
Bot handlers setup complete
✅ Bot started successfully
```

---

## 🧪 **Test Suite 1: User Registration**

### **Test 1.1: First-Time User**
1. Open Telegram
2. Search for your bot
3. Send `/start`

**Expected Result:**
- Welcome message appears
- User is created in database
- Keyboard with buttons appears

**Verify in Database:**
```sql
SELECT * FROM users ORDER BY created_at DESC LIMIT 1;
```

### **Test 1.2: Returning User**
1. Send `/start` again

**Expected Result:**
- Same welcome message
- No duplicate user created

---

## 🧪 **Test Suite 2: Task Viewing**

### **Test 2.1: View Available Tasks**
1. Send `/tasks`

**Expected Result:**
- Shows today's tasks
- Video task button (if not completed)
- Voice task buttons (if not completed)
- Question button (if attempts remaining)

### **Test 2.2: Task Status Updates**
1. Complete a task (see next sections)
2. Send `/tasks` again

**Expected Result:**
- Completed task shows ✅
- Remaining tasks still available

---

## 🧪 **Test Suite 3: Video Submission**

### **Test 3.1: Valid Video Submission**
1. Send `/tasks`
2. Click "📹 Video Task"
3. Read instructions
4. Record a 15-second video (rear camera if possible)
5. Send video to bot

**Expected Result:**
- "Processing..." message appears
- Video uploads to S3
- Success confirmation message
- Admin receives notification

**Verify in Database:**
```sql
SELECT * FROM submissions WHERE submission_type = 'video' ORDER BY created_at DESC LIMIT 1;
```

**Verify in S3:**
- Check S3 bucket → videos folder
- File should exist

### **Test 3.2: Video Too Short**
1. Send `/tasks`
2. Click "📹 Video Task"
3. Record a 5-second video
4. Send to bot

**Expected Result:**
- Error message: "Video duration must be between 10-20 seconds"

### **Test 3.3: Video Too Long**
1. Record a 30-second video
2. Send to bot

**Expected Result:**
- Error message: "Video duration must be between 10-20 seconds"

### **Test 3.4: Duplicate Video Submission**
1. Try to submit another video today

**Expected Result:**
- Error message: "You have already submitted a video task today"

---

## 🧪 **Test Suite 4: Voice Submission**

### **Test 4.1: Valid Voice Submission (Task 1)**
1. Send `/tasks`
2. Click "🎤 Voice Task 1"
3. Read the provided text
4. Record voice message (10-15 seconds)
5. Send to bot

**Expected Result:**
- "Processing..." message
- Voice uploads to S3
- Success confirmation
- Message says "You can submit one more voice task today!"
- Admin receives notification

### **Test 4.2: Valid Voice Submission (Task 2)**
1. Send `/tasks`
2. Click "🎤 Voice Task 2"
3. Record voice message
4. Send to bot

**Expected Result:**
- Success confirmation
- Message says "All voice tasks completed for today!"

### **Test 4.3: Voice Too Short**
1. Record a 5-second voice message
2. Send to bot

**Expected Result:**
- Error message about duration

### **Test 4.4: Third Voice Attempt**
1. Try to submit another voice task

**Expected Result:**
- Error message: "You have already submitted 2 voice tasks today"

---

## 🧪 **Test Suite 5: Question Answering**

### **Test 5.1: Ad Viewing Flow**
1. Send `/tasks`
2. Click "❓ DataHub Question"

**Expected Result:**
- Ad message appears
- "I Watched the Ad - Continue" button

### **Test 5.2: Question Display**
1. Click "I Watched the Ad - Continue"

**Expected Result:**
- Ad message deleted
- Question appears with options A, B, C, D
- Shows "Attempt 1/3"

### **Test 5.3: Correct Answer**
1. Click the correct answer (check sample-data.sql for correct answer)

**Expected Result:**
- "✅ Correct Answer!" message
- "You earned 1 DataHub Ticket!"
- Explanation shown
- Ticket added to balance

**Verify in Database:**
```sql
SELECT * FROM question_attempts ORDER BY created_at DESC LIMIT 1;
SELECT tickets FROM users WHERE telegram_id = YOUR_TELEGRAM_ID;
```

### **Test 5.4: Incorrect Answer**
1. Send `/tasks` → Click question
2. Watch ad → Click wrong answer

**Expected Result:**
- "❌ Incorrect Answer" message
- Shows correct answer
- No ticket awarded

### **Test 5.5: Maximum Attempts**
1. Answer 3 questions total (correct or incorrect)
2. Try to answer again

**Expected Result:**
- Error message: "You have used all 3 question attempts for today"

---

## 🧪 **Test Suite 6: Balance & Stats**

### **Test 6.1: Check Balance**
1. Send `/balance`

**Expected Result:**
- Shows current balance ($0.00 if nothing approved yet)
- Shows tickets earned
- Shows today's task completion status
- Shows DataHub link status

### **Test 6.2: Check Stats**
1. Send `/stats`

**Expected Result:**
- Total earned
- Total tickets
- Days active
- Tasks completed
- Success rate
- Join date

---

## 🧪 **Test Suite 7: DataHub Linking**

### **Test 7.1: Link DataHub Account**
1. Send `/link_datahub`

**Expected Result:**
- Instructions appear
- Registration URL shown
- Prompts for email

### **Test 7.2: Enter Valid Email**
1. Reply with: `test@example.com`

**Expected Result:**
- Success message
- Email linked to account

**Verify in Database:**
```sql
SELECT datahub_email, datahub_verified FROM users WHERE telegram_id = YOUR_TELEGRAM_ID;
```

### **Test 7.3: Duplicate Email**
1. Create another Telegram account
2. Try to link same email

**Expected Result:**
- Error message: "This DataHub email is already linked to another account"

---

## 🧪 **Test Suite 8: Withdrawal**

### **Test 8.1: Withdrawal Without DataHub**
1. Unlink DataHub (manually in DB if needed)
2. Send `/withdraw`

**Expected Result:**
- Error message: "DataHub Account Required"
- Instructions to link account

### **Test 8.2: Withdrawal Insufficient Balance**
1. Link DataHub account
2. Send `/withdraw` (with balance < $5)

**Expected Result:**
- Error message: "Insufficient Balance"
- Shows how much more needed

### **Test 8.3: Valid Withdrawal Request**
1. Manually add $5 to balance in database:
```sql
UPDATE users SET balance = 5.00 WHERE telegram_id = YOUR_TELEGRAM_ID;
```
2. Send `/withdraw`

**Expected Result:**
- Confirmation message with amount
- "Confirm" and "Cancel" buttons

### **Test 8.4: Confirm Withdrawal**
1. Click "✅ Confirm"

**Expected Result:**
- Success message
- Balance set to $0
- Withdrawal record created
- Admin receives notification

**Verify in Database:**
```sql
SELECT * FROM withdrawals ORDER BY created_at DESC LIMIT 1;
SELECT balance FROM users WHERE telegram_id = YOUR_TELEGRAM_ID;
```

---

## 🧪 **Test Suite 9: Admin Commands**

### **Test 9.1: Admin Stats**
1. From admin account, send `/stats_admin`

**Expected Result:**
- Total users count
- Pending submissions count
- Today's submissions count
- Financial totals

### **Test 9.2: View Pending Submissions**
1. Send `/admin_pending`

**Expected Result:**
- List of pending submissions
- Each shows: ID, user, type, duration, file URL
- Approve/reject commands shown

### **Test 9.3: Approve Submission**
1. Copy submission ID from `/admin_pending`
2. Send `/approve [ID]`

**Expected Result:**
- Success message
- Earnings added to user balance
- User receives notification
- Submission marked as approved

**Verify in Database:**
```sql
SELECT status, reviewed_by FROM submissions WHERE id = SUBMISSION_ID;
SELECT balance FROM users WHERE id = USER_ID;
```

### **Test 9.4: Reject Submission**
1. Send `/reject [ID] Video quality too low`

**Expected Result:**
- Success message with reason
- User receives rejection notification
- Submission marked as rejected

### **Test 9.5: Ban User**
1. Send `/ban [TELEGRAM_ID] Multiple accounts detected`

**Expected Result:**
- Success message
- User receives ban notification
- User marked as banned

### **Test 9.6: Banned User Attempts Command**
1. From banned account, send `/tasks`

**Expected Result:**
- Error message: "Your account has been banned"
- Shows ban reason

---

## 🧪 **Test Suite 10: Edge Cases**

### **Test 10.1: Invalid Commands**
1. Send `/invalid_command`

**Expected Result:**
- No response or "Unknown command" (Telegram default)

### **Test 10.2: Non-Admin Tries Admin Command**
1. From regular user account, send `/admin_pending`

**Expected Result:**
- Error message: "Unauthorized. Admin only."

### **Test 10.3: Malformed Admin Commands**
1. Send `/approve` (without ID)

**Expected Result:**
- Usage message: "Usage: /approve [submission_id]"

### **Test 10.4: Database Connection Lost**
1. Stop PostgreSQL
2. Try any command

**Expected Result:**
- Error message to user
- Error logged in console

### **Test 10.5: S3 Upload Failure**
1. Use invalid AWS credentials
2. Try to submit video

**Expected Result:**
- Error message: "Failed to upload video"
- No submission record created

---

## 📊 **Testing Checklist Summary**

### **User Flow:**
- [ ] User registration
- [ ] Task viewing
- [ ] Video submission (valid)
- [ ] Video submission (invalid duration)
- [ ] Voice submission (both tasks)
- [ ] Question answering (all 3 attempts)
- [ ] Balance checking
- [ ] Stats viewing
- [ ] DataHub linking
- [ ] Withdrawal request

### **Admin Flow:**
- [ ] View pending submissions
- [ ] Approve submission
- [ ] Reject submission
- [ ] Ban user
- [ ] View system stats

### **Edge Cases:**
- [ ] Duplicate submissions
- [ ] Invalid inputs
- [ ] Unauthorized access
- [ ] Database errors
- [ ] S3 errors

---

## 🐛 **Bug Tracking Template**

When you find a bug, document it:

```
BUG #[number]
Title: [Short description]
Severity: [Critical/High/Medium/Low]
Steps to Reproduce:
1. 
2. 
3. 
Expected: [What should happen]
Actual: [What actually happened]
Error Message: [If any]
Database State: [Relevant DB records]
```

---

## ✅ **Sign-Off Checklist**

Before launching to production:

- [ ] All Test Suite 1-10 passed
- [ ] No critical bugs remaining
- [ ] Database backups configured
- [ ] S3 bucket permissions verified
- [ ] Admin notifications working
- [ ] User notifications working
- [ ] Error logging functional
- [ ] Sample data for next 7 days added
- [ ] Admin team trained on commands
- [ ] Support contact information updated

---

## 🚀 **Ready to Launch!**

Once all tests pass, you're ready for production deployment!

See `LEAN_MVP.md` for launch timeline and next steps.
