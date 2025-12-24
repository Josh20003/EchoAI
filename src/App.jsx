import React, { useState } from 'react'
import ChatContainer from './components/ChatContainer'
import Landing from './components/Landing'
import WavesBackground from './components/WavesBackground'
import DarkVeil from './components/DarkVeil'
import './styles/App.css'

function App() {
  const [showChat, setShowChat] = useState(false)

  return (
    <div className="app">
      <DarkVeil />
      {showChat && (
        <header className="app-header">
          <div className="header-content">
            <h1 onClick={() => setShowChat(false)} className="logo">
              <span className="echo-gradient">Echo</span><span className="ai-white">AI</span>
            </h1>
            <nav className="header-nav">
              <button className="nav-btn">New Chat</button>
              <button className="nav-btn">History</button>
            </nav>
          </div>
        </header>
      )}
      {showChat ? (
        <main className="app-main">
          <ChatContainer />
        </main>
      ) : (
        <Landing onGetStarted={() => setShowChat(true)} />
      )}
    </div>
  )
}

export default App
