import React from 'react';
import './CallEnded.css';

const CallEnded = () => {
  const handleRetry = () => {
    // Try to get the previous room info from sessionStorage
    const previousRoom = sessionStorage.getItem('previousRoom');
    if (previousRoom) {
      const { roomId, token, identity, wsUrl } = JSON.parse(previousRoom);
      window.location.href = `/join?roomId=${roomId}&token=${token}&identity=${identity}&wsUrl=${encodeURIComponent(wsUrl)}`;
    } else {
      // If no previous room, go to home
      window.location.href = '/';
    }
  };

  const handleGetNewLink = () => {
    window.location.href = '/';
  };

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
            <span className="detail-label">Ended at:</span>
            <span className="detail-value">{new Date().toLocaleTimeString()}</span>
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
};

export default CallEnded;