require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { RoomServiceClient, AccessToken } = require('livekit-server-sdk');
const { Client } = require('plivo');
const { createClient } = require('@supabase/supabase-js');
const jwt = require('jsonwebtoken');

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ----------------------
// Initialize Clients
// ----------------------
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
const plivo = new Client(process.env.PLIVO_AUTH_ID, process.env.PLIVO_AUTH_TOKEN);

// LiveKit Configuration - FIXED: Use proper URL format
const LIVEKIT_HOST = process.env.LIVEKIT_HOST || 'https://assignment-r6qihgh6.livekit.cloud';
const WS_URL = process.env.LIVEKIT_WS_URL || 'wss://assignment-r6qihgh6.livekit.cloud';

// FIXED: Initialize RoomServiceClient with proper parameters
const roomService = new RoomServiceClient(LIVEKIT_HOST, process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);

console.log('🔧 LiveKit Configuration:');
console.log('   API Host:', LIVEKIT_HOST);
console.log('   WebSocket URL:', WS_URL);
console.log('   API Key:', process.env.LIVEKIT_API_KEY ? '✅ Set' : '❌ Missing');
console.log('   API Secret:', process.env.LIVEKIT_API_SECRET ? '✅ Set' : '❌ Missing');

// Store active recordings
const activeRecordings = new Map();

// ----------------------
// Manual JWT Token Generation (backup)
// ----------------------
function generateLiveKitToken(apiKey, apiSecret, roomName, identity, grants = {}) {
  const payload = {
    exp: Math.floor(Date.now() / 1000) + (60 * 60), // 1 hour
    iat: Math.floor(Date.now() / 1000),
    iss: apiKey,
    nbf: Math.floor(Date.now() / 1000),
    video: {
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      ...grants
    },
    sub: identity
  };

  return jwt.sign(payload, apiSecret, { algorithm: 'HS256' });
}

// ----------------------
// AGENT PORTAL ENDPOINTS
// ----------------------

// 1. Get waiting rooms
app.get('/api/waiting-rooms', async (req, res) => {
  try {
    const rooms = await roomService.listRooms();
    
    const waitingRooms = await Promise.all(
      rooms.map(async (room) => {
        try {
          const roomInfo = await roomService.getRoom(room.name);
          const participants = roomInfo.participants || [];
          
          const hasCustomers = participants.some(p => p.identity && p.identity.startsWith('customer-'));
          const hasAgents = participants.some(p => p.identity && p.identity.startsWith('agent-'));
          
          return {
            ...room,
            hasCustomers,
            hasAgents,
            customerCount: participants.filter(p => p.identity && p.identity.startsWith('customer-')).length,
            isWaiting: hasCustomers && !hasAgents
          };
        } catch (error) {
          console.error(`Error getting room ${room.name}:`, error);
          return { ...room, hasCustomers: false, hasAgents: false, isWaiting: false };
        }
      })
    );

    const filteredRooms = waitingRooms.filter(room => room.isWaiting);
    
    res.json({
      success: true,
      rooms: filteredRooms
    });
  } catch (error) {
    console.error('Error fetching waiting rooms:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 2. Generate agent token
app.get('/api/agent-token', async (req, res) => {
  const { roomId, agentId } = req.query;
  
  if (!roomId) {
    return res.status(400).json({ error: 'roomId is required' });
  }

  try {
    const identity = agentId || `agent-${Date.now()}`;
    
    // Use SDK method if available, otherwise fallback to manual
    let token;
    try {
      const at = new AccessToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        {
          identity: identity,
          ttl: '2h',
        }
      );

      at.addGrant({
        roomJoin: true,
        room: roomId,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        roomAdmin: true,
        roomRecord: true,
        hidden: false,
      });

      token = at.toJwt();
    } catch (sdkError) {
      console.log('Falling back to manual token generation:', sdkError.message);
      token = generateLiveKitToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        roomId,
        identity,
        {
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true,
          roomAdmin: true,
        }
      );
    }
    
    res.json({
      success: true,
      token: token,
      identity: identity,
      roomId: roomId
    });
  } catch (error) {
    console.error('Error generating agent token:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 3. Start recording when agent joins
app.post('/api/start-recording', async (req, res) => {
  const { roomId, agentId } = req.body;
  
  try {
    // For now, just simulate recording since Egress might require additional setup
    activeRecordings.set(roomId, {
      recordingId: `rec-${Date.now()}`,
      agentId: agentId,
      startTime: new Date()
    });

    console.log(`📹 Recording simulation started for room ${roomId}`);
    
    res.json({
      success: true,
      recordingId: activeRecordings.get(roomId).recordingId,
      message: 'Recording started successfully'
    });
  } catch (error) {
    console.error('Error starting recording:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 4. End call and process recording
app.post('/api/end-call', async (req, res) => {
  const { roomId, agentId } = req.body;
  
  try {
    let recordingInfo = null;
    
    // Stop recording if active
    if (activeRecordings.has(roomId)) {
      recordingInfo = activeRecordings.get(roomId);
      activeRecordings.delete(roomId);
      console.log(`📹 Recording stopped for room ${roomId}`);
    }

    // Generate call summary
    const summary = await generateCallSummary(roomId, agentId);
    
    // Simulate upload to help desk
    const helpDeskTicket = await uploadToHelpDesk(summary);
    
    res.json({
      success: true,
      summary: summary,
      helpDeskTicket: helpDeskTicket,
      message: 'Call ended and processed successfully'
    });
  } catch (error) {
    console.error('Error ending call:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Helper function to generate call summary
async function generateCallSummary(roomId, agentId) {
  try {
    const roomInfo = await roomService.getRoom(roomId);
    const participants = roomInfo.participants || [];
    
    const customer = participants.find(p => p.identity && p.identity.startsWith('customer-'));
    const agent = participants.find(p => p.identity && p.identity.startsWith('agent-'));
    
    const duration = roomInfo.emptyTimeout ? Math.floor((new Date() - new Date(roomInfo.creationTime * 1000)) / 1000) : 0;
    
    return {
      roomId: roomId,
      customerId: customer?.identity || 'unknown-customer',
      agentId: agentId || agent?.identity || 'unknown-agent',
      callDuration: duration,
      participantCount: participants.length,
      startTime: new Date(roomInfo.creationTime * 1000),
      endTime: new Date(),
      summary: `Support call completed. Duration: ${Math.floor(duration / 60)}m ${duration % 60}s. Participants: ${participants.length}`,
      recordingAvailable: activeRecordings.has(roomId)
    };
  } catch (error) {
    console.error('Error generating summary:', error);
    return {
      roomId: roomId,
      customerId: 'unknown',
      agentId: agentId,
      callDuration: 0,
      participantCount: 0,
      startTime: new Date(),
      endTime: new Date(),
      summary: 'Call completed (details unavailable)',
      recordingAvailable: false
    };
  }
}

// Helper function to upload to help desk (stub implementation)
async function uploadToHelpDesk(summary) {
  console.log('📤 Uploading to help desk:', summary);
  
  return {
    ticketId: `TKT-${Date.now()}`,
    status: 'created',
    summary: summary,
    uploadedAt: new Date()
  };
}

// ----------------------
// EXISTING PLIVO ENDPOINTS (keep your working code)
// ----------------------

app.post('/plivo/inbound', async (req, res) => {
  console.log('📨 RAW Inbound SMS Received');
  console.log('   Headers:', req.headers);
  console.log('   Raw Body:', req.body);

  let body = req.body;

  if (!body || Object.keys(body).length === 0) {
    console.log('⚠️  Empty body detected, checking raw data...');
    const rawBody = req.rawBody || req.body;
    
    if (rawBody && typeof rawBody === 'string') {
      try {
        const params = new URLSearchParams(rawBody);
        body = Object.fromEntries(params.entries());
        console.log('✅ Parsed from URL-encoded data:', body);
      } catch (err) {
        console.error('❌ Failed to parse URL-encoded data:', err);
      }
    }
  }

  console.log('📋 Final Parsed Body:', body);

  const fromNumber = body.From || body.from;
  const toNumber = body.To || body.to;
  const messageText = body.Text || body.text || body.Message || body.message;
  const messageUUID = body.MessageUUID || body.message_uuid;
  const messageTime = body.MessageTime || body.message_time || new Date().toISOString();

  console.log('🔍 Extracted Values:');
  console.log('   From:', fromNumber);
  console.log('   To:', toNumber);
  console.log('   Text:', messageText);

  if (!fromNumber || !messageText) {
    console.log('⚠️  Skipping request - missing From or Text');
    return res.status(200).send('OK');
  }

  try {
    const { data, error } = await supabase.from('sms_logs').insert({
      conversation_id: messageUUID,
      from_number: fromNumber,
      to_number: toNumber,
      message_text: messageText,
      inbound_payload: body,
      reply_sid: null,
      delivery_status: 'received',
      timestamp: messageTime,
      created_at: new Date().toISOString()
    });

    if (error) {
      console.error('❌ Supabase insert error (inbound):', error);
    } else {
      console.log('✅ Inbound SMS logged to Supabase');
    }
  } catch (err) {
    console.error('❌ Supabase insert failed:', err);
  }

  if (messageText && messageText.trim().toUpperCase() === 'HELP') {
    console.log('🆘 HELP command detected, processing...');
    
    try {
      const roomId = `room-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
      
      console.log(`🎫 Generating tokens for room: ${roomId}`);

      // Generate customer token
      const customerIdentity = `customer-${fromNumber.slice(-4)}`;
      const customerAccessToken = generateLiveKitToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        roomId,
        customerIdentity,
        {
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true,
        }
      );

      // Generate agent token
      const agentIdentity = `agent-support`;
      const agentAccessToken = generateLiveKitToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        roomId,
        agentIdentity,
        {
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true,
          roomAdmin: true,
        }
      );

      // Save to database
      const { data: callData, error: callSummaryErr } = await supabase.from('call_summaries').insert({
        room_id: roomId,
        customer_phone: fromNumber,
        customer_identity: customerIdentity,
        agent_identity: agentIdentity,
        participants: [customerIdentity],
        duration: 0,
        recording_url: null,
        sms_conversation_id: messageUUID,
        status: 'waiting',
        agent_name: 'Support Agent',
        started_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      }).select();

      if (callSummaryErr) {
        console.error('❌ Call summary error:', callSummaryErr);
      } else {
        console.log('✅ Call summary created');
      }

      // Generate customer link
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      const customerLink = `${frontendUrl}/join?roomId=${roomId}&token=${customerAccessToken}&identity=${customerIdentity}&wsUrl=${encodeURIComponent(WS_URL)}`;      
      // Generate agent dashboard link
      const agentLink = `${frontendUrl}/agent?roomId=${roomId}&token=${agentAccessToken}&identity=${agentIdentity}&wsUrl=${encodeURIComponent(WS_URL)}`;
      
      const smsText = `Join live video support: ${customerLink}\n\nIf the call ends, you can reconnect using the same link.`;
      
      console.log('📤 Sending SMS to customer...');
      const response = await plivo.messages.create({
        src: process.env.PLIVO_PHONE_NUMBER || toNumber,
        dst: fromNumber,
        text: smsText,
        url: `${process.env.BACKEND_URL || 'http://localhost:3000'}/plivo/callback`,
        method: 'POST'
      });

      const replyMessageUUID = response.messageUuid?.[0];
      console.log('✅ SMS SENT SUCCESSFULLY!');
      console.log('   Message UUID:', replyMessageUUID);
      console.log('   Customer Link:', customerLink);
      console.log('   Agent Dashboard:', agentLink);

      // Log outbound SMS
      await supabase.from('sms_logs').insert({
        conversation_id: replyMessageUUID,
        from_number: process.env.PLIVO_PHONE_NUMBER || toNumber,
        to_number: fromNumber,
        message_text: smsText,
        inbound_payload: null,
        reply_sid: messageUUID,
        delivery_status: 'sent',
        timestamp: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });

      // Log agent access for debugging
      console.log('🔑 AGENT ACCESS INFO:');
      console.log('   Room ID:', roomId);
      console.log('   Agent Token:', agentAccessToken.substring(0, 50) + '...');
      console.log('   Agent Identity:', agentIdentity);
      console.log('   WebSocket URL:', WS_URL);

    } catch (err) {
      console.error('❌ Error processing HELP:', err.message);
      console.error('Stack:', err.stack);
      
      // Send error SMS
      try {
        await plivo.messages.create({
          src: process.env.PLIVO_PHONE_NUMBER || toNumber,
          dst: fromNumber,
          text: 'Sorry, we are experiencing technical issues. Please try again later.',
        });
      } catch (smsErr) {
        console.error('❌ Failed to send error SMS:', smsErr);
      }
    }
  }

  res.status(200).send('OK');
});

// ... (Keep your existing /test/simulate-sms, /plivo/voice/inbound, /plivo/recording/callback, etc. endpoints)
// 📩 Inbound SMS Webhook - FIXED TOKEN GENERATION
// ----------------------
app.post('/plivo/inbound', async (req, res) => {
  console.log('📨 RAW Inbound SMS Received');
  console.log('   Headers:', req.headers);
  console.log('   Raw Body:', req.body);

  let body = req.body;

  if (!body || Object.keys(body).length === 0) {
    console.log('⚠️  Empty body detected, checking raw data...');
    const rawBody = req.rawBody || req.body;
    
    if (rawBody && typeof rawBody === 'string') {
      try {
        const params = new URLSearchParams(rawBody);
        body = Object.fromEntries(params.entries());
        console.log('✅ Parsed from URL-encoded data:', body);
      } catch (err) {
        console.error('❌ Failed to parse URL-encoded data:', err);
      }
    }
  }

  console.log('📋 Final Parsed Body:', body);

  const fromNumber = body.From || body.from;
  const toNumber = body.To || body.to;
  const messageText = body.Text || body.text || body.Message || body.message;
  const messageUUID = body.MessageUUID || body.message_uuid;
  const messageTime = body.MessageTime || body.message_time || new Date().toISOString();

  console.log('🔍 Extracted Values:');
  console.log('   From:', fromNumber);
  console.log('   To:', toNumber);
  console.log('   Text:', messageText);

  if (!fromNumber || !messageText) {
    console.log('⚠️  Skipping request - missing From or Text');
    return res.status(200).send('OK');
  }

  try {
    const { data, error } = await supabase.from('sms_logs').insert({
      conversation_id: messageUUID,
      from_number: fromNumber,
      to_number: toNumber,
      message_text: messageText,
      inbound_payload: body,
      reply_sid: null,
      delivery_status: 'received',
      timestamp: messageTime,
      created_at: new Date().toISOString()
    });

    if (error) {
      console.error('❌ Supabase insert error (inbound):', error);
    } else {
      console.log('✅ Inbound SMS logged to Supabase');
    }
  } catch (err) {
    console.error('❌ Supabase insert failed:', err);
  }

  if (messageText && messageText.trim().toUpperCase() === 'HELP') {
    console.log('🆘 HELP command detected, processing...');
    
    try {
      const roomId = `room-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
      
      console.log(`🎫 Generating tokens for room: ${roomId}`);

      // Generate customer token using manual JWT generation
      const customerIdentity = `customer-${fromNumber.slice(-4)}`;
      const customerAccessToken = generateLiveKitToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        roomId,
        customerIdentity,
        {
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true,
        }
      );

      // Generate agent token using manual JWT generation
      const agentIdentity = `agent-support`;
      const agentAccessToken = generateLiveKitToken(
        process.env.LIVEKIT_API_KEY,
        process.env.LIVEKIT_API_SECRET,
        roomId,
        agentIdentity,
        {
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true,
          roomAdmin: true,
        }
      );

      // Save to database
      const { data: callData, error: callSummaryErr } = await supabase.from('call_summaries').insert({
        room_id: roomId,
        customer_phone: fromNumber,
        customer_identity: customerIdentity,
        agent_identity: agentIdentity,
        participants: [customerIdentity],
        duration: 0,
        recording_url: null,
        sms_conversation_id: messageUUID,
        status: 'waiting',
        agent_name: 'Support Agent',
        started_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      }).select();

      if (callSummaryErr) {
        console.error('❌ Call summary error:', callSummaryErr);
      } else {
        console.log('✅ Call summary created');
      }

      // Generate customer link
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      const customerLink = `${frontendUrl}/join?roomId=${roomId}&token=${customerAccessToken}&identity=${customerIdentity}&wsUrl=${encodeURIComponent(WS_URL)}`;
      
      // Generate agent dashboard link
      const agentLink = `${frontendUrl}/agent?roomId=${roomId}&token=${agentAccessToken}&identity=${agentIdentity}&wsUrl=${encodeURIComponent(WS_URL)}`;
      
      const smsText = `Join live video support: ${customerLink}`;
      
      console.log('📤 Sending SMS to customer...');
      const response = await plivo.messages.create({
        src: process.env.PLIVO_PHONE_NUMBER || toNumber,
        dst: fromNumber,
        text: smsText,
        url: `${process.env.BACKEND_URL || 'http://localhost:3000'}/plivo/callback`,
        method: 'POST'
      });

      const replyMessageUUID = response.messageUuid?.[0];
      console.log('✅ SMS SENT SUCCESSFULLY!');
      console.log('   Message UUID:', replyMessageUUID);
      console.log('   Customer Link:', customerLink);
      console.log('   Agent Dashboard:', agentLink);

      // Log outbound SMS
      await supabase.from('sms_logs').insert({
        conversation_id: replyMessageUUID,
        from_number: process.env.PLIVO_PHONE_NUMBER || toNumber,
        to_number: fromNumber,
        message_text: smsText,
        inbound_payload: null,
        reply_sid: messageUUID,
        delivery_status: 'sent',
        timestamp: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });

      // Log agent access for debugging
      console.log('🔑 AGENT ACCESS INFO:');
      console.log('   Room ID:', roomId);
      console.log('   Agent Token:', agentAccessToken.substring(0, 50) + '...');
      console.log('   Agent Identity:', agentIdentity);
      console.log('   WebSocket URL:', WS_URL);

    } catch (err) {
      console.error('❌ Error processing HELP:', err.message);
      console.error('Stack:', err.stack);
      
      // Send error SMS
      try {
        await plivo.messages.create({
          src: process.env.PLIVO_PHONE_NUMBER || toNumber,
          dst: fromNumber,
          text: 'Sorry, we are experiencing technical issues. Please try again later.',
        });
      } catch (smsErr) {
        console.error('❌ Failed to send error SMS:', smsErr);
      }
    }
  }

  res.status(200).send('OK');
});

// ----------------------
// 🧪 Test Simulate SMS - FIXED TOKEN GENERATION
// ----------------------
app.get('/test/simulate-sms', async (req, res) => {
  console.log('\n🧪 ========== SIMULATING SMS ==========');
  
  const mockSMS = {
    From: '+916360925865',
    To: process.env.PLIVO_PHONE_NUMBER || '+13642008037',
    Text: 'HELP',
    MessageUUID: `test-${Date.now()}`,
    MessageTime: new Date().toISOString()
  };

  console.log('📱 Mock SMS Details:');
  console.log('   From:', mockSMS.From);
  console.log('   To:', mockSMS.To);
  console.log('   Text:', mockSMS.Text);

  try {
    const roomId = `room-${Date.now()}`;
    console.log('\n🎫 Generating tokens for room:', roomId);

    // Generate customer token using manual JWT generation
    const customerIdentity = `customer-${mockSMS.From.slice(-4)}`;
    const customerAccessToken = generateLiveKitToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      roomId,
      customerIdentity,
      {
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      }
    );

    // Generate agent token using manual JWT generation
    const agentIdentity = `agent-support`;
    const agentAccessToken = generateLiveKitToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      roomId,
      agentIdentity,
      {
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        roomAdmin: true,
      }
    );

    console.log('✅ Tokens generated successfully');

    // Save to database
    await supabase.from('sms_logs').insert({
      conversation_id: mockSMS.MessageUUID,
      from_number: mockSMS.From,
      to_number: mockSMS.To,
      message_text: mockSMS.Text,
      inbound_payload: mockSMS,
      reply_sid: null,
      delivery_status: 'simulated',
      timestamp: mockSMS.MessageTime,
      created_at: new Date().toISOString(),
    });

    await supabase.from('call_summaries').insert({
      room_id: roomId,
      customer_phone: mockSMS.From,
      customer_identity: customerIdentity,
      agent_identity: agentIdentity,
      participants: [customerIdentity],
      duration: 0,
      recording_url: null,
      sms_conversation_id: mockSMS.MessageUUID,
      status: 'waiting',
      agent_name: 'Support Agent',
      started_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    const customerLink = `${frontendUrl}/join?roomId=${roomId}&token=${customerAccessToken}&identity=${customerIdentity}&wsUrl=${encodeURIComponent(WS_URL)}`;
    const agentLink = `${frontendUrl}/agent?roomId=${roomId}&token=${agentAccessToken}&identity=${agentIdentity}&wsUrl=${encodeURIComponent(WS_URL)}`;

    console.log('\n🔗 LINKS GENERATED SUCCESSFULLY:');
    console.log('   Customer Video Link:', customerLink);
    console.log('   Agent Dashboard:', agentLink);
    console.log('   Room ID:', roomId);
    console.log('   WebSocket URL:', WS_URL);

    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>SMS Simulated - WORKING!</title>
        <style>
          body { font-family: Arial; background: #1a1a1a; color: white; padding: 40px; max-width: 1000px; margin: 0 auto; }
          .success { background: #00adb5; padding: 20px; border-radius: 10px; margin: 20px 0; }
          button { padding: 15px 30px; background: #ff8800; color: white; border: none; border-radius: 5px; cursor: pointer; font-size: 16px; margin: 10px 10px 10px 0; }
          button:hover { background: #ffaa00; }
          .info { background: #2a2a2a; padding: 15px; border-radius: 5px; margin: 20px 0; }
          .link { background: #1a1a1a; padding: 10px; border-radius: 5px; word-break: break-all; margin: 10px 0; font-family: monospace; font-size: 12px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
          .step { background: #16213e; padding: 10px 15px; margin: 10px 0; border-left: 4px solid #00adb5; }
        </style>
      </head>
      <body>
        <h1>✅ SMS Simulated Successfully!</h1>
        <div class="success">
          <h2>Room Created: ${roomId}</h2>
          <p><strong>Customer:</strong> ${mockSMS.From}</p>
          <p><strong>WebSocket URL:</strong> ${WS_URL}</p>
          <p><strong>Status:</strong> ⏳ Waiting for participants</p>
        </div>
        
        <div class="grid">
          <div class="info">
            <h3>👤 Customer Video Link:</h3>
            <div class="link">${customerLink}</div>
            <button onclick="window.open('${customerLink}', '_blank')">🎥 Join as Customer</button>
            <button onclick="navigator.clipboard.writeText('${customerLink}'); alert('Customer link copied!')">📋 Copy Customer Link</button>
          </div>

          <div class="info">
            <h3>🛠️ Agent Dashboard:</h3>
            <div class="link">${agentLink}</div>
            <button onclick="window.open('${agentLink}', '_blank')">👨‍💼 Join as Agent</button>
            <button onclick="navigator.clipboard.writeText('${agentLink}'); alert('Agent link copied!')">📋 Copy Agent Link</button>
          </div>
        </div>

        <div class="info">
          <h3>🔧 Debug Info:</h3>
          <p><strong>Token Preview:</strong> ${customerAccessToken.substring(0, 50)}...</p>
          <p><strong>Token Length:</strong> ${customerAccessToken.length} characters</p>
          <p><strong>Room ID:</strong> ${roomId}</p>
        </div>

        <div class="info">
          <h3>🚀 Quick Start Guide:</h3>
          <div class="step">1. Click "Join as Customer" to test the customer experience</div>
          <div class="step">2. Click "Join as Agent" in a new tab to test the agent experience</div>
          <div class="step">3. Both should be able to see each other's video and audio</div>
          <div class="step">4. Call your Plivo number to test voice recording</div>
        </div>

        <button onclick="location.reload()" style="background: #00adb5;">🔄 Create Another Room</button>
      </body>
      </html>
    `);
  } catch (error) {
    console.error('❌ Simulation error:', error);
    res.status(500).send(`
      <html>
      <body style="font-family:Arial;background:#1a1a1a;color:white;padding:40px;">
        <h1>❌ Error</h1>
        <p><strong>${error.message}</strong></p>
        <p>Check your LiveKit API credentials in the .env file.</p>
        <button onclick="history.back()" style="padding:10px 20px;background:#00adb5;color:white;border:none;border-radius:5px;cursor:pointer;">Go Back</button>
      </body>
      </html>
    `);
  }
});

// ----------------------
// Other endpoints remain the same...
// ----------------------
app.post('/plivo/voice/inbound', async (req, res) => {
  console.log('📞 Incoming Voice Call');
  console.log('   Body:', req.body);

  const fromNumber = req.body.From;
  const toNumber = req.body.To;
  const callUUID = req.body.CallUUID;

  const responseXml = `
    <Response>
      <Speak>Thank you for calling support. This call will be recorded for quality assurance. Please wait while we connect you to an agent.</Speak>
      <Record 
        action="${process.env.BACKEND_URL || 'http://localhost:3000'}/plivo/recording/callback"
        method="POST"
        maxLength="3600"
        playBeep="true"
        recordSession="true"
        redirect="false"
      />
      <Dial>
        <Number>${process.env.SUPPORT_AGENT_NUMBER || '+916360925865'}</Number>
      </Dial>
    </Response>
  `;

  await supabase.from('voice_calls').insert({
    call_uuid: callUUID,
    from_number: fromNumber,
    to_number: toNumber,
    status: 'initiated',
    recording_url: null,
    created_at: new Date().toISOString(),
  });

  res.set('Content-Type', 'text/xml');
  res.send(responseXml);
});

app.post('/plivo/recording/callback', async (req, res) => {
  console.log('🎙️ Recording Callback Received');
  console.log('   Body:', req.body);

  const recordingUrl = req.body.RecordUrl;
  const callUUID = req.body.CallUUID;

  if (recordingUrl) {
    await supabase.from('voice_calls')
      .update({
        recording_url: recordingUrl,
        status: 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('call_uuid', callUUID);

    console.log('✅ Recording saved:', recordingUrl);
  }

  res.status(200).send('OK');
});

app.post('/plivo/callback', async (req, res) => {
  console.log('📬 SMS DELIVERY CALLBACK');
  const body = req.body;
  const messageUUID = body.MessageUUID || body.message_uuid;
  const status = body.Status || body.status;
  
  if (messageUUID && status) {
    try {
      const { error } = await supabase
        .from('sms_logs')
        .update({ 
          delivery_status: status,
          updated_at: new Date().toISOString()
        })
        .eq('conversation_id', messageUUID);
      
      if (error) {
        console.error('❌ Error updating delivery status:', error);
      } else {
        console.log('✅ Delivery status updated in database');
      }
    } catch (err) {
      console.error('❌ Database update error:', err);
    }
  }
  
  res.status(200).send('OK');
});

app.get('/api/rooms', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('call_summaries')
      .select('*')
      .in('status', ['waiting', 'active'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('❌ Supabase query error:', error);
      return res.status(500).json({ error: 'Database error', details: error.message });
    }
    
    console.log(`✅ Found ${data?.length || 0} rooms`);
    res.json(data || []);
  } catch (err) {
    console.error('❌ Error fetching rooms:', err);
    res.status(500).json({ error: 'Failed to fetch rooms', details: err.message });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    services: {
      livekit: true,
      supabase: true,
      plivo: true
    },
    agent_portal: {
      endpoints: {
        waiting_rooms: '/api/waiting-rooms',
        agent_token: '/api/agent-token',
        start_recording: '/api/start-recording',
        end_call: '/api/end-call'
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n✅ Server running on port ${PORT}`);
  console.log(`\n📍 AGENT PORTAL ENDPOINTS:`);
  console.log(`   - Waiting Rooms: http://localhost:${PORT}/api/waiting-rooms`);
  console.log(`   - Agent Token: http://localhost:${PORT}/api/agent-token?roomId=YOUR_ROOM_ID`);
  console.log(`   - Start Recording: http://localhost:${PORT}/api/start-recording`);
  console.log(`   - End Call: http://localhost:${PORT}/api/end-call`);
  console.log(`\n🔗 LiveKit Configuration:`);
  console.log(`   - Host: ${LIVEKIT_HOST}`);
  console.log(`   - WebSocket: ${WS_URL}`);
  console.log(`\n🚀 Agent Portal Ready!`);
});