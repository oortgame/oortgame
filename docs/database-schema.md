# Database Schema

## Tables

### users
Stores user information and account status.

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  telegram_id BIGINT UNIQUE NOT NULL,
  username VARCHAR(255),
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  datahub_email VARCHAR(255) UNIQUE,
  datahub_verified BOOLEAN DEFAULT FALSE,
  balance DECIMAL(10, 2) DEFAULT 0.00,
  tickets INTEGER DEFAULT 0,
  is_banned BOOLEAN DEFAULT FALSE,
  ban_reason TEXT,
  ip_address VARCHAR(45),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_telegram_id ON users(telegram_id);
CREATE INDEX idx_datahub_email ON users(datahub_email);
```

### daily_tasks
Defines available daily tasks.

```sql
CREATE TABLE daily_tasks (
  id SERIAL PRIMARY KEY,
  task_date DATE NOT NULL,
  task_type VARCHAR(50) NOT NULL, -- 'video', 'voice_1', 'voice_2'
  task_description TEXT NOT NULL,
  voice_text TEXT, -- For voice tasks
  reward_amount DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_task_date ON daily_tasks(task_date);
CREATE INDEX idx_task_type ON daily_tasks(task_type);
```

### submissions
Tracks all user submissions.

```sql
CREATE TABLE submissions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES daily_tasks(id),
  submission_type VARCHAR(50) NOT NULL, -- 'video', 'voice'
  file_url TEXT NOT NULL,
  file_key VARCHAR(500) NOT NULL, -- S3 key
  duration_seconds INTEGER,
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  rejection_reason TEXT,
  reviewed_by INTEGER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  metadata JSONB, -- Store additional metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_submissions ON submissions(user_id);
CREATE INDEX idx_submission_status ON submissions(status);
CREATE INDEX idx_submission_date ON submissions(created_at);
```

### datahub_questions
Stores daily DataHub questions.

```sql
CREATE TABLE datahub_questions (
  id SERIAL PRIMARY KEY,
  question_date DATE NOT NULL,
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT,
  option_d TEXT,
  correct_answer VARCHAR(1) NOT NULL, -- 'A', 'B', 'C', 'D'
  explanation TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_question_date ON datahub_questions(question_date);
```

### question_attempts
Tracks user attempts at DataHub questions.

```sql
CREATE TABLE question_attempts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  question_id INTEGER REFERENCES datahub_questions(id),
  attempt_date DATE NOT NULL,
  user_answer VARCHAR(1) NOT NULL,
  is_correct BOOLEAN NOT NULL,
  ad_watched BOOLEAN DEFAULT FALSE,
  tickets_earned INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_attempts ON question_attempts(user_id, attempt_date);
```

### withdrawals
Tracks withdrawal requests.

```sql
CREATE TABLE withdrawals (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'completed', 'rejected'
  datahub_email VARCHAR(255) NOT NULL,
  processed_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_withdrawals ON withdrawals(user_id);
CREATE INDEX idx_withdrawal_status ON withdrawals(status);
```

### admin_logs
Audit trail for admin actions.

```sql
CREATE TABLE admin_logs (
  id SERIAL PRIMARY KEY,
  admin_id INTEGER REFERENCES users(id),
  action_type VARCHAR(100) NOT NULL,
  target_user_id INTEGER REFERENCES users(id),
  details JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_admin_logs_date ON admin_logs(created_at);
```

### ad_views
Tracks ad viewing for revenue attribution.

```sql
CREATE TABLE ad_views (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  ad_id VARCHAR(255),
  view_date DATE NOT NULL,
  completed BOOLEAN DEFAULT FALSE,
  duration_seconds INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_user_ad_views ON ad_views(user_id, view_date);
```

## Relationships

- **users** → **submissions** (one-to-many)
- **users** → **question_attempts** (one-to-many)
- **users** → **withdrawals** (one-to-many)
- **daily_tasks** → **submissions** (one-to-many)
- **datahub_questions** → **question_attempts** (one-to-many)

## Data Integrity Rules

1. One Telegram ID per user
2. One DataHub email per user
3. Maximum 1 video submission per day per user
4. Maximum 2 voice submissions per day per user
5. Maximum 3 question attempts per day per user
6. Minimum withdrawal amount: $5.00
7. Withdrawals only allowed if datahub_verified = TRUE
