import React, { useEffect, useState } from 'react';
import { LiveKitRoom, VideoConference } from '@livekit/components-react';
import '@livekit/components-styles';
import './VideoRoom.css';

const VideoRoom = () => {
  const [roomId, setRoomId] = useState('');
  const [token, setToken] = useState('');
  const [identity, setIdentity] = useState('');
  const [wsUrl, setWsUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomIdParam = urlParams.get('roomId');
    const tokenParam = urlParams.get('token');
    const identityParam = urlParams.get('identity');
    const wsUrlParam = urlParams.get('wsUrl');

    if (roomIdParam && tokenParam) {
      setRoomId(roomIdParam);
      setToken(tokenParam);
      setIdentity(identityParam || 'customer');
      setWsUrl(wsUrlParam || 'wss://assignment-r6qihgh6.livekit.cloud');
      
      // Store room info in sessionStorage for retry functionality
      sessionStorage.setItem('previousRoom', JSON.stringify({
        roomId: roomIdParam,
        token: tokenParam,
        identity: identityParam,
        wsUrl: wsUrlParam
      }));
    } else {
      setError('Missing required parameters: roomId and token');
    }
  }, []);

  const handleDisconnected = () => {
    console.log('Disconnected from room');
    // Redirect to call ended page
    window.location.href = '/call-ended';
  };

  if (error) {
    return (
      <div className="video-room-error">
        <h2>Connection Error</h2>
        <p>{error}</p>
        <div className="connection-details">
          <p><strong>Room ID:</strong> {roomId || 'Not set'}</p>
          <p><strong>Token:</strong> {token ? '✅ Present' : '❌ Missing'}</p>
          <p><strong>Token Length:</strong> {token.length} characters</p>
          <p><strong>WebSocket URL:</strong> {wsUrl}</p>
        </div>
        <div className="error-actions">
          <button onClick={() => window.location.href = '/'} className="retry-btn">
            🏠 Get New Link
          </button>
          {sessionStorage.getItem('previousRoom') && (
            <button onClick={() => {
              const previous = JSON.parse(sessionStorage.getItem('previousRoom'));
              window.location.href = `/join?roomId=${previous.roomId}&token=${previous.token}&identity=${previous.identity}&wsUrl=${encodeURIComponent(previous.wsUrl)}`;
            }} className="retry-btn">
            🔄 Retry Connection
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!roomId || !token) {
    return (
      <div className="video-room-loading">
        <div className="spinner"></div>
        <p>Loading video room...</p>
      </div>
    );
  }

  return (
    <div className="video-room-container">
      <div className="room-header">
        <h2>Support Call: {roomId}</h2>
        <p>Connected as: {identity}</p>
      </div>
      
      <LiveKitRoom
        serverUrl={wsUrl}
        token={token}
        connect={true}
        audio={true}
        video={true}
        onDisconnected={handleDisconnected}
        options={{
          adaptiveStream: true,
          dynacast: true,
        }}
      >
        <VideoConference />
      </LiveKitRoom>
    </div>
  );
};

export default VideoRoom;