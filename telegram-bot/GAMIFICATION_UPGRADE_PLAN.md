# 🎮 Telegram Bot Gamification Upgrade Plan

## Executive Summary

**Objective**: Transform the current command-based Telegram bot into a production-grade, gamified in-app experience with transparent reward tracking, admin approval workflows, and engaging progression mechanics.

**Current State**: Basic MVP with command-only interaction, limited visibility into pending rewards, and no approval mechanism.

**Target State**: Full-featured Telegram mini-app with persistent menu interface, transparent reward system, contribution history, admin review panel, and gamification layer.

---

## 📊 Estimated Timeline

| Phase | Component | Estimated Time | Priority |
|-------|-----------|----------------|----------|
| **Phase 1** | Database Schema Upgrades | 2-3 hours | Critical |
| **Phase 2** | Game-Oriented Interface | 4-5 hours | Critical |
| **Phase 3** | Transparent Reward System | 3-4 hours | Critical |
| **Phase 4** | Contribution History | 2-3 hours | High |
| **Phase 5** | Admin Review System | 4-5 hours | Critical |
| **Phase 6** | Gamification Mechanics | 5-6 hours | High |
| **Phase 7** | Testing & Stability | 3-4 hours | Critical |

**Total Estimated Time**: 23-30 hours (3-4 working days)

---

## 🏗️ Architecture Adjustments Required

### 1. Database Schema Changes

#### New Tables
```sql
-- User progression and gamification
CREATE TABLE user_progression (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    level INTEGER DEFAULT 1,
    total_approved_contributions INTEGER DEFAULT 0,
    current_streak INTEGER DEFAULT 0,
    longest_streak INTEGER DEFAULT 0,
    last_contribution_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Achievement tracking
CREATE TABLE achievements (
    id SERIAL PRIMARY KEY,
    achievement_key VARCHAR(100) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    icon VARCHAR(50) NOT NULL,
    requirement_type VARCHAR(50) NOT NULL,
    requirement_value INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_achievements (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    achievement_id INTEGER REFERENCES achievements(id),
    unlocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, achievement_id)
);

-- Notification queue for user alerts
CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### Modified Columns
```sql
-- Add pending_balance to users table
ALTER TABLE users ADD COLUMN pending_balance DECIMAL(10, 2) DEFAULT 0.00;

-- Add reward_amount to submissions table (if not exists)
ALTER TABLE submissions ADD COLUMN reward_amount DECIMAL(10, 2) DEFAULT 0.00;
```

### 2. Service Layer Enhancements

**New Services Required**:
- `progressionService.ts` - Handle levels, streaks, XP
- `achievementService.ts` - Track and unlock achievements
- `notificationService.ts` - Queue and send user notifications
- `submissionService.ts` - Centralize submission logic with approval workflow

**Enhanced Services**:
- `userService.ts` - Add methods for pending/approved balance separation
- `adminService.ts` - New service for admin-specific operations

### 3. Bot Interface Architecture

**Current**: Command-based with basic keyboard buttons
**New**: Hybrid approach with:
- Persistent inline keyboard menu (main navigation)
- Callback query routing system
- State management for multi-step interactions
- Message editing for dynamic updates

---

## 📋 Detailed Implementation Plan

### Phase 1: Database Schema Upgrades ⏱️ 2-3 hours

**Tasks**:
1. Create migration script for new tables
2. Add new columns to existing tables
3. Create indexes for performance
4. Seed initial achievements data
5. Test migration rollback safety

**Deliverables**:
- `src/database/migrations/001_gamification_upgrade.sql`
- Updated `src/database/index.ts` with new initialization logic
- Achievement seed data

---

### Phase 2: Game-Oriented Interface ⏱️ 4-5 hours

**Tasks**:
1. Create main menu with inline keyboard
2. Implement callback query router
3. Build navigation system
4. Add message editing for dynamic updates
5. Create menu components:
   - 📋 Tasks Menu
   - 📊 Stats Dashboard
   - 💰 Balance View
   - 📜 History View
   - 🔗 DataHub Linking
   - 💸 Withdrawal Flow

**Technical Approach**:
```typescript
// Main menu structure
const mainMenu = {
    reply_markup: {
        inline_keyboard: [
            [
                { text: '📋 Tasks', callback_data: 'menu_tasks' },
                { text: '📊 My Stats', callback_data: 'menu_stats' }
            ],
            [
                { text: '💰 My Balance', callback_data: 'menu_balance' },
                { text: '📜 My History', callback_data: 'menu_history' }
            ],
            [
                { text: '🔗 Link DataHub', callback_data: 'menu_link_datahub' },
                { text: '💸 Withdraw', callback_data: 'menu_withdraw' }
            ]
        ]
    }
};
```

**Files to Create/Modify**:
- `src/bot/menus/mainMenu.ts` - Main menu builder
- `src/bot/menus/tasksMenu.ts` - Tasks interface
- `src/bot/menus/statsMenu.ts` - Stats dashboard
- `src/bot/menus/balanceMenu.ts` - Balance breakdown
- `src/bot/menus/historyMenu.ts` - Contribution history
- `src/bot/handlers/menuHandler.ts` - Menu navigation logic
- `src/bot/index.ts` - Enhanced callback query router

**Deliverables**:
- Fully functional menu-driven interface
- Smooth navigation between sections
- Back buttons on all sub-menus

---

### Phase 3: Transparent Reward System ⏱️ 3-4 hours

**Tasks**:
1. Separate approved vs pending balance tracking
2. Update submission handlers to set rewards as pending
3. Create balance breakdown view showing:
   - ✅ Approved Balance (withdrawable)
   - ⏳ Pending Balance (awaiting review)
   - 📊 Total Contributions
   - 📝 Pending Submissions Count
   - 📈 Progress to 150 OORT threshold
4. Update reward calculation logic
5. Add visual progress bars

**Balance Display Example**:
```
💰 Your Balance

✅ Approved: 45.50 OORT
⏳ Pending Review: 12.00 OORT
━━━━━━━━━━━━━━━━━━━━
📊 Total Earned: 57.50 OORT

📝 Pending Submissions: 4
📈 Progress to Withdrawal:
[████████░░░░░░░░░░] 30% (45.50/150)

Minimum withdrawal: 150 OORT
You need 104.50 more OORT to withdraw.
```

**Files to Create/Modify**:
- `src/services/rewardService.ts` - Centralized reward logic
- `src/bot/menus/balanceMenu.ts` - Enhanced balance view
- `src/bot/handlers/videoHandler.ts` - Update to set pending rewards
- `src/bot/handlers/voiceHandler.ts` - Update to set pending rewards
- `src/services/userService.ts` - Add pending balance methods

**Deliverables**:
- Clear separation of approved/pending balances
- Visual progress indicators
- Real-time balance updates

---

### Phase 4: Contribution History ⏱️ 2-3 hours

**Tasks**:
1. Create submission history query service
2. Build paginated history view
3. Display submission details:
   - Type (📹 Video / 🎤 Voice)
   - Reward amount
   - Status (⏳ Pending / ✅ Approved / ❌ Rejected)
   - Submission date
   - Rejection reason (if applicable)
4. Add filtering options (All / Pending / Approved / Rejected)
5. Implement pagination for long histories

**History Display Example**:
```
📜 Your Contribution History

Filter: All Submissions

📹 Video Contribution
   💰 9 OORT | ⏳ Pending Review
   📅 Feb 17, 2026 - 2:30 PM

🎤 Voice Contribution
   💰 6 OORT | ✅ Approved
   📅 Feb 17, 2026 - 10:15 AM

🎤 Voice Contribution
   💰 6 OORT | ❌ Rejected
   📅 Feb 16, 2026 - 3:45 PM
   ⚠️ Reason: Background noise detected

[◀️ Previous] Page 1/3 [Next ▶️]
```

**Files to Create/Modify**:
- `src/services/submissionService.ts` - History queries
- `src/bot/menus/historyMenu.ts` - History display
- `src/bot/handlers/historyHandler.ts` - Pagination logic

**Deliverables**:
- Paginated submission history
- Status filtering
- Clear rejection reasons

---

### Phase 5: Admin Review System ⏱️ 4-5 hours

**Tasks**:
1. Create admin middleware for permission checking
2. Build admin panel interface
3. Implement approval workflow:
   - `/admin_pending` - List pending submissions
   - `/approve <id>` - Approve submission
   - `/reject <id> <reason>` - Reject with reason
4. Add batch operations (approve/reject multiple)
5. Create notification system for users
6. Log all admin actions
7. Update balance on approval

**Admin Panel Example**:
```
🛡️ Admin Panel - Pending Submissions

📹 Video #1234
   👤 User: @username (ID: 123456)
   📅 Submitted: Feb 17, 2026 - 2:30 PM
   💰 Reward: 9 OORT
   🔗 [View File]
   
   [✅ Approve] [❌ Reject]

🎤 Voice #1235
   👤 User: @another_user (ID: 789012)
   📅 Submitted: Feb 17, 2026 - 3:15 PM
   💰 Reward: 6 OORT
   🔗 [View File]
   
   [✅ Approve] [❌ Reject]

Page 1/5 | Total Pending: 47
```

**Approval Flow**:
1. Admin clicks "Approve" or uses `/approve 1234`
2. System updates submission status to 'approved'
3. Moves reward from pending_balance to balance
4. Sends notification to user
5. Logs admin action
6. Updates user progression (streak, level)

**Files to Create/Modify**:
- `src/bot/middleware/adminMiddleware.ts` - Permission checks
- `src/bot/commands/admin.ts` - Enhanced admin commands
- `src/bot/menus/adminMenu.ts` - Admin panel interface
- `src/services/adminService.ts` - Admin operations
- `src/services/notificationService.ts` - User notifications
- `src/config/index.ts` - Add ADMIN_IDS from env

**Deliverables**:
- Functional admin review panel
- Approval/rejection workflow
- User notifications
- Admin action logging

---

### Phase 6: Gamification Mechanics ⏱️ 5-6 hours

**Tasks**:
1. Implement level system based on approved contributions
2. Create streak tracking (daily contribution)
3. Build achievement system with unlockable badges
4. Add progress indicators
5. Create level-up notifications
6. Design achievement unlock animations (text-based)

**Gamification Features**:

#### Level System
```typescript
// Level calculation based on approved contributions
const levels = [
    { level: 1, required: 0, title: 'Newcomer' },
    { level: 2, required: 5, title: 'Contributor' },
    { level: 3, required: 15, title: 'Regular' },
    { level: 4, required: 30, title: 'Dedicated' },
    { level: 5, required: 50, title: 'Expert' },
    { level: 6, required: 100, title: 'Master' },
    { level: 7, required: 200, title: 'Legend' },
];
```

#### Achievements
- 🎬 **First Steps** - Submit your first video
- 🎤 **Voice Activated** - Submit your first voice recording
- 🔥 **On Fire** - Maintain a 7-day streak
- 💯 **Centurion** - Complete 100 contributions
- 🏆 **Perfectionist** - 10 approved submissions in a row
- 💰 **First Withdrawal** - Complete your first withdrawal
- 🌟 **DataHub Connected** - Link your DataHub account

#### Streak System
- Track daily contributions
- Reset on missed days
- Display current streak in stats
- Bonus rewards for milestone streaks (7, 30, 100 days)

**Stats Dashboard Example**:
```
📊 Your Stats

👤 Level 4 - Dedicated Contributor
━━━━━━━━━━━━━━━━━━━━
⭐ XP: 35/50 to Level 5
[██████████████░░░░░░] 70%

🔥 Current Streak: 12 days
🏆 Longest Streak: 18 days

📈 Performance:
✅ Approved: 35 contributions
⏳ Pending: 4 contributions
❌ Rejected: 2 contributions
📊 Approval Rate: 94.6%

🎖️ Achievements Unlocked: 5/12
🎬 First Steps
🎤 Voice Activated
🔥 On Fire (7-day streak)
🌟 DataHub Connected
💰 First Withdrawal

🗓️ Member Since: Jan 15, 2026
📅 Days Active: 28 days
```

**Files to Create/Modify**:
- `src/services/progressionService.ts` - Level & streak logic
- `src/services/achievementService.ts` - Achievement tracking
- `src/database/seeds/achievements.ts` - Achievement definitions
- `src/bot/menus/statsMenu.ts` - Enhanced stats display
- `src/bot/handlers/submissionHandler.ts` - Update progression on approval

**Deliverables**:
- Working level system
- Streak tracking
- Achievement unlocking
- Enhanced stats dashboard

---

### Phase 7: Testing & Stability ⏱️ 3-4 hours

**Tasks**:
1. Fix inline button callback handlers
2. Ensure all commands work reliably
3. Test database connection stability under load
4. Verify approval workflow end-to-end
5. Test edge cases:
   - Multiple rapid submissions
   - Concurrent admin approvals
   - Balance calculation accuracy
   - Streak edge cases (timezone handling)
6. Performance testing with simulated users
7. Error handling and graceful degradation

**Test Scenarios**:
- ✅ User submits video → pending balance increases
- ✅ Admin approves → approved balance increases, pending decreases
- ✅ User views history → sees correct status
- ✅ Streak updates correctly on daily contribution
- ✅ Level up triggers on threshold
- ✅ Achievement unlocks properly
- ✅ Withdrawal requires minimum balance
- ✅ Menu navigation works smoothly
- ✅ Database connections remain stable

**Files to Create/Modify**:
- `src/bot/index.ts` - Enhanced error handling
- `TESTING_GUIDE.md` - Updated test scenarios
- `src/utils/errorHandler.ts` - Centralized error handling

**Deliverables**:
- Stable, production-ready bot
- Comprehensive test coverage
- Updated documentation

---

## 🔧 Technical Implementation Details

### Callback Query Router Enhancement

```typescript
// src/bot/handlers/callbackRouter.ts
export async function routeCallback(
    bot: TelegramBot,
    query: TelegramBot.CallbackQuery
): Promise<void> {
    const data = query.data;
    const chatId = query.message!.chat.id;
    const messageId = query.message!.message_id;

    // Answer immediately to remove loading state
    await bot.answerCallbackQuery(query.id);

    // Route based on prefix
    if (data?.startsWith('menu_')) {
        await handleMenuNavigation(bot, query);
    } else if (data?.startsWith('task_')) {
        await handleTaskSelection(bot, query);
    } else if (data?.startsWith('approve_')) {
        await handleAdminApprove(bot, query);
    } else if (data?.startsWith('reject_')) {
        await handleAdminReject(bot, query);
    } else if (data?.startsWith('history_')) {
        await handleHistoryPagination(bot, query);
    } else if (data?.startsWith('withdraw_')) {
        await handleWithdrawConfirm(bot, query);
    }
}
```

### Reward Calculation Service

```typescript
// src/services/rewardService.ts
export class RewardService {
    async calculateReward(submissionType: string): Promise<number> {
        if (submissionType === 'video') {
            return config.earnings.videoTaskReward;
        } else if (submissionType === 'voice') {
            return config.earnings.voiceTaskReward;
        }
        return 0;
    }

    async setPendingReward(userId: number, amount: number): Promise<void> {
        await db.query(
            'UPDATE users SET pending_balance = pending_balance + $1 WHERE id = $2',
            [amount, userId]
        );
    }

    async approveReward(userId: number, submissionId: number): Promise<void> {
        const submission = await this.getSubmission(submissionId);
        
        await db.query('BEGIN');
        try {
            // Move from pending to approved
            await db.query(
                `UPDATE users 
                 SET balance = balance + $1, 
                     pending_balance = pending_balance - $1 
                 WHERE id = $2`,
                [submission.reward_amount, userId]
            );

            // Update submission status
            await db.query(
                'UPDATE submissions SET status = $1, reviewed_at = CURRENT_TIMESTAMP WHERE id = $2',
                ['approved', submissionId]
            );

            await db.query('COMMIT');
        } catch (error) {
            await db.query('ROLLBACK');
            throw error;
        }
    }
}
```

### Progression Service

```typescript
// src/services/progressionService.ts
export class ProgressionService {
    async updateStreak(userId: number): Promise<{ streakUpdated: boolean; currentStreak: number }> {
        const progression = await this.getProgression(userId);
        const today = new Date().toISOString().split('T')[0];
        const lastDate = progression.last_contribution_date;

        if (!lastDate || this.isConsecutiveDay(lastDate, today)) {
            const newStreak = (progression.current_streak || 0) + 1;
            await db.query(
                `UPDATE user_progression 
                 SET current_streak = $1, 
                     longest_streak = GREATEST(longest_streak, $1),
                     last_contribution_date = $2
                 WHERE user_id = $3`,
                [newStreak, today, userId]
            );
            return { streakUpdated: true, currentStreak: newStreak };
        } else if (this.isSameDay(lastDate, today)) {
            return { streakUpdated: false, currentStreak: progression.current_streak };
        } else {
            // Streak broken
            await db.query(
                `UPDATE user_progression 
                 SET current_streak = 1, 
                     last_contribution_date = $1
                 WHERE user_id = $2`,
                [today, userId]
            );
            return { streakUpdated: true, currentStreak: 1 };
        }
    }

    async checkLevelUp(userId: number): Promise<{ leveledUp: boolean; newLevel: number }> {
        const progression = await this.getProgression(userId);
        const currentLevel = progression.level;
        const contributions = progression.total_approved_contributions;

        const newLevel = this.calculateLevel(contributions);

        if (newLevel > currentLevel) {
            await db.query(
                'UPDATE user_progression SET level = $1 WHERE user_id = $2',
                [newLevel, userId]
            );
            return { leveledUp: true, newLevel };
        }

        return { leveledUp: false, newLevel: currentLevel };
    }

    private calculateLevel(contributions: number): number {
        const levels = [
            { level: 1, required: 0 },
            { level: 2, required: 5 },
            { level: 3, required: 15 },
            { level: 4, required: 30 },
            { level: 5, required: 50 },
            { level: 6, required: 100 },
            { level: 7, required: 200 },
        ];

        for (let i = levels.length - 1; i >= 0; i--) {
            if (contributions >= levels[i].required) {
                return levels[i].level;
            }
        }
        return 1;
    }
}
```

---

## 📦 File Structure After Implementation

```
telegram-bot/
├── src/
│   ├── bot/
│   │   ├── commands/
│   │   │   ├── start.ts (✏️ modified)
│   │   │   ├── admin.ts (✏️ enhanced)
│   │   │   └── ... (existing commands)
│   │   ├── handlers/
│   │   │   ├── callbackRouter.ts (🆕 new)
│   │   │   ├── menuHandler.ts (🆕 new)
│   │   │   ├── historyHandler.ts (🆕 new)
│   │   │   ├── videoHandler.ts (✏️ modified)
│   │   │   ├── voiceHandler.ts (✏️ modified)
│   │   │   └── ... (existing handlers)
│   │   ├── menus/
│   │   │   ├── mainMenu.ts (🆕 new)
│   │   │   ├── tasksMenu.ts (🆕 new)
│   │   │   ├── statsMenu.ts (🆕 new)
│   │   │   ├── balanceMenu.ts (🆕 new)
│   │   │   ├── historyMenu.ts (🆕 new)
│   │   │   └── adminMenu.ts (🆕 new)
│   │   ├── middleware/
│   │   │   └── adminMiddleware.ts (🆕 new)
│   │   └── index.ts (✏️ modified)
│   ├── services/
│   │   ├── userService.ts (✏️ modified)
│   │   ├── rewardService.ts (🆕 new)
│   │   ├── progressionService.ts (🆕 new)
│   │   ├── achievementService.ts (🆕 new)
│   │   ├── submissionService.ts (🆕 new)
│   │   ├── notificationService.ts (🆕 new)
│   │   └── adminService.ts (🆕 new)
│   ├── database/
│   │   ├── index.ts (✏️ modified)
│   │   ├── migrations/
│   │   │   └── 001_gamification_upgrade.sql (🆕 new)
│   │   └── seeds/
│   │       └── achievements.ts (🆕 new)
│   ├── utils/
│   │   ├── errorHandler.ts (🆕 new)
│   │   └── progressBar.ts (🆕 new)
│   └── config/
│       └── index.ts (✏️ modified - add ADMIN_IDS)
├── .env (✏️ modified - add BOT_ADMIN_IDS)
├── GAMIFICATION_UPGRADE_PLAN.md (📄 this document)
└── TESTING_GUIDE.md (✏️ updated)
```

---

## 🎯 Success Criteria

### Functional Requirements
- ✅ Main menu with inline buttons works reliably
- ✅ All menu sections accessible and functional
- ✅ Pending vs approved balance clearly separated
- ✅ Contribution history displays correctly with pagination
- ✅ Admin can approve/reject submissions
- ✅ Users receive notifications on approval/rejection
- ✅ Streak tracking updates daily
- ✅ Level system calculates correctly
- ✅ Achievements unlock properly
- ✅ Withdrawal requires 150 OORT minimum

### Non-Functional Requirements
- ✅ Database connections remain stable under load
- ✅ Response time < 2 seconds for all interactions
- ✅ No callback query timeouts
- ✅ Graceful error handling with user-friendly messages
- ✅ Admin actions logged for audit trail
- ✅ Balance calculations are accurate and atomic

### User Experience
- ✅ Interface feels like a game, not a utility bot
- ✅ Clear progression indicators
- ✅ Transparent reward system builds trust
- ✅ Navigation is intuitive
- ✅ Feedback is immediate and encouraging

---

## 🚀 Deployment Strategy

### Pre-Deployment Checklist
1. ✅ All database migrations tested
2. ✅ Environment variables configured (BOT_ADMIN_IDS)
3. ✅ Achievement seed data loaded
4. ✅ Admin accounts verified
5. ✅ Backup of production database
6. ✅ Rollback plan prepared

### Deployment Steps
1. Stop current bot instance
2. Pull latest code
3. Run database migrations
4. Seed achievements
5. Update environment variables
6. Build TypeScript (`npm run build`)
7. Start bot (`npm start`)
8. Monitor logs for errors
9. Test critical paths (submit, approve, withdraw)

### Post-Deployment Verification
1. Test /start command with new menu
2. Submit test video/voice as regular user
3. Approve submission as admin
4. Verify balance updates correctly
5. Check history displays properly
6. Test streak tracking
7. Verify achievement unlocking
8. Test withdrawal flow

---

## 📝 Environment Variables Required

Add to `.env`:
```bash
# Admin Configuration
BOT_ADMIN_IDS=123456789,987654321  # Comma-separated Telegram user IDs

# Reward Configuration (already exists, verify values)
VIDEO_TASK_REWARD=9.00
VOICE_TASK_REWARD=6.00
MIN_WITHDRAWAL_AMOUNT=150.00

# Gamification (optional overrides)
LEVEL_UP_NOTIFICATION=true
ACHIEVEMENT_NOTIFICATION=true
STREAK_BONUS_ENABLED=true
```

---

## 🔄 Migration Path from Current System

### Data Migration
1. Add `pending_balance` column to existing users (default 0)
2. Add `reward_amount` to existing submissions
3. Create `user_progression` records for existing users
4. Backfill progression data from submission history
5. Initialize streaks based on recent activity

### Backward Compatibility
- Existing commands continue to work
- Old keyboard buttons redirect to new menu
- Existing balances preserved
- Historical submissions remain accessible

---

## 📞 Next Steps

**Immediate Actions**:
1. ✅ Review and approve this implementation plan
2. ⏳ Confirm admin Telegram IDs for BOT_ADMIN_IDS
3. ⏳ Decide on achievement list (use defaults or customize)
4. ⏳ Set reward values (currently 9 OORT video, 6 OORT voice)
5. ⏳ Approve timeline and prioritization

**Ready to Begin**: Upon your approval, I will start with Phase 1 (Database Schema Upgrades) and proceed sequentially through all phases.

---

## 💬 Questions for Clarification

1. **Admin IDs**: What are the Telegram user IDs for admin accounts?
2. **Reward Values**: Confirm 9 OORT for video, 6 OORT for voice?
3. **Withdrawal Threshold**: Confirm 150 OORT minimum?
4. **Achievement Customization**: Use default achievements or provide custom list?
5. **Deployment Window**: Preferred time for deployment (to minimize user disruption)?
6. **Testing Environment**: Should we test on a separate bot token first?

---

**Status**: ⏳ Awaiting approval to proceed with implementation.

**Estimated Completion**: 3-4 working days from approval.

**Risk Level**: 🟢 Low - Well-defined scope, incremental approach, rollback plan in place.
