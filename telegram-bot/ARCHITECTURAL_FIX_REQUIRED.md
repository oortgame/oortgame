# 🚨 Critical Architectural Issue Identified

## Problem Statement

The current implementation **violates the centralized reward logic principle** and does not properly implement the pending/approved balance separation.

### Current Flow (INCORRECT ❌)

```
1. User submits video/voice
   ↓
2. Submission created with status='pending'
   ❌ reward_amount NOT set
   ❌ pending_balance NOT updated
   ↓
3. Admin approves
   ↓
4. Reward calculated in admin handler
   ↓
5. balance += reward (directly)
   ❌ pending_balance NOT decreased
   ❌ Reward logic DUPLICATED
```

### Required Flow (CORRECT ✅)

```
1. User submits video/voice
   ↓
2. Submission created with:
   ✅ status = 'pending'
   ✅ reward_amount = 9.00 (video) or 6.00 (voice)
   ↓
3. User pending_balance updated:
   ✅ pending_balance += reward_amount
   ↓
4. Admin approves
   ↓
5. Atomic balance transfer:
   ✅ balance += reward_amount
   ✅ pending_balance -= reward_amount
   ✅ status = 'approved'
```

---

## Architectural Guarantees Required

### 1. Single Source of Truth for Rewards

**Rule**: Reward amounts MUST be defined in ONE place only.

**Location**: `config.earnings`
```typescript
earnings: {
    videoTaskReward: 9.00,
    voiceTaskReward: 6.00
}
```

**Enforcement**: All handlers and services MUST read from config, never hardcode.

### 2. Pending Balance Derivation

**Rule**: `pending_balance` MUST always equal sum of pending submissions.

**Formula**:
```sql
pending_balance = SUM(reward_amount) WHERE status = 'pending'
```

**Enforcement**: 
- Set `reward_amount` on submission creation
- Update `pending_balance` immediately
- Verify balance integrity on approval/rejection

### 3. Approved Balance Isolation

**Rule**: `balance` MUST only increase on explicit admin approval.

**Enforcement**:
- NEVER update `balance` in submission handlers
- ONLY update in admin approval handler
- Use database transactions for atomicity

### 4. No Reward Logic Duplication

**Rule**: Reward calculation MUST NOT be duplicated across services.

**Current Violations**:
- ❌ Admin handler calculates reward on approval
- ❌ Submission handlers don't set reward_amount
- ❌ No centralized reward service

**Required Fix**:
- ✅ Create `RewardService` with centralized logic
- ✅ All handlers use RewardService
- ✅ Single calculation point

---

## Required Code Changes

### 1. Create Centralized Reward Service

**File**: `src/services/rewardService.ts`

```typescript
import { config } from '../config';
import { db } from '../database';

export class RewardService {
    /**
     * Get reward amount for submission type
     * SINGLE SOURCE OF TRUTH
     */
    getRewardAmount(submissionType: 'video' | 'voice'): number {
        if (submissionType === 'video') {
            return config.earnings.videoTaskReward;
        } else if (submissionType === 'voice') {
            return config.earnings.voiceTaskReward;
        }
        throw new Error(`Invalid submission type: ${submissionType}`);
    }

    /**
     * Add reward to pending balance
     * Called when submission is created
     */
    async addToPendingBalance(userId: number, amount: number): Promise<void> {
        await db.query(
            'UPDATE users SET pending_balance = pending_balance + $1 WHERE id = $2',
            [amount, userId]
        );
    }

    /**
     * Move reward from pending to approved
     * Called when admin approves submission
     * ATOMIC TRANSACTION
     */
    async approveReward(userId: number, submissionId: number): Promise<void> {
        await db.query('BEGIN');
        
        try {
            // Get submission reward amount
            const result = await db.query(
                'SELECT reward_amount FROM submissions WHERE id = $1',
                [submissionId]
            );
            
            if (result.rows.length === 0) {
                throw new Error('Submission not found');
            }
            
            const rewardAmount = parseFloat(result.rows[0].reward_amount);
            
            // Move from pending to approved (ATOMIC)
            await db.query(
                `UPDATE users 
                 SET balance = balance + $1, 
                     pending_balance = pending_balance - $1 
                 WHERE id = $2`,
                [rewardAmount, userId]
            );
            
            await db.query('COMMIT');
        } catch (error) {
            await db.query('ROLLBACK');
            throw error;
        }
    }

    /**
     * Remove reward from pending balance
     * Called when admin rejects submission
     */
    async rejectReward(userId: number, submissionId: number): Promise<void> {
        const result = await db.query(
            'SELECT reward_amount FROM submissions WHERE id = $1',
            [submissionId]
        );
        
        if (result.rows.length === 0) {
            throw new Error('Submission not found');
        }
        
        const rewardAmount = parseFloat(result.rows[0].reward_amount);
        
        await db.query(
            'UPDATE users SET pending_balance = pending_balance - $1 WHERE id = $2',
            [rewardAmount, userId]
        );
    }

    /**
     * Verify balance integrity
     * Ensures pending_balance matches sum of pending submissions
     */
    async verifyBalanceIntegrity(userId: number): Promise<boolean> {
        const result = await db.query(
            `SELECT 
                u.pending_balance,
                COALESCE(SUM(s.reward_amount), 0) as calculated_pending
             FROM users u
             LEFT JOIN submissions s ON s.user_id = u.id AND s.status = 'pending'
             WHERE u.id = $1
             GROUP BY u.id, u.pending_balance`,
            [userId]
        );
        
        if (result.rows.length === 0) return false;
        
        const { pending_balance, calculated_pending } = result.rows[0];
        return Math.abs(parseFloat(pending_balance) - parseFloat(calculated_pending)) < 0.01;
    }
}

export const rewardService = new RewardService();
```

### 2. Update Video Handler

**File**: `src/bot/handlers/videoHandler.ts`

**Changes**:
```typescript
import { rewardService } from '../../services/rewardService';

// After line 96 (Create submission record):
const rewardAmount = rewardService.getRewardAmount('video');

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
        rewardAmount,  // ✅ SET REWARD AMOUNT
        JSON.stringify({...})
    ]
);

// Add to pending balance
await rewardService.addToPendingBalance(user.id, rewardAmount);
```

### 3. Update Voice Handler

**File**: `src/bot/handlers/voiceHandler.ts`

**Changes**: Same as video handler, but use `'voice'` type.

### 4. Update Admin Approval Handler

**File**: `src/bot/commands/admin.ts`

**Changes**:
```typescript
import { rewardService } from '../../services/rewardService';

// In adminApproveCommand, replace lines 97-111:

// Get submission
const subResult = await db.query(
    `SELECT s.*, u.telegram_id, u.first_name
     FROM submissions s
     JOIN users u ON s.user_id = u.id
     WHERE s.id = $1`,
    [submissionId]
);

if (subResult.rows.length === 0) {
    await bot.sendMessage(chatId, '❌ Submission not found.');
    return;
}

const submission = subResult.rows[0];

if (submission.status !== 'pending') {
    await bot.sendMessage(chatId, `⚠️ Submission already ${submission.status}.`);
    return;
}

// Update submission status
await db.query(
    `UPDATE submissions 
     SET status = 'approved', reviewed_by = $1, reviewed_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [telegramId, submissionId]
);

// Move reward from pending to approved (ATOMIC)
await rewardService.approveReward(submission.user_id, submissionId);

// Log admin action
await db.query(
    `INSERT INTO admin_logs (admin_id, action_type, target_user_id, details)
     VALUES ($1, $2, $3, $4)`,
    [telegramId, 'APPROVE_SUBMISSION', submission.user_id, 
     JSON.stringify({ submission_id: submissionId, reward_amount: submission.reward_amount })]
);

await bot.sendMessage(
    chatId,
    `✅ Submission #${submissionId} approved!\\n\\n💰 ${submission.reward_amount} OORT added to user balance.`
);
```

### 5. Update Admin Rejection Handler

**File**: `src/bot/commands/admin.ts`

**Changes**:
```typescript
// After updating submission status (line 186):

// Remove reward from pending balance
await rewardService.rejectReward(submission.user_id, submissionId);
```

---

## Verification Queries

### Check Reward Amounts Set
```sql
SELECT submission_type, reward_amount, COUNT(*) 
FROM submissions 
GROUP BY submission_type, reward_amount;
```

**Expected**:
```
submission_type | reward_amount | count
----------------|---------------|------
video           | 9.00          | X
voice           | 6.00          | X
```

### Check Balance Integrity
```sql
SELECT 
    u.id,
    u.username,
    u.balance as approved,
    u.pending_balance,
    COALESCE(SUM(CASE WHEN s.status = 'pending' THEN s.reward_amount ELSE 0 END), 0) as calculated_pending
FROM users u
LEFT JOIN submissions s ON s.user_id = u.id
GROUP BY u.id, u.username, u.balance, u.pending_balance
HAVING u.pending_balance != COALESCE(SUM(CASE WHEN s.status = 'pending' THEN s.reward_amount ELSE 0 END), 0);
```

**Expected**: 0 rows (all balances match)

### Check No Duplicate Reward Logic
```bash
# Search for hardcoded reward values
grep -r "9.00\|6.00" src/ --include="*.ts" | grep -v config | grep -v test
```

**Expected**: Only in config file

---

## Implementation Priority

### BEFORE Phase 2

1. ✅ Create `RewardService`
2. ✅ Update video handler
3. ✅ Update voice handler
4. ✅ Update admin approval handler
5. ✅ Update admin rejection handler
6. ✅ Run migration to backfill reward_amount
7. ✅ Verify balance integrity
8. ✅ Test approval/rejection flow

### AFTER Fixes

9. ✅ Run production migration
10. ✅ Verify all existing submissions have reward_amount
11. ✅ Verify pending_balance matches pending submissions
12. ✅ Test new submission flow
13. ✅ Test approval flow
14. ✅ Proceed to Phase 2

---

## Risk Mitigation

### Transaction Safety

All balance updates MUST use database transactions:

```typescript
await db.query('BEGIN');
try {
    // Update balance
    // Update pending_balance
    // Update submission status
    await db.query('COMMIT');
} catch (error) {
    await db.query('ROLLBACK');
    throw error;
}
```

### Balance Verification

Add periodic integrity checks:

```typescript
// Run daily
async function verifyAllBalances() {
    const users = await db.query('SELECT id FROM users');
    for (const user of users.rows) {
        const isValid = await rewardService.verifyBalanceIntegrity(user.id);
        if (!isValid) {
            console.error(`Balance integrity issue for user ${user.id}`);
            // Alert admin
        }
    }
}
```

---

## Summary

**Current State**: ❌ Reward logic duplicated, balances not separated
**Required State**: ✅ Centralized rewards, atomic balance transfers
**Action**: Implement RewardService and update all handlers
**Priority**: CRITICAL - Must fix before Phase 2

**This ensures**:
- ✅ Single source of truth for rewards
- ✅ Pending balance always derived from submissions
- ✅ Approved balance only updated on admin approval
- ✅ No reward logic duplication
- ✅ Atomic transactions for data integrity
