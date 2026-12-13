import React, { useState, useRef, useEffect } from 'react'
import ChatMessage from './ChatMessage'
import ChatInput from './ChatInput'
import TypingIndicator from './TypingIndicator'
import { sendMessage } from '../services/api'
import '../styles/ChatContainer.css'

const ChatContainer = ({ onTitle }) => {
  const [messages, setMessages] = useState([])
  const [isTyping, setIsTyping] = useState(false)
  const messagesEndRef = useRef(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isTyping])

  const handleSendMessage = async (userMessage) => {
    if (isTyping) return
    if (!messages.length) onTitle?.(userMessage.slice(0, 42))
    // Add user message to chat
    const newUserMessage = {
      id: Date.now(),
      message: userMessage,
      isUser: true,
      timestamp: Date.now()
    }
    setMessages(prev => [...prev, newUserMessage])

    // Show typing indicator
    setIsTyping(true)

    try {
      // Call API service with previous messages only (not including the current user message)
      const aiResponse = await sendMessage(userMessage, messages)
      
      // Add AI response to chat
      const newAiMessage = {
        id: Date.now() + 1,
        message: aiResponse,
        isUser: false,
        timestamp: Date.now()
      }
      setMessages(prev => [...prev, newAiMessage])
    } catch (error) {
      // Add error message to chat
      const errorMessage = {
        id: Date.now() + 1,
        message: error.message || 'Unable to send your message. Please try again.',
        isError: true,
        isUser: false,
        timestamp: Date.now()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsTyping(false)
    }
  }

  return (
    <div className="chat-container">
      <div className="chat-toolbar"><span>✧ &nbsp; Your thinking space</span><span className="chat-toolbar-note">EchoAI assistant</span></div>
      <div className="messages-container" role="log" aria-label="Conversation" aria-live="polite">
        {!messages.length && <section className="chat-welcome"><div className="welcome-symbol" aria-hidden="true">✧</div><p className="eyebrow">A FRESH START</p><h2>What’s on your mind?</h2><p>Big ideas, small questions, and everything in between.</p><div className="prompt-grid">{[['Explore an idea', 'Help me brainstorm an idea for a personal project.'], ['Learn something new', 'Explain a fascinating concept in simple terms.'], ['Make a plan', 'Help me create a realistic plan for a productive week.']].map(([title, prompt]) => <button key={title} disabled={isTyping} onClick={() => handleSendMessage(prompt)}><span>{title} <b aria-hidden="true">↗</b></span><small>{prompt}</small></button>)}</div></section>}
        {messages.map((msg) => (
          <ChatMessage
            key={msg.id}
            message={msg.message}
            isUser={msg.isUser}
            timestamp={msg.timestamp}
          />
        ))}
        {isTyping && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>
      <ChatInput onSendMessage={handleSendMessage} disabled={isTyping} />
    </div>
  )
}

export default ChatContainer
