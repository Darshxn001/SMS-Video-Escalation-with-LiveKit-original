import React, { useState, useEffect } from 'react';
import './RoomList.css';

const RoomList = () => {
  const [waitingRooms, setWaitingRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchWaitingRooms = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/waiting-rooms');
      const data = await response.json();
      
      if (data.success) {
        setWaitingRooms(data.rooms);
      } else {
        setError(data.error);
      }
    } catch (err) {
      setError('Failed to fetch waiting rooms');
      console.error('Error fetching rooms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWaitingRooms();
    const interval = setInterval(fetchWaitingRooms, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, []);

  const joinRoomAsAgent = async (roomId) => {
    try {
      const response = await fetch(`http://localhost:3001/api/agent-token?roomId=${roomId}`);
      const data = await response.json();
      
      if (data.success) {
        // Redirect to agent room with token
        window.location.href = `/agent-room?roomId=${roomId}&token=${data.token}&identity=${data.identity}`;
      } else {
        alert('Failed to join room: ' + data.error);
      }
    } catch (err) {
      alert('Error joining room: ' + err.message);
    }
  };

  if (loading) {
    return (
      <div className="room-list loading">
        <div className="spinner"></div>
        <p>Loading waiting rooms...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="room-list error">
        <h2>Error</h2>
        <p>{error}</p>
        <button onClick={fetchWaitingRooms}>Retry</button>
      </div>
    );
  }

  return (
    <div className="room-list">
      <div className="header">
        <h1>Agent Portal</h1>
        <p>Available waiting rooms</p>
        <div className="stats">
          Total Waiting: {waitingRooms.length} rooms
        </div>
      </div>

      <div className="rooms-grid">
        {waitingRooms.length === 0 ? (
          <div className="no-rooms">
            <h3>No waiting rooms</h3>
            <p>There are currently no customers waiting for support.</p>
          </div>
        ) : (
          waitingRooms.map(room => (
            <div key={room.sid} className="room-card">
              <div className="room-header">
                <h3>{room.name}</h3>
                <span className="customer-count">
                  {room.customerCount} customer(s)
                </span>
              </div>
              
              <div className="room-info">
                <p><strong>Created:</strong> {new Date(room.creationTime * 1000).toLocaleTimeString()}</p>
                <p><strong>Participants:</strong> {room.numParticipants}</p>
                <p><strong>Status:</strong> <span className="status-waiting">Waiting for agent</span></p>
              </div>

              <button 
                className="join-button"
                onClick={() => joinRoomAsAgent(room.name)}
              >
                Join as Agent
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default RoomList;