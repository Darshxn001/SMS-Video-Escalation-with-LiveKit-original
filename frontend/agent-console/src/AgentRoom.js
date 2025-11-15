import React, { useEffect, useState, useCallback } from 'react';
import { LiveKitRoom, VideoConference } from '@livekit/components-react';
import '@livekit/components-styles';
import './AgentRoom.css';

const AgentRoom = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [callSummary, setCallSummary] = useState(null);
  const [error, setError] = useState(null);

  const urlParams = new URLSearchParams(window.location.search);
  const roomId = urlParams.get('roomId');
  const token = urlParams.get('token');
  const identity = urlParams.get('identity');

  // Use useCallback to memoize the function
  const startRecording = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:3000/api/start-recording', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roomId: roomId,
          agentId: identity
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        setIsRecording(true);
        console.log('Recording started:', data.recordingId);
      } else {
        setError('Failed to start recording: ' + data.error);
      }
    } catch (err) {
      setError('Error starting recording: ' + err.message);
    }
  }, [roomId, identity]);

  useEffect(() => {
    if (roomId && token) {
      startRecording();
    }
  }, [roomId, token, startRecording]);

  const handleCallEnd = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/end-call', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roomId: roomId,
          agentId: identity
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        setCallSummary(data.summary);
        setIsRecording(false);
        console.log('Call ended successfully:', data.summary);
        
        // Redirect back to room list after 5 seconds
        setTimeout(() => {
          window.location.href = '/';
        }, 5000);
      } else {
        setError('Failed to end call: ' + data.error);
      }
    } catch (err) {
      setError('Error ending call: ' + err.message);
    }
  };

  const leaveRoom = () => {
    if (window.confirm('Are you sure you want to leave this call?')) {
      handleCallEnd();
    }
  };

  if (!roomId || !token) {
    return (
      <div className="agent-room error">
        <h2>Missing Room Information</h2>
        <p>Room ID or token is missing from the URL.</p>
        <button onClick={() => window.location.href = '/'}>
          Back to Agent Portal
        </button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="agent-room error">
        <h2>Error</h2>
        <p>{error}</p>
        <button onClick={() => window.location.href = '/'}>
          Back to Agent Portal
        </button>
      </div>
    );
  }

  return (
    <div className="agent-room">
      <div className="room-header">
        <div className="room-info">
          <h2>Support Call: {roomId}</h2>
          <p>Agent: {identity}</p>
        </div>
        
        <div className="recording-status">
          <div className={`status-indicator ${isRecording ? 'recording' : 'stopped'}`}>
            {isRecording ? '🔴 Recording' : '⏸️ Not Recording'}
          </div>
          <button className="leave-button" onClick={leaveRoom}>
            End Call
          </button>
        </div>
      </div>

      <div className="video-container">
        <LiveKitRoom
          serverUrl={process.env.REACT_APP_LIVEKIT_WS_URL || 'wss://assignment-r6qihgh6.livekit.cloud'}
          token={token}
          connect={true}
          audio={true}
          video={true}
          onDisconnected={handleCallEnd}
        >
          <VideoConference />
        </LiveKitRoom>
      </div>

      {callSummary && (
        <div className="call-summary">
          <h3>Call Completed Successfully</h3>
          <div className="summary-details">
            <p><strong>Duration:</strong> {callSummary.callDuration} seconds</p>
            <p><strong>Customer:</strong> {callSummary.customerId}</p>
            <p><strong>Participants:</strong> {callSummary.participantCount}</p>
            <p><strong>Summary:</strong> {callSummary.summary}</p>
          </div>
          <p className="redirect-message">
            Redirecting back to agent portal in 5 seconds...
          </p>
        </div>
      )}
    </div>
  );
};

export default AgentRoom;