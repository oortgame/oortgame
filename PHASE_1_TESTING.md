# Phase 1 Testing Guide

## 🧪 How to Test the Migration

### Step 1: Build the Project
```bash
npm run build
```

### Step 2: Run the Migration
```bash
npm run migrate
```

**Expected Output**:
```
🔄 Database Migration Tool
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 Validating configuration...
✅ Configuration valid

🗄️  Running migrations...
Running database migrations...
Running migration: 001_gamification_upgrade.sql
Executed query { text: '...', duration: XXXms, rows: X }
✅ Migration 001_gamification_upgrade.sql completed successfully
All migrations completed successfully

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ All migrations completed successfully!
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### Step 3: Verify Tables Created

Connect to your database and run:

```sql
-- Check all new tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('user_progression', 'achievements', 'user_achievements', 'notifications');
```

**Expected**: 4 rows returned

### Step 4: Verify Achievements Seeded

```sql
SELECT COUNT(*) FROM achievements;
```

**Expected**: 14 achievements

```sql
SELECT achievement_key, title, icon 
FROM achievements 
ORDER BY sort_order 
LIMIT 5;
```

**Expected**:
```
achievement_key | title           | icon
----------------|-----------------|-----
first_video     | First Steps     | 🎬
first_voice     | Voice Activated | 🎤
streak_7        | On Fire         | 🔥
streak_30       | Month Strong    | 📅
contributions_10| Getting Started | ⭐
```

### Step 5: Verify User Progression Created

```sql
SELECT COUNT(*) FROM user_progression;
```

**Expected**: Same number as users in your database

```sql
SELECT u.username, up.level, up.total_approved_contributions
FROM users u
JOIN user_progression up ON u.id = up.user_id
LIMIT 5;
```

**Expected**: Shows users with their calculated levels

### Step 6: Verify Pending Balances

```sql
SELECT 
    u.username,
    u.balance as approved_balance,
    u.pending_balance,
    (SELECT COUNT(*) FROM submissions WHERE user_id = u.id AND status = 'pending') as pending_count
FROM users u
WHERE u.pending_balance > 0
LIMIT 5;
```

**Expected**: Users with pending submissions have correct pending_balance

### Step 7: Verify Submission Rewards

```sql
SELECT 
    submission_type,
    reward_amount,
    status,
    COUNT(*) as count
FROM submissions
GROUP BY submission_type, reward_amount, status;
```

**Expected**:
```
submission_type | reward_amount | status   | count
----------------|---------------|----------|------
video           | 9.00          | pending  | X
video           | 9.00          | approved | X
voice           | 6.00          | pending  | X
voice           | 6.00          | approved | X
```

---

## ✅ Success Criteria

Phase 1 is successful if:

- ✅ Migration runs without errors
- ✅ All 4 new tables created
- ✅ 14 achievements seeded
- ✅ All existing users have user_progression records
- ✅ All submissions have reward_amount set
- ✅ Pending balances calculated correctly
- ✅ Indexes created
- ✅ Triggers created

---

## 🚨 If Migration Fails

1. **Check the error message** - It will tell you what went wrong
2. **Verify database connection** - Ensure .env has correct DB credentials
3. **Check for conflicts** - If tables already exist, migration is idempotent
4. **Review logs** - Check console output for specific SQL errors

---

## 🔄 Re-running the Migration

The migration is **idempotent** - you can run it multiple times safely.

It uses:
- `CREATE TABLE IF NOT EXISTS`
- `ALTER TABLE ADD COLUMN IF NOT EXISTS`
- `INSERT ... ON CONFLICT DO NOTHING`

So re-running won't cause errors or duplicate data.

---

## 📊 Quick Verification Script

Save this as `verify_migration.sql` and run it:

```sql
-- Verification Script for Phase 1 Migration

\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo 'Phase 1 Migration Verification'
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'

\echo '\n1. Checking new tables...'
SELECT 
    CASE 
        WHEN COUNT(*) = 4 THEN '✅ All 4 tables created'
        ELSE '❌ Missing tables: ' || (4 - COUNT(*))::text
    END as status
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('user_progression', 'achievements', 'user_achievements', 'notifications');

\echo '\n2. Checking achievements...'
SELECT 
    CASE 
        WHEN COUNT(*) = 14 THEN '✅ All 14 achievements seeded'
        ELSE '❌ Only ' || COUNT(*) || ' achievements found'
    END as status
FROM achievements;

\echo '\n3. Checking user progression...'
SELECT 
    CASE 
        WHEN up_count = u_count THEN '✅ All ' || u_count || ' users have progression records'
        ELSE '❌ Missing progression for ' || (u_count - up_count) || ' users'
    END as status
FROM (
    SELECT COUNT(*) as u_count FROM users
) u,
(
    SELECT COUNT(*) as up_count FROM user_progression
) up;

\echo '\n4. Checking new columns...'
SELECT 
    CASE 
        WHEN COUNT(*) = 3 THEN '✅ All new columns added'
        ELSE '❌ Missing columns'
    END as status
FROM information_schema.columns
WHERE table_schema = 'public'
AND (
    (table_name = 'users' AND column_name = 'pending_balance')
    OR (table_name = 'submissions' AND column_name = 'reward_amount')
    OR (table_name = 'submissions' AND column_name = 'user_notified')
);

\echo '\n5. Checking reward amounts...'
SELECT 
    submission_type,
    reward_amount,
    COUNT(*) as count
FROM submissions
GROUP BY submission_type, reward_amount
ORDER BY submission_type, reward_amount;

\echo '\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo 'Verification Complete'
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
```

Run with:
```bash
psql -h <host> -p <port> -U <user> -d <database> -f verify_migration.sql
```

---

## 🎯 Next Steps After Verification

Once you've verified Phase 1 is successful:

1. ✅ Confirm all tables created
2. ✅ Confirm data backfilled correctly
3. ✅ Give approval to proceed to Phase 2

**Phase 2 Preview**: Game-Oriented Interface
- Main menu with inline buttons
- Navigation system
- Menu handlers
- Enhanced user experience

---

**Ready to test?** Run `npm run build && npm run migrate`
