# Plivo LiveKit Support System

A real-time video support system that integrates **Plivo SMS**, **LiveKit video conferencing**, and **Supabase** for customer support agents to connect with customers via SMS and video calls.

## 🎯 Features

- **SMS-Triggered Video Support**: Customers text "HELP" to receive a video call link
- **Agent Portal**: Support agents can view waiting rooms and join customer calls
- **Call Recording**: Simulated recording of support calls
- **Call Summaries**: Automatic generation of call details and summaries
- **Real-time Communication**: WebRTC-based video/audio via LiveKit
- **Database Integration**: Supabase for storing call logs and SMS history

## 📋 Prerequisites

Before you begin, ensure you have:

- **Node.js** (v16 or higher) - [Download](https://nodejs.org/)
- **npm** or **yarn** - Comes with Node.js
- **Git** - [Download](https://git-scm.com/)
- A **Plivo account** with phone numbers - [Sign up](https://www.plivo.com/)
- A **LiveKit account** with a project - [Sign up](https://livekit.io/)
- A **Supabase account** with a database - [Sign up](https://supabase.com/)

## 🚀 Quick Start

### 1. Clone or Download the Repository

```bash
cd /Users/intern-darshan/Documents/plivo-livekit-support
```

### 2. Install Dependencies

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install

cd ..
```

### 3. Set Up Environment Variables

Create a `.env` file in the `backend` directory:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your credentials:

```env
# ==================
# PLIVO Configuration
# ==================
PLIVO_AUTH_ID=your_plivo_auth_id
PLIVO_AUTH_TOKEN=your_plivo_auth_token
PLIVO_PHONE_NUMBER=+1234567890  # Your Plivo phone number

# ==================
# LiveKit Configuration
# ==================
LIVEKIT_URL=https://p_3352maid3fh.livekit.cloud
LIVEKIT_WS_URL=wss://assignment-r6qihgh6.livekit.cloud
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret

# ==================
# Supabase Configuration
# ==================
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key

# ==================
# Application Configuration
# ==================
BACKEND_URL=http://localhost:3000
FRONTEND_URL=http://localhost:3001
PORT=3000
```

### 4. Set Up Supabase Database Tables

Run these SQL queries in your Supabase SQL Editor:

```sql
-- SMS Logs Table
CREATE TABLE sms_logs (
  id BIGSERIAL PRIMARY KEY,
  conversation_id TEXT,
  from_number TEXT NOT NULL,
  to_number TEXT NOT NULL,
  message_text TEXT NOT NULL,
  inbound_payload JSONB,
  reply_sid TEXT,
  delivery_status TEXT,
  timestamp TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_sms_logs_conversation ON sms_logs(conversation_id);
CREATE INDEX idx_sms_logs_from_number ON sms_logs(from_number);

-- Call Summaries Table
CREATE TABLE call_summaries (
  id BIGSERIAL PRIMARY KEY,
  room_id TEXT UNIQUE NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_identity TEXT NOT NULL,
  agent_identity TEXT NOT NULL,
  participants TEXT[] DEFAULT '{}',
  duration INTEGER DEFAULT 0,
  recording_url TEXT,
  sms_conversation_id TEXT,
  status TEXT DEFAULT 'waiting',
  agent_name TEXT,
  started_at TIMESTAMP DEFAULT NOW(),
  ended_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_call_summaries_room_id ON call_summaries(room_id);
CREATE INDEX idx_call_summaries_customer_phone ON call_summaries(customer_phone);
```

### 5. Get Your Credentials

#### 📱 Plivo
1. Go to [Plivo Dashboard](https://console.plivo.com)
2. Find **Auth ID** and **Auth Token** in Account > API Credentials
3. Add a phone number (or use an existing one)
4. Copy your Plivo phone number (e.g., +1234567890)

#### 🎥 LiveKit
1. Go to [LiveKit Console](https://cloud.livekit.io)
2. Create a new project
3. Copy:
   - **API URL** → `LIVEKIT_URL` (e.g., `https://p_xxxx.livekit.cloud`)
   - **API Key** → `LIVEKIT_API_KEY`
   - **API Secret** → `LIVEKIT_API_SECRET`
   - **WebSocket URL** → `LIVEKIT_WS_URL` (e.g., `wss://xxxx.livekit.cloud`)

#### 🗄️ Supabase
1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your project
3. Go to **Settings > API**
4. Copy:
   - **Project URL** → `SUPABASE_URL`
   - **anon public** key → `SUPABASE_ANON_KEY`

### 6. Start the Backend Server

```bash
cd backend
npm start
# Server runs on http://localhost:3000
```

**Verify it's working:**
```bash
curl http://localhost:3000/health
# Should return: { "status": "ok", ... }
```

### 7. Start the Frontend (Optional)

In a new terminal:

```bash
cd frontend
npm start
# Frontend runs on http://localhost:3001
```

## 🧪 Testing

### Test LiveKit Connection

```bash
curl http://localhost:3000/api/test-livekit-connection
```

**Expected response:**
```json
{
  "success": true,
  "message": "LiveKit connection test PASSED ✅",
  "configuration": {
    "livekitUrl": "https://p_3352maid3fh.livekit.cloud",
    "wsUrl": "wss://assignment-r6qihgh6.livekit.cloud",
    "apiKey": "✅ Set",
    "apiSecret": "✅ Set"
  },
  "roomsCount": 0
}
```

### Test SMS Simulation

```bash
curl http://localhost:3000/test/simulate-sms
```

This will simulate a customer sending "HELP" and generate video call links.

### View Environment Variables

```bash
curl http://localhost:3000/api/debug-env
```

## 📡 API Endpoints

### Agent Portal
- `GET /api/waiting-rooms` - List waiting customer rooms
- `GET /api/agent-token?roomId=xxx&agentId=yyy` - Generate agent join token
- `POST /api/start-recording` - Start recording a call
- `POST /api/end-call` - End call and generate summary

### Plivo Webhooks
- `POST /plivo/inbound` - Receive inbound SMS
- `POST /plivo/callback` - SMS delivery status callback

### Testing
- `GET /health` - Health check
- `GET /api/test` - Backend test
- `GET /api/test-livekit-connection` - Test LiveKit
- `GET /api/verify-livekit` - Verify credentials
- `GET /test/simulate-sms` - Simulate SMS
- `GET /api/debug-env` - Debug environment

## 📁 Project Structure

```
plivo-livekit-support/
├── backend/
│   ├── server.js              # Main Express server
│   ├── package.json           # Dependencies
│   ├── .env                   # Environment variables (DO NOT COMMIT)
│   └── .env.example           # Template for .env
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── join.jsx       # Customer join page
│   │   │   └── agent.jsx      # Agent dashboard
│   │   └── App.jsx
│   ├── package.json
│   └── vite.config.js
├── README.md                  # This file
└── .gitignore                 # Git ignore rules
```

## 🔐 Security Best Practices

⚠️ **NEVER commit your `.env` file!**

1. Add to `.gitignore`:
```
.env
.env.local
.env.*.local
```

2. Use environment variables for all secrets
3. Keep API keys and tokens private
4. Rotate credentials regularly
5. Use Personal Access Tokens (not passwords) for GitHub

## 🆘 Troubleshooting

### "Cannot find module 'express'"
```bash
cd backend
npm install
```

### "EADDRINUSE: address already in use :::3000"
```bash
# Kill process on port 3000
lsof -i :3000
kill -9 <PID>
```

### "LiveKit connection test failed"
1. Check `.env` file has correct URLs
2. Verify API key and secret match your LiveKit project
3. Ensure your LiveKit project is active
4. Test endpoint: `GET /api/debug-env`

### "SMS not received by customer"
1. Verify Plivo phone number is active
2. Check Plivo webhook URL is reachable
3. View logs: `GET /api/test/simulate-sms`
4. Check Plivo console for delivery status

### "Video call won't connect"
1. Check WebSocket URL is correct
2. Verify LiveKit room was created: `GET /api/test-livekit-connection`
3. Check browser console for errors
4. Ensure firewall allows WebSocket connections

## 📚 Additional Resources

- [Plivo Documentation](https://www.plivo.com/docs/)
- [LiveKit Documentation](https://docs.livekit.io/)
- [Supabase Documentation](https://supabase.com/docs)
- [Express.js Guide](https://expressjs.com/)

## 🤝 Contributing

1. Create a feature branch: `git checkout -b feature/your-feature`
2. Commit changes: `git commit -m "Add your feature"`
3. Push to GitHub: `git push origin feature/your-feature`
4. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see LICENSE file for details.

## 🙋 Support

For issues or questions:
1. Check the Troubleshooting section above
2. Review API endpoint logs
3. Contact support via your Plivo/LiveKit account

---

**Last Updated:** November 15, 2025
**Version:** 1.0.0
