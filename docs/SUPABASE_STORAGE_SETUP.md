# 🗄️ Supabase Storage Setup Guide

## ✅ **Why Supabase Instead of AWS S3?**

**Benefits:**
- ✅ **Simpler Setup** - No complex IAM policies or access keys
- ✅ **Cost-Effective** - Generous free tier (1GB storage, 2GB bandwidth)
- ✅ **Built-in CDN** - Fast global delivery
- ✅ **Easy Management** - Beautiful dashboard UI
- ✅ **Automatic Backups** - Built-in
- ✅ **Better DX** - Cleaner API, easier to use

---

## 🚀 **Quick Setup (5 Minutes)**

### **Step 1: Create Supabase Project**

1. Go to [supabase.com](https://supabase.com)
2. Click "Start your project"
3. Sign up with GitHub (recommended) or email
4. Click "New Project"
5. Fill in:
   - **Name:** `telegram-tasks-bot` (or your choice)
   - **Database Password:** Generate a strong password (save it!)
   - **Region:** Choose closest to your users
   - **Pricing Plan:** Free (perfect for MVP)
6. Click "Create new project"
7. Wait 2-3 minutes for provisioning

---

### **Step 2: Create Storage Buckets**

1. In your Supabase dashboard, click **Storage** in the left sidebar
2. Click **"New bucket"**

**Create Video Bucket:**
- **Name:** `videos`
- **Public bucket:** ✅ Check this (so admins can view submissions)
- Click **"Create bucket"**

**Create Voice Bucket:**
- **Name:** `voices`
- **Public bucket:** ✅ Check this
- Click **"Create bucket"**

---

### **Step 3: Configure Bucket Policies**

For each bucket (`videos` and `voices`):

1. Click on the bucket name
2. Click **"Policies"** tab
3. Click **"New Policy"**
4. Select **"For full customization"**
5. Use this policy:

```sql
-- Allow authenticated uploads
CREATE POLICY "Allow authenticated uploads"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'videos'); -- Change to 'voices' for voice bucket

-- Allow public reads (for admin review)
CREATE POLICY "Allow public reads"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'videos'); -- Change to 'voices' for voice bucket

-- Allow service role to delete
CREATE POLICY "Allow service role deletes"
ON storage.objects FOR DELETE
TO service_role
USING (bucket_id = 'videos'); -- Change to 'voices' for voice bucket
```

**Or use the UI:**
- **Policy Name:** "Allow authenticated uploads"
- **Allowed operation:** INSERT
- **Target roles:** authenticated
- Click **"Review"** → **"Save policy"**

Repeat for SELECT (public) and DELETE (service_role).

---

### **Step 4: Get Your Credentials**

1. Click **"Settings"** (gear icon) in the left sidebar
2. Click **"API"** under Project Settings
3. Copy these values:

**You need:**
- ✅ **Project URL** - `https://xxxxx.supabase.co`
- ✅ **anon public** key - Starts with `eyJhbG...`
- ✅ **service_role** key - Starts with `eyJhbG...` (⚠️ Keep secret!)

---

### **Step 5: Update Your .env File**

```bash
# Supabase Storage Configuration
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlvdXItcHJvamVjdC1pZCIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE2MjM4NzE0MDAsImV4cCI6MTk3OTQ0NzQwMH0.your-secret-key
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlvdXItcHJvamVjdC1pZCIsInJvbGUiOiJhbm9uIiwiaWF0IjoxNjIzODcxNDAwLCJleHAiOjE5Nzk0NDc0MDB9.your-anon-key
```

⚠️ **Important:** Use the **service_role** key for the bot (it has full access).

---

### **Step 6: Install Dependencies**

```bash
npm install
```

This will install `@supabase/supabase-js` (already in package.json).

---

### **Step 7: Test the Setup**

Run the bot:
```bash
npm run dev
```

Try uploading a video or voice through the bot. Check your Supabase dashboard:
1. Go to **Storage**
2. Click on **videos** or **voices** bucket
3. You should see uploaded files organized by user ID

---

## 🔧 **Bucket Structure**

Files are organized like this:

```
videos/
  ├── 123/                    # User ID
  │   ├── 123_1234567890_uuid.mp4
  │   └── 123_1234567891_uuid.mp4
  └── 456/
      └── 456_1234567892_uuid.mp4

voices/
  ├── 123/
  │   ├── 123_1234567890_uuid.ogg
  │   └── 123_1234567891_uuid.ogg
  └── 456/
      └── 456_1234567892_uuid.ogg
```

---

## 📊 **Storage Limits (Free Tier)**

- **Storage:** 1 GB
- **Bandwidth:** 2 GB/month
- **File uploads:** Unlimited

**For 1000 users:**
- Average video: ~5 MB
- Average voice: ~500 KB
- Daily uploads: 1 video + 2 voices = ~6 MB per user
- **You can handle ~170 users/day** on free tier

**When to upgrade:**
- Pro Plan ($25/month): 100 GB storage, 200 GB bandwidth
- Perfect for 10,000+ users

---

## 🔒 **Security Best Practices**

1. ✅ **Never commit** `.env` file
2. ✅ **Use service_role key** only in backend (never in frontend)
3. ✅ **Enable RLS policies** on buckets
4. ✅ **Set file size limits** in bucket settings:
   - Videos: 50 MB max
   - Voices: 10 MB max
5. ✅ **Enable CORS** if needed (Settings → API → CORS)

---

## 🛠️ **Troubleshooting**

### **Error: "Failed to upload video"**

**Check:**
1. Bucket exists and is named correctly (`videos`, `voices`)
2. Bucket is public or has correct RLS policies
3. Service role key is correct in `.env`
4. File size is within limits

### **Error: "Cannot find module '@supabase/supabase-js'"**

**Fix:**
```bash
npm install @supabase/supabase-js
```

### **Files upload but can't be viewed**

**Fix:**
1. Make buckets public, OR
2. Use signed URLs (already implemented in `getSignedUrl()`)

### **Storage quota exceeded**

**Solutions:**
1. Delete old submissions after admin review
2. Upgrade to Pro plan
3. Implement automatic cleanup (delete files >30 days old)

---

## 📈 **Monitoring Usage**

1. Go to Supabase Dashboard
2. Click **"Settings"** → **"Usage"**
3. Monitor:
   - Storage used
   - Bandwidth used
   - API requests

Set up alerts when approaching limits.

---

## 🚀 **Migration from AWS S3 (If Needed)**

If you already have files in S3:

1. Download all files from S3
2. Upload to Supabase using the dashboard or API
3. Update database `file_url` and `file_key` columns
4. Test thoroughly before switching

**Or use our migration script** (coming soon).

---

## ✅ **Setup Complete!**

Your Supabase storage is now ready! The bot will automatically:
- ✅ Upload videos to `videos` bucket
- ✅ Upload voices to `voices` bucket
- ✅ Generate public URLs for admin review
- ✅ Organize files by user ID

**Next steps:**
1. Test video upload
2. Test voice upload
3. Verify files appear in Supabase dashboard
4. Check public URLs work

---

## 📚 **Additional Resources**

- [Supabase Storage Docs](https://supabase.com/docs/guides/storage)
- [Storage Policies Guide](https://supabase.com/docs/guides/storage/security/access-control)
- [File Upload Best Practices](https://supabase.com/docs/guides/storage/uploads)

---

**🎉 You're all set! Supabase storage is simpler, cheaper, and easier to manage than AWS S3.**
