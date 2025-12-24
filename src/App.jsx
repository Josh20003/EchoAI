import React from 'react'
import ChatContainer from './components/ChatContainer'
import './styles/App.css'

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>EchoAI</h1>
        <p className="tagline">Your Personal AI Assistant</p>
      </header>
      <main className="app-main">
        <ChatContainer />
      </main>
    </div>
  )
}

export default App
