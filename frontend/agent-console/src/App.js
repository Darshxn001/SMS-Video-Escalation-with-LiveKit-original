import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import RoomList from './RoomList';
import AgentRoom from './AgentRoom';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<RoomList />} />
          <Route path="/agent-room" element={<AgentRoom />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;