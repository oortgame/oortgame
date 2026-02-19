-- ============================================
-- QUESTION BANK MIGRATION
-- Version: 002
-- Description: Persistent question bank with auto-daily assignment.
--              Eliminates "No question available for today" state.
-- ============================================

-- ============================================
-- 1. CREATE QUESTION BANK TABLE
-- ============================================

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
);

CREATE INDEX IF NOT EXISTS idx_question_bank_active ON question_bank(is_active);
CREATE INDEX IF NOT EXISTS idx_question_bank_category ON question_bank(category);

-- ============================================
-- 2. SEED QUESTION BANK (30 AI/RLHF questions)
-- ============================================

INSERT INTO question_bank (question_text, option_a, option_b, option_c, option_d, correct_answer, explanation, category) VALUES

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

('What is "hallucination" in the context of AI language models?',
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

('What is a "token" in the context of language models?',
 'A security credential for API access',
 'A unit of text (word, subword, or character) that the model processes',
 'A reward given to the model during training',
 'A type of neural network layer',
 'B',
 'Tokens are the basic units of text that LLMs process. A token can be a word, part of a word, or a single character depending on the tokenizer.',
 'AI Fundamentals'),

('What does "bias" mean in the context of AI models?',
 'The model always gives the same answer',
 'Systematic errors in model outputs due to skewed training data or design choices',
 'The model is too slow to respond',
 'The model uses too much memory',
 'B',
 'AI bias refers to systematic and unfair discrimination in model outputs, often caused by imbalanced or unrepresentative training data.',
 'AI Safety'),

('What is the role of a "reward model" in RLHF?',
 'To generate new training data automatically',
 'To score AI outputs based on human preference ratings',
 'To compress the main model for faster inference',
 'To translate between different AI architectures',
 'B',
 'In RLHF, a reward model is trained on human preference data to predict which AI outputs humans prefer, then used to guide the main model.',
 'AI/RLHF'),

('What is "prompt engineering"?',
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

('What is "overfitting" in machine learning?',
 'When a model trains too quickly',
 'When a model performs well on training data but poorly on new data',
 'When a model uses too many GPUs',
 'When a model generates outputs that are too long',
 'B',
 'Overfitting occurs when a model memorizes training data too closely, causing it to fail to generalize to new, unseen examples.',
 'AI Fundamentals'),

('What is the purpose of a "validation set" during model training?',
 'To store the final model weights',
 'To evaluate model performance during training without influencing it',
 'To generate synthetic training data',
 'To compress the model for deployment',
 'B',
 'A validation set is held out from training and used to monitor model performance, helping detect overfitting and tune hyperparameters.',
 'AI Fundamentals'),

('What does "multimodal AI" mean?',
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

('What is "data privacy" in the context of AI training?',
 'Keeping the AI model code secret',
 'Protecting personal information used in training datasets from unauthorized access',
 'Encrypting the model weights',
 'Hiding the training results from competitors',
 'B',
 'Data privacy in AI involves ensuring that personal information used to train models is collected with consent, anonymized, and protected from misuse.',
 'AI Safety'),

('What is a "neural network"?',
 'A network of physical computers connected by cables',
 'A computational model inspired by the human brain, consisting of interconnected nodes',
 'A type of database for storing AI outputs',
 'A programming language for AI development',
 'B',
 'Neural networks are machine learning models composed of layers of interconnected nodes (neurons) that learn to recognize patterns in data.',
 'AI Fundamentals'),

('What does "inference" mean in AI?',
 'Training a new model from scratch',
 'Using a trained model to generate predictions or outputs on new data',
 'Evaluating the quality of training data',
 'Compressing a model for mobile devices',
 'B',
 'Inference is the process of running a trained AI model on new inputs to produce outputs — as opposed to training, which is when the model learns.',
 'AI Fundamentals'),

('Which practice helps ensure AI-generated voice data quality?',
 'Recording in noisy environments for diversity',
 'Using clear pronunciation, natural pacing, and following the provided script',
 'Speaking as fast as possible to save time',
 'Using voice changers for variety',
 'B',
 'High-quality voice data requires natural, clear speech that follows instructions. Noise, unnatural pacing, or deviating from scripts reduces data value.',
 'Data Collection'),

('What is "consent" in the context of data collection for AI?',
 'The process of compressing data files',
 'Permission given by individuals for their data to be collected and used',
 'A type of data format used in machine learning',
 'The accuracy score of a trained model',
 'B',
 'Informed consent means that people understand and agree to how their data will be collected, stored, and used before participating in data collection.',
 'AI Safety'),

('What is the difference between supervised and unsupervised learning?',
 'Supervised learning uses GPUs; unsupervised learning uses CPUs',
 'Supervised learning uses labeled data; unsupervised learning finds patterns in unlabeled data',
 'Supervised learning is faster; unsupervised learning is more accurate',
 'Supervised learning requires internet; unsupervised learning works offline',
 'B',
 'Supervised learning trains on labeled examples with known answers. Unsupervised learning discovers hidden patterns in data without predefined labels.',
 'AI Fundamentals'),

('What is "model alignment" in AI?',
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

('What is "zero-shot learning" in AI?',
 'Training a model with no data at all',
 'A model''s ability to perform tasks it was not explicitly trained on',
 'Running a model without any computational resources',
 'Deleting all model weights and starting over',
 'B',
 'Zero-shot learning refers to an AI model''s ability to handle tasks or categories it has never seen during training, by generalizing from related knowledge.',
 'AI Fundamentals'),

('What is the purpose of "data augmentation"?',
 'To delete duplicate entries from a dataset',
 'To artificially expand a training dataset by creating modified versions of existing data',
 'To convert data from one format to another',
 'To speed up the data loading process',
 'B',
 'Data augmentation creates new training examples by applying transformations (flipping, rotating, adding noise) to existing data, improving model robustness.',
 'Data Collection'),

('What does "ethical AI" refer to?',
 'AI systems that can make moral decisions autonomously',
 'Developing and deploying AI in ways that are fair, transparent, and beneficial to society',
 'AI that only performs tasks approved by governments',
 'AI systems that never make mistakes',
 'B',
 'Ethical AI encompasses principles like fairness, accountability, transparency, and privacy to ensure AI systems benefit people without causing harm.',
 'AI Safety'),

('What is "natural language processing" (NLP)?',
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

('What is "federated learning"?',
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

('What does "context window" mean in language models?',
 'The graphical interface of an AI application',
 'The maximum amount of text a model can process at once',
 'The time limit for generating a response',
 'The number of users that can access a model simultaneously',
 'B',
 'The context window is the maximum number of tokens (text units) a language model can consider at once when generating a response.',
 'AI Fundamentals')

ON CONFLICT DO NOTHING;

-- ============================================
-- 3. CREATE FUNCTION: Auto-assign daily question
-- Picks a question from the bank that hasn't been
-- used recently, assigns it to today's date.
-- ============================================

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

    -- Pick a question from the bank not used in the last 30 days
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

    -- Fallback: if all questions used recently, pick any random one
    IF v_question_id IS NULL THEN
        SELECT id INTO v_question_id
        FROM question_bank
        WHERE is_active = TRUE
        ORDER BY RANDOM()
        LIMIT 1;
    END IF;

    -- Insert today's question from the bank
    IF v_question_id IS NOT NULL THEN
        INSERT INTO datahub_questions (
            question_date, question_text, option_a, option_b,
            option_c, option_d, correct_answer, explanation,
            is_active, question_bank_id
        )
        SELECT
            v_today, question_text, option_a, option_b,
            option_c, option_d, correct_answer, explanation,
            TRUE, id
        FROM question_bank
        WHERE id = v_question_id;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 4. ADD question_bank_id COLUMN to datahub_questions
--    (tracks which bank entry was used each day)
-- ============================================

ALTER TABLE datahub_questions
ADD COLUMN IF NOT EXISTS question_bank_id INTEGER REFERENCES question_bank(id);

-- ============================================
-- 5. ASSIGN TODAY'S QUESTION IMMEDIATELY
-- ============================================

SELECT assign_daily_question();

-- ============================================
-- MIGRATION COMPLETE
-- ============================================

DO $$
BEGIN
    RAISE NOTICE 'Migration 002_question_bank.sql completed successfully';
    RAISE NOTICE 'Question bank seeded with % questions', (SELECT COUNT(*) FROM question_bank);
    RAISE NOTICE 'Today question assigned: %', (SELECT COUNT(*) FROM datahub_questions WHERE question_date = CURRENT_DATE AND is_active = TRUE);
END $$;
