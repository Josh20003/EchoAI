import React, { useState, useRef, useEffect } from 'react'
import ChatMessage from './ChatMessage'
import ChatInput from './ChatInput'
import TypingIndicator from './TypingIndicator'
import { sendMessage } from '../services/api'
import '../styles/ChatContainer.css'

const ChatContainer = () => {
  const [messages, setMessages] = useState([
    {
      id: 1,
      message: "Hello! I'm EchoAI, your personal AI assistant. How can I help you today?",
      isUser: false,
      timestamp: Date.now()
    }
  ])
  const [isTyping, setIsTyping] = useState(false)
  const messagesEndRef = useRef(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isTyping])

  const handleSendMessage = async (userMessage) => {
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
      console.error('Error sending message:', error)
      // Add error message to chat
      const errorMessage = {
        id: Date.now() + 1,
        message: "Sorry, I'm having trouble connecting right now. Please try again later.",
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
      <div className="messages-container">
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
