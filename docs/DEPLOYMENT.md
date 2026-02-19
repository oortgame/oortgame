# Deployment Guide

## 🚀 Production Deployment

This guide covers deploying the Telegram Micro Tasks Bot to production.

---

## 📋 **Pre-Deployment Checklist**

- [ ] All tests passed (see `TESTING_GUIDE.md`)
- [ ] No critical bugs
- [ ] Sample data for next 7 days prepared
- [ ] Admin team trained
- [ ] Backup strategy defined
- [ ] Monitoring plan ready

---

## 🖥️ **Deployment Options**

### **Option 1: AWS EC2 (Recommended)**
- Full control
- Scalable
- Cost-effective for MVP

### **Option 2: Heroku**
- Easy deployment
- Built-in PostgreSQL
- Good for quick start

### **Option 3: DigitalOcean Droplet**
- Simple setup
- Predictable pricing
- Good performance

### **Option 4: VPS (Any Provider)**
- Flexible
- Cost-effective
- Full control

---

## 🔧 **Option 1: AWS EC2 Deployment**

### **Step 1: Create EC2 Instance**

1. **Launch Instance:**
   - AMI: Ubuntu Server 22.04 LTS
   - Instance Type: t2.micro (free tier) or t2.small
   - Storage: 20GB SSD
   - Security Group: Allow SSH (22), HTTP (80), HTTPS (443)

2. **Connect to Instance:**
```bash
ssh -i your-key.pem ubuntu@your-ec2-ip
```

### **Step 2: Install Dependencies**

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Install PostgreSQL
sudo apt install -y postgresql postgresql-contrib

# Install PM2 (process manager)
sudo npm install -g pm2
```

### **Step 3: Set Up PostgreSQL**

```bash
# Switch to postgres user
sudo -u postgres psql

# Create database and user
CREATE DATABASE telegram_tasks_db;
CREATE USER botuser WITH ENCRYPTED PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE telegram_tasks_db TO botuser;
\q
```

### **Step 4: Deploy Application**

```bash
# Create app directory
mkdir -p /home/ubuntu/telegram-bot
cd /home/ubuntu/telegram-bot

# Clone or upload your code
# Option A: Git
git clone your-repo-url .

# Option B: SCP from local
# From your local machine:
# scp -i your-key.pem -r telegram-bot/* ubuntu@your-ec2-ip:/home/ubuntu/telegram-bot/

# Install dependencies
npm install

# Build TypeScript
npm run build
```

### **Step 5: Configure Environment**

```bash
# Create .env file
nano .env
```

Add production values:
```env
NODE_ENV=production
TELEGRAM_BOT_TOKEN=your_production_token
BOT_ADMIN_IDS=your_telegram_id

DB_HOST=localhost
DB_PORT=5432
DB_NAME=telegram_tasks_db
DB_USER=botuser
DB_PASSWORD=your_secure_password

AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_aws_key
AWS_SECRET_ACCESS_KEY=your_aws_secret
S3_BUCKET_NAME=your-production-bucket

JWT_SECRET=your_production_jwt_secret
```

### **Step 6: Initialize Database**

```bash
# Run the app once to initialize tables
npm start

# Stop it (Ctrl+C)

# Add sample data
psql -U botuser -d telegram_tasks_db -f sample-data.sql
```

### **Step 7: Start with PM2**

```bash
# Start application
pm2 start dist/index.js --name telegram-bot

# Save PM2 configuration
pm2 save

# Set up PM2 to start on boot
pm2 startup
# Follow the instructions provided

# Check status
pm2 status

# View logs
pm2 logs telegram-bot
```

### **Step 8: Configure Monitoring**

```bash
# Monitor with PM2
pm2 monit

# Set up log rotation
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

---

## 🔧 **Option 2: Heroku Deployment**

### **Step 1: Prepare Application**

Create `Procfile`:
```
worker: npm start
```

Create `package.json` scripts:
```json
{
  "scripts": {
    "start": "node dist/index.js",
    "build": "tsc",
    "heroku-postbuild": "npm run build"
  }
}
```

### **Step 2: Deploy to Heroku**

```bash
# Install Heroku CLI
# https://devcenter.heroku.com/articles/heroku-cli

# Login
heroku login

# Create app
heroku create your-bot-name

# Add PostgreSQL
heroku addons:create heroku-postgresql:mini

# Set environment variables
heroku config:set TELEGRAM_BOT_TOKEN=your_token
heroku config:set BOT_ADMIN_IDS=your_id
heroku config:set AWS_ACCESS_KEY_ID=your_key
heroku config:set AWS_SECRET_ACCESS_KEY=your_secret
heroku config:set S3_BUCKET_NAME=your_bucket
heroku config:set JWT_SECRET=your_secret
heroku config:set NODE_ENV=production

# Deploy
git push heroku main

# Scale worker
heroku ps:scale worker=1

# View logs
heroku logs --tail
```

---

## 🔧 **Option 3: DigitalOcean Deployment**

Similar to AWS EC2, but:

1. Create Droplet (Ubuntu 22.04)
2. Follow same steps as EC2
3. Configure firewall with `ufw`:

```bash
sudo ufw allow ssh
sudo ufw allow 80
sudo ufw allow 443
sudo ufw enable
```

---

## 📊 **Post-Deployment**

### **1. Verify Deployment**

```bash
# Check if bot is running
pm2 status

# Test bot
# Send /start to your bot on Telegram

# Check logs
pm2 logs telegram-bot --lines 50
```

### **2. Set Up Monitoring**

**Option A: PM2 Plus (Recommended)**
```bash
pm2 link your_secret_key your_public_key
```

**Option B: Custom Monitoring**
- Set up CloudWatch (AWS)
- Configure alerts for errors
- Monitor disk space
- Monitor memory usage

### **3. Configure Backups**

**Database Backup Script:**
```bash
#!/bin/bash
# backup.sh

BACKUP_DIR="/home/ubuntu/backups"
DATE=$(date +%Y%m%d_%H%M%S)
FILENAME="telegram_tasks_db_$DATE.sql"

mkdir -p $BACKUP_DIR

pg_dump -U botuser telegram_tasks_db > $BACKUP_DIR/$FILENAME

# Keep only last 7 days
find $BACKUP_DIR -name "*.sql" -mtime +7 -delete

echo "Backup completed: $FILENAME"
```

**Set up cron job:**
```bash
crontab -e

# Add daily backup at 2 AM
0 2 * * * /home/ubuntu/backup.sh
```

### **4. Set Up SSL (Optional but Recommended)**

If you want a web admin panel later:

```bash
# Install Certbot
sudo apt install certbot

# Get certificate
sudo certbot certonly --standalone -d yourdomain.com
```

---

## 🔄 **Updating the Bot**

### **Update Process:**

```bash
# SSH to server
ssh ubuntu@your-server

# Navigate to app directory
cd /home/ubuntu/telegram-bot

# Pull latest code
git pull

# Install new dependencies
npm install

# Build
npm run build

# Restart bot
pm2 restart telegram-bot

# Check logs
pm2 logs telegram-bot
```

---

## 🐛 **Troubleshooting**

### **Bot Not Starting:**

```bash
# Check PM2 logs
pm2 logs telegram-bot --err

# Check environment variables
cat .env

# Test database connection
psql -U botuser -d telegram_tasks_db -c "SELECT 1;"

# Check if port is in use
sudo netstat -tulpn | grep node
```

### **Database Connection Issues:**

```bash
# Check PostgreSQL status
sudo systemctl status postgresql

# Restart PostgreSQL
sudo systemctl restart postgresql

# Check PostgreSQL logs
sudo tail -f /var/log/postgresql/postgresql-*.log
```

### **S3 Upload Failures:**

```bash
# Test AWS credentials
aws s3 ls s3://your-bucket-name

# Check IAM permissions
# Ensure user has s3:PutObject permission
```

---

## 📈 **Scaling**

### **When to Scale:**

- More than 1000 active users
- More than 100 submissions per hour
- Database queries slow
- High memory usage

### **Scaling Options:**

1. **Vertical Scaling:**
   - Upgrade EC2 instance type
   - Increase database resources

2. **Horizontal Scaling:**
   - Multiple bot instances (requires session management)
   - Read replicas for database
   - CDN for S3 files

3. **Database Optimization:**
   - Add indexes
   - Optimize queries
   - Connection pooling

---

## 🔒 **Security Checklist**

- [ ] Environment variables not in code
- [ ] Database password is strong
- [ ] SSH key-based authentication only
- [ ] Firewall configured
- [ ] Regular security updates
- [ ] S3 bucket not public
- [ ] Admin IDs verified
- [ ] SSL certificate (if web panel)
- [ ] Regular backups
- [ ] Monitoring enabled

---

## 📞 **Support & Maintenance**

### **Daily Tasks:**
- Check PM2 status
- Review error logs
- Monitor disk space

### **Weekly Tasks:**
- Review system stats
- Check backup integrity
- Update dependencies (if needed)

### **Monthly Tasks:**
- Security updates
- Performance review
- Cost optimization

---

## ✅ **Deployment Complete!**

Your bot is now running in production. Monitor it closely for the first 24-48 hours.

**Next Steps:**
1. Announce to users
2. Monitor submissions
3. Process approvals promptly
4. Collect feedback
5. Plan improvements

Good luck! 🚀
