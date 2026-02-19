# Phase 1: Database Architecture

## 📊 New Database Schema

```
┌─────────────────────────────────────────────────────────────────┐
│                         EXISTING TABLES                          │
└─────────────────────────────────────────────────────────────────┘

┌──────────────────────┐
│       users          │  ← ENHANCED
├──────────────────────┤
│ id                   │
│ telegram_id          │
│ username             │
│ balance              │  (approved, withdrawable)
│ pending_balance      │  🆕 (awaiting review)
│ datahub_verified     │
│ is_banned            │
│ ...                  │
└──────────────────────┘
         │
         │ 1:1
         ▼
┌──────────────────────┐
│  user_progression    │  🆕 NEW TABLE
├──────────────────────┤
│ id                   │
│ user_id              │  FK → users.id
│ level                │  (1-7)
│ total_approved       │
│ total_rejected       │
│ current_streak       │
│ longest_streak       │
│ last_contribution    │
└──────────────────────┘
         │
         │ 1:N
         ▼
┌──────────────────────┐
│  user_achievements   │  🆕 NEW TABLE
├──────────────────────┤
│ id                   │
│ user_id              │  FK → users.id
│ achievement_id       │  FK → achievements.id
│ unlocked_at          │
│ notified             │
└──────────────────────┘
         │
         │ N:1
         ▼
┌──────────────────────┐
│    achievements      │  🆕 NEW TABLE
├──────────────────────┤
│ id                   │
│ achievement_key      │  (unique)
│ title                │
│ description          │
│ icon                 │
│ requirement_type     │
│ requirement_value    │
│ sort_order           │
└──────────────────────┘

┌──────────────────────┐
│    submissions       │  ← ENHANCED
├──────────────────────┤
│ id                   │
│ user_id              │  FK → users.id
│ task_id              │
│ submission_type      │
│ file_url             │
│ status               │  (pending/approved/rejected)
│ reward_amount        │  🆕 (9.00 or 6.00)
│ user_notified        │  🆕
│ reviewed_by          │
│ reviewed_at          │
└──────────────────────┘

┌──────────────────────┐
│   notifications      │  🆕 NEW TABLE
├──────────────────────┤
│ id                   │
│ user_id              │  FK → users.id
│ notification_type    │
│ title                │
│ message              │
│ metadata             │  (JSON)
│ is_read              │
│ sent_at              │
└──────────────────────┘
```

---

## 🎯 Data Flow: Submission to Reward

```
1. USER SUBMITS VIDEO/VOICE
   ↓
2. CREATE SUBMISSION RECORD
   - status = 'pending'
   - reward_amount = 9.00 (video) or 6.00 (voice)
   ↓
3. UPDATE USER PENDING BALANCE
   - pending_balance += reward_amount
   ↓
4. ADMIN REVIEWS
   ↓
   ┌─────────────┬─────────────┐
   │   APPROVE   │   REJECT    │
   └─────────────┴─────────────┘
         │              │
         ▼              ▼
   UPDATE SUBMISSION   UPDATE SUBMISSION
   - status = 'approved'   - status = 'rejected'
   - reviewed_at = NOW     - rejection_reason = X
         │              │
         ▼              ▼
   MOVE TO APPROVED    REMOVE FROM PENDING
   - balance += reward  - pending_balance -= reward
   - pending_balance -= reward
         │              │
         ▼              ▼
   UPDATE PROGRESSION  CREATE NOTIFICATION
   - total_approved++  - type = 'rejection'
   - check level up    - message = reason
   - update streak
         │
         ▼
   CHECK ACHIEVEMENTS
   - first_video?
   - streak milestone?
   - contribution count?
         │
         ▼
   CREATE NOTIFICATION
   - type = 'approval'
   - achievement unlocks
```

---

## 🏆 Achievement Unlock Logic

```
ACHIEVEMENT TYPES:

1. COUNT-BASED
   ├─ first_video (1 video)
   ├─ first_voice (1 voice)
   ├─ contributions_10 (10 approved)
   ├─ contributions_50 (50 approved)
   ├─ contributions_100 (100 approved)
   └─ contributions_500 (500 approved)

2. STREAK-BASED
   ├─ streak_7 (7 days)
   └─ streak_30 (30 days)

3. LEVEL-BASED
   ├─ level_5 (reach level 5)
   └─ level_7 (reach level 7)

4. QUALITY-BASED
   ├─ perfect_10 (10 approved in a row)
   └─ approval_rate_95 (95%+ with min 20)

5. ACTION-BASED
   ├─ first_withdrawal
   └─ datahub_linked
```

---

## 📈 Level Calculation

```
LEVEL THRESHOLDS:

Level 1: Newcomer        →  0 contributions
Level 2: Contributor     →  5 contributions
Level 3: Regular         → 15 contributions
Level 4: Dedicated       → 30 contributions
Level 5: Expert          → 50 contributions
Level 6: Master          → 100 contributions
Level 7: Legend          → 200 contributions

CALCULATION:
level = CASE 
    WHEN total_approved >= 200 THEN 7
    WHEN total_approved >= 100 THEN 6
    WHEN total_approved >= 50 THEN 5
    WHEN total_approved >= 30 THEN 4
    WHEN total_approved >= 15 THEN 3
    WHEN total_approved >= 5 THEN 2
    ELSE 1
END
```

---

## 🔥 Streak Tracking

```
STREAK LOGIC:

1. USER SUBMITS CONTRIBUTION
   ↓
2. CHECK last_contribution_date
   ↓
   ┌────────────────────────────────────┐
   │ SAME DAY?                          │
   │ → No change, already contributed   │
   └────────────────────────────────────┘
   ┌────────────────────────────────────┐
   │ CONSECUTIVE DAY?                   │
   │ → current_streak++                 │
   │ → longest_streak = MAX(current, longest) │
   └────────────────────────────────────┘
   ┌────────────────────────────────────┐
   │ MISSED DAYS?                       │
   │ → current_streak = 1 (reset)       │
   └────────────────────────────────────┘
   ↓
3. UPDATE last_contribution_date = TODAY
   ↓
4. CHECK STREAK ACHIEVEMENTS
   - streak_7 unlocked?
   - streak_30 unlocked?
```

---

## 💰 Balance Separation

```
USER BALANCE BREAKDOWN:

┌─────────────────────────────────────┐
│  TOTAL EARNED: 57.50 OORT           │
├─────────────────────────────────────┤
│                                     │
│  ✅ APPROVED BALANCE: 45.50 OORT    │
│     (withdrawable)                  │
│                                     │
│  ⏳ PENDING BALANCE: 12.00 OORT     │
│     (awaiting review)               │
│                                     │
└─────────────────────────────────────┘

QUERIES:

-- Get approved balance
SELECT balance FROM users WHERE id = ?

-- Get pending balance
SELECT pending_balance FROM users WHERE id = ?

-- Get total earned
SELECT (balance + pending_balance) FROM users WHERE id = ?

-- Get pending submissions
SELECT COUNT(*) FROM submissions 
WHERE user_id = ? AND status = 'pending'
```

---

## 🎮 Gamification Summary

```
PROGRESSION SYSTEM:

User
 ├─ Level (1-7)
 ├─ Current Streak (days)
 ├─ Longest Streak (days)
 ├─ Total Approved (count)
 ├─ Total Rejected (count)
 └─ Achievements (unlocked)

REWARD SYSTEM:

Submission
 ├─ Video → 9.00 OORT
 ├─ Voice → 6.00 OORT
 └─ Status
     ├─ Pending → pending_balance
     ├─ Approved → balance
     └─ Rejected → removed

ACHIEVEMENT SYSTEM:

14 Achievements
 ├─ Contribution milestones
 ├─ Streak milestones
 ├─ Level milestones
 ├─ Quality milestones
 └─ Action milestones
```

---

## 🔍 Key Indexes

```
PERFORMANCE OPTIMIZATIONS:

user_progression
 ├─ idx_user_progression_user_id (lookup)
 └─ idx_user_progression_level (leaderboards)

achievements
 ├─ idx_achievements_key (unique lookup)
 └─ idx_achievements_active (filtering)

user_achievements
 ├─ idx_user_achievements_user_id (user lookup)
 └─ idx_user_achievements_achievement_id (achievement lookup)

notifications
 ├─ idx_notifications_user_id (user notifications)
 ├─ idx_notifications_is_read (unread filter)
 └─ idx_notifications_type (type filter)
```

---

**Phase 1 Architecture**: Complete and optimized for gamification! 🎮
