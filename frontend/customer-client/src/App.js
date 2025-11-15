import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { LiveKitRoom, VideoConference } from '@livekit/components-react';
import '@livekit/components-styles';
import './App.css';

function App() {
  const [roomId, setRoomId] = useState('');
  const [token, setToken] = useState('');
  const [identity, setIdentity] = useState('');
  const [wsUrl, setWsUrl] = useState('');
  const [error, setError] = useState('');
  const [callEnded, setCallEnded] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomIdParam = urlParams.get('roomId');
    const tokenParam = urlParams.get('token');
    const identityParam = urlParams.get('identity');
    const wsUrlParam = urlParams.get('wsUrl');

    console.log('URL Parameters:', {
      roomId: roomIdParam,
      tokenLength: tokenParam?.length,
      identity: identityParam,
      wsUrl: wsUrlParam
    });

    if (roomIdParam && tokenParam) {
      setRoomId(roomIdParam);
      setToken(tokenParam);
      setIdentity(identityParam || 'customer');
      setWsUrl(wsUrlParam || 'wss://assignment-r6qihgh6.livekit.cloud');
      
      sessionStorage.setItem('previousRoom', JSON.stringify({
        roomId: roomIdParam,
        token: tokenParam,
        identity: identityParam,
        wsUrl: wsUrlParam
      }));
    } else {
      const missing = [];
      if (!roomIdParam) missing.push('roomId');
      if (!tokenParam) missing.push('token');
      setError(`Missing required parameters: ${missing.join(', ')}`);
    }
  }, []);

  const handleDisconnected = () => {
    console.log('Disconnected from room');
    setIsConnected(false);
    setCallEnded(true);
  };

  const handleConnected = () => {
    console.log('✅ Connected to room successfully');
    setIsConnected(true);
  };

  const handleRetry = () => {
    const previousRoom = sessionStorage.getItem('previousRoom');
    if (previousRoom) {
      const roomData = JSON.parse(previousRoom);
      window.location.href = `/?roomId=${roomData.roomId}&token=${roomData.token}&identity=${roomData.identity}&wsUrl=${encodeURIComponent(roomData.wsUrl)}`;
    } else {
      window.location.href = '/';
    }
  };

  const handleGetNewLink = () => {
    window.location.href = '/';
  };

  // Call Ended Screen
  if (callEnded) {
    return (
      <div className="call-ended">
        <div className="call-ended-container">
          <div className="call-ended-icon">📞</div>
          <h1>Call Ended</h1>
          <p className="call-ended-message">
            The video support call has ended. Thank you for your time!
          </p>
          
          <div className="call-ended-details">
            <div className="detail-item">
              <span className="detail-label">Status:</span>
              <span className="detail-value completed">Completed</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Room:</span>
              <span className="detail-value">{roomId}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">User:</span>
              <span className="detail-value">{identity}</span>
            </div>
          </div>

          <div className="call-ended-actions">
            <button className="retry-button" onClick={handleRetry}>
              🔄 Retry Connection
            </button>
            <button className="home-button" onClick={handleGetNewLink}>
              🏠 Get New Link
            </button>
          </div>

          <div className="call-ended-help">
            <p>Need further assistance?</p>
            <button 
              className="help-button"
              onClick={() => window.location.href = 'sms:+13642008037?body=HELP'}
            >
              📱 Text HELP for New Support Session
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Error Screen
  if (error) {
    return (
      <div className="error-screen">
        <div className="error-container">
          <h2>❌ Connection Error</h2>
          <p>{error}</p>
          <div className="connection-details">
            <p><strong>Room ID:</strong> {roomId || 'Not set'}</p>
            <p><strong>Token:</strong> {token ? `✅ Present (${token.length} chars)` : '❌ Missing'}</p>
            <p><strong>Identity:</strong> {identity || 'Not set'}</p>
            <p><strong>WebSocket URL:</strong> {wsUrl || 'Not set'}</p>
          </div>
          <div className="error-actions">
            <button onClick={handleGetNewLink} className="action-btn home">
              🏠 Get New Link
            </button>
            {sessionStorage.getItem('previousRoom') && (
              <button onClick={handleRetry} className="action-btn retry">
                🔄 Retry Connection
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Loading Screen
  if (!roomId || !token) {
    return (
      <div className="loading-screen">
        <div className="loading-container">
          <div className="spinner"></div>
          <h2>Joining Support Call...</h2>
          <p>Setting up your video connection</p>
          <div className="loading-details">
            <p><strong>Room:</strong> {roomId || 'Waiting...'}</p>
            <p><strong>Identity:</strong> {identity || 'customer'}</p>
            <p><strong>Status:</strong> Initializing...</p>
          </div>
        </div>
      </div>
    );
  }

  // Video Room Screen
  return (
    <div className="video-room">
      <div className="room-header">
        <h2>Support Call: {roomId}</h2>
        <p>
          Connected as: {identity} 
          <span className={`connection-status ${isConnected ? 'connected' : 'connecting'}`}>
            {isConnected ? ' ✅ Live' : ' ⚡ Connecting...'}
          </span>
        </p>
      </div>
      
      <div className="video-container">
        <LiveKitRoom
          serverUrl={wsUrl}
          token={token}
          connect={true}
          audio={true}
          video={true}
          onDisconnected={handleDisconnected}
          onConnected={handleConnected}
        >
          <VideoConference />
        </LiveKitRoom>
      </div>
    </div>
  );
}

export default App;