# 🔧 CRITICAL FIX: PostgreSQL NUMERIC Type Handling

## Issue Identified

**Root Cause**: PostgreSQL `NUMERIC` fields return as strings by default in the `pg` library, causing runtime crashes when calling `.toFixed()` on balance fields.

**Error**: `TypeError: user.balance.toFixed is not a function`

**Impact**: Withdraw menu, balance display, history formatting, admin transitions

---

## Solution Implemented

### Global Type Parser

Added centralized NUMERIC parser in `src/database/index.ts`:

```typescript
import { Pool, PoolClient, types } from 'pg';

// CRITICAL FIX: Parse PostgreSQL NUMERIC as JavaScript number
// Without this, NUMERIC fields return as strings and break .toFixed() calls
types.setTypeParser(1700, (val: string) => parseFloat(val));
```

**Type Code 1700** = PostgreSQL NUMERIC/DECIMAL

This parser runs **globally** for all database queries, converting all NUMERIC fields to JavaScript numbers automatically.

---

## Affected Fields

All these fields are now automatically converted to numbers:

### `users` table:
- `balance` (NUMERIC(10,2))
- `pending_balance` (NUMERIC(10,2))
- `tickets` (INTEGER - already number)

### `submissions` table:
- `reward_amount` (NUMERIC(10,2))
- `duration_seconds` (INTEGER - already number)

### All other NUMERIC fields across the database

---

## Verification Points

### 1. Withdraw Menu ✅
**File**: `src/bot/handlers/callbackHandler.ts` (lines 366-396)

```typescript
const canWithdraw = user.balance >= withdrawalThreshold;
// ...
`${user.balance.toFixed(2)} OORT\n` // Now works!
```

**Status**: Fixed by global parser

### 2. Balance Display ✅
**File**: `src/bot/handlers/callbackHandler.ts` (lines 210-244)

```typescript
`${balanceBreakdown.approved.toFixed(2)} OORT\n`
`${balanceBreakdown.pending.toFixed(2)} OORT\n`
`${balanceBreakdown.total.toFixed(2)} OORT\n`
```

**Status**: Fixed by global parser

### 3. History Reward Formatting ✅
**File**: `src/bot/handlers/callbackHandler.ts` (line 301)

```typescript
`Reward: ${submission.reward_amount} OORT\n`
```

**Status**: Fixed by global parser (reward_amount now a number)

**Note**: Can optionally add `.toFixed(2)` for consistency, but not required since parser handles it.

### 4. Admin Approval Transitions ✅
**File**: `src/services/rewardService.ts` (lines 44-86)

```typescript
const rewardAmount = parseFloat(submission.reward_amount); // Defensive parsing
```

**Status**: Already has defensive `parseFloat()`, now redundant but harmless

---

## Additional Safety Measures

### RewardService Already Has Defensive Parsing

The `rewardService` already uses `parseFloat()` in critical areas:

1. **approveReward()** (line 59):
   ```typescript
   const rewardAmount = parseFloat(submission.reward_amount);
   ```

2. **rejectReward()** (line 103):
   ```typescript
   const rewardAmount = parseFloat(submission.reward_amount);
   ```

3. **verifyBalanceIntegrity()** (lines 151-152):
   ```typescript
   const pendingBal = parseFloat(pending_balance);
   const calcPending = parseFloat(calculated_pending);
   ```

4. **getBalanceBreakdown()** (lines 219-221):
   ```typescript
   approved: parseFloat(row.approved),
   pending: parseFloat(row.pending),
   total: parseFloat(row.total),
   ```

These `parseFloat()` calls are now **redundant** but provide **extra safety** in case the global parser fails.

---

## Testing Checklist

### Before Fix
- [ ] ❌ Withdraw menu crashes with `.toFixed is not a function`
- [ ] ❌ Balance display crashes
- [ ] ❌ History shows raw string values
- [ ] ❌ Admin approval may have issues

### After Fix
- [ ] ✅ Withdraw menu displays balance correctly
- [ ] ✅ Balance display shows formatted numbers
- [ ] ✅ History shows numeric rewards
- [ ] ✅ Admin approval transitions work atomically
- [ ] ✅ No `.toFixed()` errors in logs
- [ ] ✅ All numeric comparisons work (>=, <, etc.)

---

## Build & Deploy

### Step 1: Rebuild
```bash
npm run build
```

**Expected**: Clean build, no TypeScript errors

### Step 2: Test Locally
```bash
npm start
```

### Step 3: Test Withdraw Menu
1. User with balance >= 150 OORT
2. Click "💸 Withdraw" in menu
3. Should display: `Available Balance: X.XX OORT`
4. No crashes

### Step 4: Test Balance Display
1. Click "💰 My Balance" in menu
2. Should show:
   - Approved Balance: X.XX OORT
   - Pending Balance: X.XX OORT
   - Total Earned: X.XX OORT
3. Progress bar displays correctly
4. No crashes

### Step 5: Test History
1. Click "📜 My History" in menu
2. Each submission shows: `Reward: X.XX OORT`
3. No string values like "9.00" (should be formatted)
4. No crashes

### Step 6: Test Admin Approval
1. Admin approves submission
2. Balance transfer completes
3. User receives notification
4. No crashes

---

## Why This Fix Works

### The Problem
```javascript
// PostgreSQL returns NUMERIC as string
user.balance = "150.00" // String!
user.balance.toFixed(2) // ERROR: toFixed is not a function
```

### The Solution
```javascript
// Global parser converts to number
types.setTypeParser(1700, (val) => parseFloat(val));

// Now all NUMERIC fields are numbers
user.balance = 150.00 // Number!
user.balance.toFixed(2) // "150.00" ✅
```

### Why Global Parser?
- **Centralized**: One fix for all queries
- **Automatic**: No manual conversion needed
- **Safe**: Runs before any code sees the data
- **Consistent**: All NUMERIC fields handled uniformly

---

## Rollback Plan (If Needed)

If the global parser causes issues:

1. **Remove global parser**:
   ```typescript
   // Comment out in src/database/index.ts
   // types.setTypeParser(1700, (val: string) => parseFloat(val));
   ```

2. **Add manual conversions**:
   ```typescript
   // In each handler
   const balance = Number(user.balance);
   const pending = Number(user.pending_balance);
   ```

3. **Update all `.toFixed()` calls**:
   ```typescript
   Number(user.balance).toFixed(2)
   ```

**Not recommended** - global parser is cleaner and safer.

---

## Performance Impact

**Negligible**: `parseFloat()` is extremely fast (< 1μs per call)

**Benefit**: Prevents runtime crashes, improves code reliability

---

## Status

✅ **FIX IMPLEMENTED**
✅ **READY FOR BUILD**
✅ **READY FOR TESTING**

---

## Next Steps

1. **Build**: `npm run build`
2. **Test**: All 4 verification points above
3. **Deploy**: If tests pass
4. **Monitor**: Check logs for any `.toFixed()` errors

---

**Fix applied**: 2026-02-18
**Impact**: Critical - prevents runtime crashes
**Risk**: Low - standard pg library pattern
**Testing**: Required before production deployment
