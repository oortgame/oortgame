# Bot Commands & User Flow

## Bot Commands

### User Commands

#### /start
**Description**: Initialize bot and show welcome message

**Response**:
```
🤖 Welcome to AI Contributor Micro Tasks!

Earn money by contributing to AI development:
💰 Up to $0.65 per day
🎫 Earn DataHub Tickets
💵 Minimum withdrawal: $5

Daily Tasks:
📹 1 Video Task - $0.25
🎤 2 Voice Tasks - $0.20 each
❓ 3 DataHub Questions - Earn tickets

⚠️ Important Rules:
• One account per person
• Abuse or multiple accounts = permanent ban
• All submissions are manually reviewed

Ready to start? Use /tasks to see today's tasks!
```

#### /tasks
**Description**: Show available daily tasks

**Response**: Shows task status for the day with buttons:
- ✅ Completed tasks (grayed out)
- 🔓 Available tasks (clickable)
- 🔒 Locked tasks (not yet unlocked)

#### /balance
**Description**: Check current balance and tickets

**Response**:
```
💰 Your Balance: $X.XX
🎫 DataHub Tickets: X

Completed Today:
📹 Video Task: ✅/❌
🎤 Voice Task 1: ✅/❌
🎤 Voice Task 2: ✅/❌
❓ Questions: X/3

Minimum withdrawal: $5.00
Use /withdraw to cash out
```

#### /withdraw
**Description**: Request withdrawal (requires DataHub account)

**Flow**:
1. Check if balance >= $5
2. Check if DataHub account is linked
3. If not linked, prompt to link account
4. If linked, confirm withdrawal request
5. Submit for admin approval

#### /link_datahub
**Description**: Link DataHub account

**Flow**:
1. Ask for DataHub email
2. Verify email format
3. Check if email already linked to another account
4. Send verification request
5. Confirm linkage

#### /help
**Description**: Show help information

**Response**: Comprehensive guide on how to use the bot, task requirements, and rules.

#### /stats
**Description**: Show user statistics

**Response**:
```
📊 Your Statistics

Total Earned: $X.XX
Total Tickets: X
Days Active: X
Tasks Completed: X
Success Rate: X%

Join Date: DD/MM/YYYY
```

### Admin Commands (Restricted)

#### /admin
**Description**: Access admin panel (web link)

#### /ban [telegram_id] [reason]
**Description**: Ban a user

#### /unban [telegram_id]
**Description**: Unban a user

#### /approve [submission_id]
**Description**: Approve a submission

#### /reject [submission_id] [reason]
**Description**: Reject a submission

## User Flow Diagrams

### First-Time User Flow

```
User clicks /start
    ↓
Welcome message displayed
    ↓
User clicks /tasks
    ↓
Shows available tasks
    ↓
User selects Video Task
    ↓
Bot shows task description
    ↓
User records video (rear camera)
    ↓
Bot validates video
    ↓
Submission sent for review
    ↓
Admin approves/rejects
    ↓
Balance updated (if approved)
```

### Daily Task Flow

```
User clicks /tasks
    ↓
Check completed tasks for today
    ↓
Display available tasks
    ↓
User selects task
    ↓
[Video Task]
    ↓
    Show instructions
    ↓
    Request video recording
    ↓
    Validate (duration, format)
    ↓
    Submit for review
    
[Voice Task]
    ↓
    Show text to read
    ↓
    Request voice recording
    ↓
    Validate (duration, format)
    ↓
    Submit for review

[DataHub Question]
    ↓
    Show ad first
    ↓
    Wait for ad completion
    ↓
    Show question
    ↓
    User selects answer
    ↓
    Check if correct
    ↓
    Award ticket (if correct)
    ↓
    Update attempts count
```

### Withdrawal Flow

```
User clicks /withdraw
    ↓
Check balance >= $5
    ↓
Check DataHub linked
    ↓
[Not Linked]
    ↓
    Prompt to link account
    ↓
    User provides email
    ↓
    Verify email
    ↓
    Link account
    
[Linked]
    ↓
    Show withdrawal confirmation
    ↓
    User confirms
    ↓
    Create withdrawal request
    ↓
    Admin processes
    ↓
    Transfer to DataHub
    ↓
    Update balance
```

## Task Validation Rules

### Video Task
- Duration: 10-20 seconds
- Format: MP4, MOV, or similar
- Size: Max 50MB
- Requirements:
  - Rear camera only (if detectable)
  - Face not visible
  - Clear action matching description
  - Recorded live (not from gallery)

### Voice Task
- Duration: 10-20 seconds
- Format: MP3, OGG, or similar
- Size: Max 10MB
- Requirements:
  - Clear voice
  - Natural reading
  - Matches provided text
  - No AI voice

### DataHub Question
- Must watch ad completely first
- One attempt per question
- Max 3 questions per day
- Correct answer = 1 ticket
- Incorrect answer = 0 tickets

## Anti-Abuse Checks

1. **Daily Limits**:
   - 1 video task
   - 2 voice tasks
   - 3 question attempts

2. **Account Validation**:
   - One Telegram ID per DataHub account
   - One DataHub account per Telegram ID

3. **Submission Validation**:
   - Manual review required
   - Duplicate detection
   - Quality checks

4. **Ban Triggers**:
   - Multiple accounts detected
   - Reused media files
   - Suspicious patterns
   - Abuse of system
