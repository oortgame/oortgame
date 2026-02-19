import { Pool, PoolClient, types } from 'pg';
import { config } from '../config';

// CRITICAL FIX: Parse PostgreSQL NUMERIC as JavaScript number
// Without this, NUMERIC fields return as strings and break .toFixed() calls
types.setTypeParser(1700, (val: string) => parseFloat(val));

class Database {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      host: config.database.host,
      port: config.database.port,
      database: config.database.name,
      user: config.database.user,
      password: config.database.password,
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    this.pool.on('error', (err) => {
      console.error('Unexpected error on idle client', err);
      process.exit(-1);
    });
  }

  async query(text: string, params?: any[]): Promise<any> {
    const start = Date.now();
    try {
      const res = await this.pool.query(text, params);
      const duration = Date.now() - start;
      console.log('Executed query', { text: text.substring(0, 80), duration, rows: res.rowCount });
      return res;
    } catch (error) {
      console.error('Database query error', { text: text.substring(0, 80), error });
      throw error;
    }
  }

  async getClient(): Promise<PoolClient> {
    return await this.pool.connect();
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  /**
   * Initialize database tables.
   * SELF-HEALING: Uses CREATE TABLE IF NOT EXISTS + ALTER TABLE ADD COLUMN IF NOT EXISTS
   * so existing databases are patched on every startup without data loss.
   * No migration files required.
   */
  async initialize(): Promise<void> {
    console.log('Initializing database...');

    // ── users ─────────────────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS users (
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
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_telegram_id ON users(telegram_id)`);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_datahub_email ON users(datahub_email)`);
    // Patch: add pending_balance if missing on existing DBs
    await this.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_balance DECIMAL(10, 2) DEFAULT 0.00`);

    // ── daily_tasks ───────────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS daily_tasks (
        id SERIAL PRIMARY KEY,
        task_date DATE NOT NULL,
        task_type VARCHAR(50) NOT NULL,
        task_description TEXT NOT NULL,
        voice_text TEXT,
        reward_amount DECIMAL(10, 2) NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_task_date ON daily_tasks(task_date)`);

    // ── submissions ───────────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS submissions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        task_id INTEGER REFERENCES daily_tasks(id),
        submission_type VARCHAR(50) NOT NULL,
        file_url TEXT NOT NULL,
        file_key VARCHAR(500) NOT NULL,
        duration_seconds INTEGER,
        status VARCHAR(50) DEFAULT 'pending',
        rejection_reason TEXT,
        reviewed_by INTEGER REFERENCES users(id),
        reviewed_at TIMESTAMP,
        metadata JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_user_submissions ON submissions(user_id)`);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_submission_status ON submissions(status)`);
    // Patch: add columns that may be missing on existing DBs
    await this.query(`ALTER TABLE submissions ADD COLUMN IF NOT EXISTS reward_amount DECIMAL(10, 2) DEFAULT 0.00`);
    await this.query(`ALTER TABLE submissions ADD COLUMN IF NOT EXISTS user_notified BOOLEAN DEFAULT FALSE`);

    // ── question_bank — persistent pool of AI/RLHF questions ─────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS question_bank (
        id SERIAL PRIMARY KEY,
        question_text TEXT NOT NULL,
        option_a TEXT NOT NULL,
        option_b TEXT NOT NULL,
        option_c TEXT,
        option_d TEXT,
        correct_answer VARCHAR(1) NOT NULL,
        explanation TEXT,
        category VARCHAR(100) DEFAULT 'AI/RLHF',
        difficulty VARCHAR(20) DEFAULT 'medium',
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_question_bank_active ON question_bank(is_active)`);

    // ── datahub_questions — one active question per UTC day ───────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS datahub_questions (
        id SERIAL PRIMARY KEY,
        question_date DATE NOT NULL,
        question_text TEXT NOT NULL,
        option_a TEXT NOT NULL,
        option_b TEXT NOT NULL,
        option_c TEXT,
        option_d TEXT,
        correct_answer VARCHAR(1) NOT NULL,
        explanation TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        question_bank_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    // CRITICAL PATCH: add question_bank_id to tables that existed before this column
    await this.query(`ALTER TABLE datahub_questions ADD COLUMN IF NOT EXISTS question_bank_id INTEGER`);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_question_date ON datahub_questions(question_date)`);

    // ── question_attempts ─────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS question_attempts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        question_id INTEGER REFERENCES datahub_questions(id),
        attempt_date DATE NOT NULL,
        user_answer VARCHAR(1) NOT NULL,
        is_correct BOOLEAN NOT NULL,
        ad_watched BOOLEAN DEFAULT FALSE,
        tickets_earned INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_user_attempts ON question_attempts(user_id, attempt_date)`);

    // ── withdrawals ───────────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS withdrawals (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        amount DECIMAL(10, 2) NOT NULL,
        status VARCHAR(50) DEFAULT 'pending',
        datahub_email VARCHAR(255) NOT NULL,
        processed_at TIMESTAMP,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_user_withdrawals ON withdrawals(user_id)`);

    // ── admin_logs ────────────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS admin_logs (
        id SERIAL PRIMARY KEY,
        admin_id INTEGER REFERENCES users(id),
        action_type VARCHAR(100) NOT NULL,
        target_user_id INTEGER REFERENCES users(id),
        details JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_admin_logs_date ON admin_logs(created_at)`);
    // Patch: add admin_telegram_id (raw Telegram ID, no FK) if missing on existing DBs
    await this.query(`ALTER TABLE admin_logs ADD COLUMN IF NOT EXISTS admin_telegram_id BIGINT`);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_admin_logs_telegram ON admin_logs(admin_telegram_id)`);

    // ── ad_views ──────────────────────────────────────────────────────────────
    await this.query(`
      CREATE TABLE IF NOT EXISTS ad_views (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        ad_id VARCHAR(255),
        view_date DATE NOT NULL,
        completed BOOLEAN DEFAULT FALSE,
        duration_seconds INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.query(`CREATE INDEX IF NOT EXISTS idx_user_ad_views ON ad_views(user_id, view_date)`);

    // ── Seed question_bank (30 AI/RLHF questions, idempotent) ─────────────────
    // WHERE NOT EXISTS guard: safe to run on every startup, never duplicates.
    await this.query(`
      INSERT INTO question_bank
        (question_text, option_a, option_b, option_c, option_d, correct_answer, explanation, category)
      SELECT q.* FROM (VALUES
        ('What does RLHF stand for in AI development?',
         'Reinforcement Learning from Human Feedback',
         'Recursive Learning with Hidden Features',
         'Randomized Learning with Heuristic Functions',
         'Regulated Learning for Human Frameworks',
         'A',
         'RLHF (Reinforcement Learning from Human Feedback) is a technique used to align AI models with human preferences by training them using human-provided ratings.',
         'AI Fundamentals'),
        ('Which of the following best describes a Large Language Model (LLM)?',
         'A database that stores large amounts of text',
         'A neural network trained on vast text data to generate and understand language',
         'A search engine that indexes web pages',
         'A translation tool that converts between programming languages',
         'B',
         'LLMs are neural networks trained on massive text datasets, enabling them to generate, summarize, translate, and reason about language.',
         'AI Fundamentals'),
        ('What is the primary purpose of data annotation in AI?',
         'To compress data for storage efficiency',
         'To label data so AI models can learn from it',
         'To encrypt sensitive user information',
         'To convert audio to text automatically',
         'B',
         'Data annotation involves labeling raw data (images, text, audio) with meaningful tags so supervised learning models can learn patterns from it.',
         'Data Collection'),
        ('What is hallucination in the context of AI language models?',
         'When the model processes images instead of text',
         'When the model generates confident but factually incorrect information',
         'When the model runs too slowly due to large inputs',
         'When the model refuses to answer a question',
         'B',
         'AI hallucination refers to when a model generates plausible-sounding but factually wrong or fabricated information with apparent confidence.',
         'AI Safety'),
        ('Which technique is used to fine-tune a pre-trained model on a specific task?',
         'Pre-processing',
         'Transfer learning',
         'Data augmentation',
         'Tokenization',
         'B',
         'Transfer learning involves taking a model pre-trained on a large dataset and fine-tuning it on a smaller, task-specific dataset.',
         'AI Fundamentals'),
        ('What is a token in the context of language models?',
         'A security credential for API access',
         'A unit of text (word, subword, or character) that the model processes',
         'A reward given to the model during training',
         'A type of neural network layer',
         'B',
         'Tokens are the basic units of text that LLMs process. A token can be a word, part of a word, or a single character depending on the tokenizer.',
         'AI Fundamentals'),
        ('What does bias mean in the context of AI models?',
         'The model always gives the same answer',
         'Systematic errors in model outputs due to skewed training data or design choices',
         'The model is too slow to respond',
         'The model uses too much memory',
         'B',
         'AI bias refers to systematic and unfair discrimination in model outputs, often caused by imbalanced or unrepresentative training data.',
         'AI Safety'),
        ('What is the role of a reward model in RLHF?',
         'To generate new training data automatically',
         'To score AI outputs based on human preference ratings',
         'To compress the main model for faster inference',
         'To translate between different AI architectures',
         'B',
         'In RLHF, a reward model is trained on human preference data to predict which AI outputs humans prefer, then used to guide the main model.',
         'AI/RLHF'),
        ('What is prompt engineering?',
         'Building hardware for AI servers',
         'Crafting input text to guide AI models toward desired outputs',
         'Writing code to train neural networks',
         'Designing user interfaces for AI applications',
         'B',
         'Prompt engineering is the practice of designing and optimizing input prompts to elicit better, more accurate, or more useful responses from AI models.',
         'AI Fundamentals'),
        ('Which of the following is a key challenge in collecting voice data for AI?',
         'Voice files are too small to store',
         'Ensuring diversity in accents, languages, and speaking styles',
         'Voice data cannot be used for machine learning',
         'Microphones are too expensive',
         'B',
         'Voice AI systems need diverse training data covering different accents, dialects, ages, and speaking environments to work accurately for all users.',
         'Data Collection'),
        ('What is overfitting in machine learning?',
         'When a model trains too quickly',
         'When a model performs well on training data but poorly on new data',
         'When a model uses too many GPUs',
         'When a model generates outputs that are too long',
         'B',
         'Overfitting occurs when a model memorizes training data too closely, causing it to fail to generalize to new, unseen examples.',
         'AI Fundamentals'),
        ('What is the purpose of a validation set during model training?',
         'To store the final model weights',
         'To evaluate model performance during training without influencing it',
         'To generate synthetic training data',
         'To compress the model for deployment',
         'B',
         'A validation set is held out from training and used to monitor model performance, helping detect overfitting and tune hyperparameters.',
         'AI Fundamentals'),
        ('What does multimodal AI mean?',
         'An AI that can run on multiple computers simultaneously',
         'An AI that can process and generate multiple types of data (text, images, audio)',
         'An AI that supports multiple programming languages',
         'An AI that has multiple versions',
         'B',
         'Multimodal AI systems can understand and generate different types of data such as text, images, audio, and video, often combining them.',
         'AI Fundamentals'),
        ('Why is human feedback important in training AI systems?',
         'It makes the training process faster',
         'It helps align AI behavior with human values and preferences',
         'It reduces the cost of cloud computing',
         'It eliminates the need for large datasets',
         'B',
         'Human feedback helps AI systems learn what outputs are helpful, harmless, and honest — qualities that are difficult to capture with automated metrics alone.',
         'AI/RLHF'),
        ('What is data privacy in the context of AI training?',
         'Keeping the AI model code secret',
         'Protecting personal information used in training datasets from unauthorized access',
         'Encrypting the model weights',
         'Hiding the training results from competitors',
         'B',
         'Data privacy in AI involves ensuring that personal information used to train models is collected with consent, anonymized, and protected from misuse.',
         'AI Safety'),
        ('What is a neural network?',
         'A network of physical computers connected by cables',
         'A computational model inspired by the human brain, consisting of interconnected nodes',
         'A type of database for storing AI outputs',
         'A programming language for AI development',
         'B',
         'Neural networks are machine learning models composed of layers of interconnected nodes (neurons) that learn to recognize patterns in data.',
         'AI Fundamentals'),
        ('What does inference mean in AI?',
         'Training a new model from scratch',
         'Using a trained model to generate predictions or outputs on new data',
         'Evaluating the quality of training data',
         'Compressing a model for mobile devices',
         'B',
         'Inference is the process of running a trained AI model on new inputs to produce outputs — as opposed to training, which is when the model learns.',
         'AI Fundamentals'),
        ('Which practice helps ensure AI voice data quality?',
         'Recording in noisy environments for diversity',
         'Using clear pronunciation, natural pacing, and following the provided script',
         'Speaking as fast as possible to save time',
         'Using voice changers for variety',
         'B',
         'High-quality voice data requires natural, clear speech that follows instructions. Noise, unnatural pacing, or deviating from scripts reduces data value.',
         'Data Collection'),
        ('What is consent in the context of data collection for AI?',
         'The process of compressing data files',
         'Permission given by individuals for their data to be collected and used',
         'A type of data format used in machine learning',
         'The accuracy score of a trained model',
         'B',
         'Informed consent means that people understand and agree to how their data will be collected, stored, and used before participating in data collection.',
         'AI Safety'),
        ('What is the difference between supervised and unsupervised learning?',
         'Supervised learning uses GPUs; unsupervised uses CPUs',
         'Supervised learning uses labeled data; unsupervised finds patterns in unlabeled data',
         'Supervised learning is faster; unsupervised is more accurate',
         'Supervised requires internet; unsupervised works offline',
         'B',
         'Supervised learning trains on labeled examples with known answers. Unsupervised learning discovers hidden patterns in data without predefined labels.',
         'AI Fundamentals'),
        ('What is model alignment in AI?',
         'Adjusting the physical position of AI hardware',
         'Ensuring AI systems behave in accordance with human values and intentions',
         'Synchronizing multiple AI models to run simultaneously',
         'Formatting AI outputs to match a specific style',
         'B',
         'AI alignment is the challenge of ensuring that AI systems pursue goals and exhibit behaviors that are beneficial and consistent with human values.',
         'AI Safety'),
        ('Why is video data valuable for AI training?',
         'Videos are easier to store than images',
         'Videos capture motion, context, and temporal information that static images cannot',
         'Videos are cheaper to collect than text data',
         'Videos can be processed without any annotation',
         'B',
         'Video data provides rich temporal and spatial information about how objects move and interact, which is essential for training action recognition and robotics AI.',
         'Data Collection'),
        ('What is zero-shot learning in AI?',
         'Training a model with no data at all',
         'A model ability to perform tasks it was not explicitly trained on',
         'Running a model without any computational resources',
         'Deleting all model weights and starting over',
         'B',
         'Zero-shot learning refers to an AI model ability to handle tasks or categories it has never seen during training, by generalizing from related knowledge.',
         'AI Fundamentals'),
        ('What is the purpose of data augmentation?',
         'To delete duplicate entries from a dataset',
         'To artificially expand a training dataset by creating modified versions of existing data',
         'To convert data from one format to another',
         'To speed up the data loading process',
         'B',
         'Data augmentation creates new training examples by applying transformations (flipping, rotating, adding noise) to existing data, improving model robustness.',
         'Data Collection'),
        ('What does ethical AI refer to?',
         'AI systems that can make moral decisions autonomously',
         'Developing and deploying AI in ways that are fair, transparent, and beneficial to society',
         'AI that only performs tasks approved by governments',
         'AI systems that never make mistakes',
         'B',
         'Ethical AI encompasses principles like fairness, accountability, transparency, and privacy to ensure AI systems benefit people without causing harm.',
         'AI Safety'),
        ('What is natural language processing (NLP)?',
         'Teaching computers to speak human languages verbally',
         'A field of AI focused on enabling computers to understand and generate human language',
         'A method for translating programming code into plain English',
         'A technique for compressing text files',
         'B',
         'NLP is a branch of AI that deals with the interaction between computers and human language, enabling tasks like translation, summarization, and sentiment analysis.',
         'AI Fundamentals'),
        ('What makes a good video contribution for AI training?',
         'Using filters and effects to make it more interesting',
         'Clear, well-lit footage following the task instructions without showing your face',
         'Recording the longest video possible for more data',
         'Using a front camera for better quality',
         'B',
         'Good training video data is clear, follows instructions precisely, avoids identifying information, and captures the intended action without distractions.',
         'Data Collection'),
        ('What is federated learning?',
         'A method where multiple countries collaborate on AI research',
         'Training AI models across distributed devices without sharing raw data',
         'A technique for training models on government datasets',
         'A way to combine multiple AI models into one',
         'B',
         'Federated learning trains models across many devices (like phones) using local data, sending only model updates — not raw data — to a central server.',
         'AI Fundamentals'),
        ('What is the main risk of using AI-generated voices in voice data collection?',
         'AI voices are too quiet to be recorded properly',
         'AI voices lack the natural variation and authenticity needed for training real speech models',
         'AI voices use too much storage space',
         'AI voices are only available in English',
         'B',
         'AI-generated voices are synthetic and lack the natural imperfections, accents, and emotional variation of real human speech, making them poor training data.',
         'Data Collection'),
        ('What does context window mean in language models?',
         'The graphical interface of an AI application',
         'The maximum amount of text a model can process at once',
         'The time limit for generating a response',
         'The number of users that can access a model simultaneously',
         'B',
         'The context window is the maximum number of tokens (text units) a language model can consider at once when generating a response.',
         'AI Fundamentals')
      ) AS q(question_text, option_a, option_b, option_c, option_d, correct_answer, explanation, category)
      WHERE NOT EXISTS (
        SELECT 1 FROM question_bank WHERE question_bank.question_text = q.question_text
      )
    `);

    // ── Create/replace assign_daily_question() SQL function ───────────────────
    // Runs on every startup — CREATE OR REPLACE is idempotent.
    await this.query(`
      CREATE OR REPLACE FUNCTION assign_daily_question()
      RETURNS void AS $$
      DECLARE
          v_today DATE := CURRENT_DATE;
          v_question_id INTEGER;
      BEGIN
          -- Skip if today already has an active question
          IF EXISTS (
              SELECT 1 FROM datahub_questions
              WHERE question_date = v_today AND is_active = TRUE
          ) THEN
              RETURN;
          END IF;

          -- Pick a question not used in the last 30 days
          SELECT qb.id INTO v_question_id
          FROM question_bank qb
          WHERE qb.is_active = TRUE
            AND qb.id NOT IN (
                SELECT dq.question_bank_id
                FROM datahub_questions dq
                WHERE dq.question_bank_id IS NOT NULL
                  AND dq.question_date >= (v_today - INTERVAL '30 days')
            )
          ORDER BY RANDOM()
          LIMIT 1;

          -- Fallback: all questions used recently, pick any
          IF v_question_id IS NULL THEN
              SELECT id INTO v_question_id
              FROM question_bank
              WHERE is_active = TRUE
              ORDER BY RANDOM()
              LIMIT 1;
          END IF;

          IF v_question_id IS NOT NULL THEN
              INSERT INTO datahub_questions (
                  question_date, question_text, option_a, option_b,
                  option_c, option_d, correct_answer, explanation,
                  is_active, question_bank_id
              )
              SELECT v_today, question_text, option_a, option_b,
                     option_c, option_d, correct_answer, explanation,
                     TRUE, id
              FROM question_bank
              WHERE id = v_question_id;
          END IF;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // ── Assign today's question (no-op if already exists) ────────────────────
    await this.query(`SELECT assign_daily_question()`);

    // ── Verify and log schema state ───────────────────────────────────────────
    const qbCount = await this.query(`SELECT COUNT(*) as count FROM question_bank`);
    const dqCount = await this.query(`SELECT COUNT(*) as count FROM datahub_questions WHERE question_date = CURRENT_DATE AND is_active = TRUE`);
    console.log(`✅ question_bank: ${qbCount.rows[0].count} questions seeded`);
    console.log(`✅ datahub_questions: ${dqCount.rows[0].count} active question(s) for today`);

    console.log('Database initialized successfully');
  }

  // Run migrations from SQL files
  async runMigrations(): Promise<void> {
    console.log('Running database migrations...');

    const fs = require('fs');
    const path = require('path');
    const migrationsDir = path.join(__dirname, 'migrations');

    // Check if migrations directory exists
    if (!fs.existsSync(migrationsDir)) {
      console.log('No migrations directory found, skipping migrations');
      return;
    }

    // Get all SQL files in migrations directory
    const files = fs.readdirSync(migrationsDir)
      .filter((file: string) => file.endsWith('.sql'))
      .sort();

    for (const file of files) {
      console.log(`Running migration: ${file}`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');

      try {
        await this.query(sql);
        console.log(`✅ Migration ${file} completed successfully`);
      } catch (error) {
        console.error(`❌ Migration ${file} failed:`, error);
        throw error;
      }
    }

    console.log('All migrations completed successfully');
  }
}

export const db = new Database();
