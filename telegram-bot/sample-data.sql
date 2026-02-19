-- Sample Data for Telegram Micro Tasks Bot
-- Run this after the database is initialized

-- ============================================
-- DAILY TASKS
-- ============================================

-- Video Task for Today
INSERT INTO daily_tasks (task_date, task_type, task_description, reward_amount, is_active)
VALUES (
  CURRENT_DATE,
  'video',
  'Record yourself picking up a book from a table and placing it on a shelf. Use rear camera only, face should not be visible.',
  0.25,
  TRUE
);

-- Voice Task 1 for Today
INSERT INTO daily_tasks (task_date, task_type, task_description, voice_text, reward_amount, is_active)
VALUES (
  CURRENT_DATE,
  'voice_1',
  'Voice Task 1 - Read the provided text clearly',
  'Artificial intelligence is transforming how we interact with technology every single day. Machine learning algorithms analyze vast amounts of data to provide personalized experiences.',
  0.20,
  TRUE
);

-- Voice Task 2 for Today
INSERT INTO daily_tasks (task_date, task_type, task_description, voice_text, reward_amount, is_active)
VALUES (
  CURRENT_DATE,
  'voice_2',
  'Voice Task 2 - Read the provided text clearly',
  'High-quality training data is essential for developing accurate and reliable AI models. Human feedback helps improve model performance significantly.',
  0.20,
  TRUE
);

-- ============================================
-- DATAHUB QUESTIONS
-- ============================================

-- Question 1
INSERT INTO datahub_questions (
  question_date,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  explanation,
  is_active
)
VALUES (
  CURRENT_DATE,
  'What does RLHF stand for in AI development?',
  'Reinforcement Learning from Human Feedback',
  'Rapid Learning for High Frequency',
  'Random Logic and Heuristic Functions',
  'Recursive Learning with Feedback',
  'A',
  'RLHF (Reinforcement Learning from Human Feedback) is a technique used to train AI models using human preferences and feedback to improve their responses.',
  TRUE
);

-- ============================================
-- FUTURE TASKS (Template for next days)
-- ============================================

-- Uncomment and modify dates as needed

/*
-- Tomorrow's Video Task
INSERT INTO daily_tasks (task_date, task_type, task_description, reward_amount, is_active)
VALUES (
  CURRENT_DATE + INTERVAL '1 day',
  'video',
  'Record yourself opening a fridge and taking out an item. Use rear camera only.',
  0.25,
  TRUE
);

-- Tomorrow's Voice Tasks
INSERT INTO daily_tasks (task_date, task_type, task_description, voice_text, reward_amount, is_active)
VALUES (
  CURRENT_DATE + INTERVAL '1 day',
  'voice_1',
  'Voice Task 1',
  'Natural language processing enables computers to understand and generate human language with increasing accuracy.',
  0.20,
  TRUE
),
(
  CURRENT_DATE + INTERVAL '1 day',
  'voice_2',
  'Voice Task 2',
  'Data annotation and labeling are crucial steps in preparing datasets for machine learning applications.',
  0.20,
  TRUE
);

-- Tomorrow's Question
INSERT INTO datahub_questions (
  question_date,
  question_text,
  option_a,
  option_b,
  option_c,
  option_d,
  correct_answer,
  explanation,
  is_active
)
VALUES (
  CURRENT_DATE + INTERVAL '1 day',
  'What is the primary purpose of data annotation in machine learning?',
  'To label data for training AI models',
  'To compress data files',
  'To encrypt sensitive information',
  'To delete duplicate records',
  'A',
  'Data annotation involves labeling data to provide context and meaning, which is essential for training supervised machine learning models.',
  TRUE
);
*/

-- ============================================
-- VERIFY DATA
-- ============================================

-- Check tasks
SELECT * FROM daily_tasks WHERE task_date = CURRENT_DATE;

-- Check questions
SELECT * FROM datahub_questions WHERE question_date = CURRENT_DATE;
