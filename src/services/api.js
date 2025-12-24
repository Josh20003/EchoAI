/**
 * API Service for OpenAI-compatible endpoints
 * 
 * This service provides a modular layer for integrating with OpenAI-compatible APIs.
 * Configure your API endpoint and key in the .env file.
 */

const API_ENDPOINT = import.meta.env.VITE_API_ENDPOINT
const API_KEY = import.meta.env.VITE_API_KEY
const MODEL_NAME = import.meta.env.VITE_MODEL_NAME || 'gpt-3.5-turbo'

/**
 * Sends a message to the AI API and returns the response
 * @param {string} userMessage - The user's message
 * @param {Array} conversationHistory - Previous messages for context
 * @returns {Promise<string>} - The AI's response
 */
export const sendMessage = async (userMessage, conversationHistory = []) => {
  // If API is not configured, return a mock response
  if (!API_ENDPOINT || !API_KEY) {
    return getMockResponse(userMessage)
  }

  try {
    // Format conversation history for API
    const messages = formatConversationHistory(conversationHistory)
    messages.push({
      role: 'user',
      content: userMessage
    })

    // Make API request
    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`
      },
      body: JSON.stringify({
        model: MODEL_NAME,
        messages: messages,
        temperature: 0.7,
        max_tokens: 500
      })
    })

    if (!response.ok) {
      throw new Error(`API request failed: ${response.statusText}`)
    }

    const data = await response.json()
    return data.choices[0].message.content
  } catch (error) {
    console.error('Error calling API:', error)
    throw error
  }
}

/**
 * Formats conversation history for API consumption
 * @param {Array} messages - Array of message objects
 * @returns {Array} - Formatted messages for API
 */
const formatConversationHistory = (messages) => {
  return messages
    .filter(msg => msg.message) // Filter out invalid messages
    .map(msg => ({
      role: msg.isUser ? 'user' : 'assistant',
      content: msg.message
    }))
}

/**
 * Returns a mock response when API is not configured
 * @param {string} userMessage - The user's message
 * @returns {Promise<string>} - A mock AI response
 */
const getMockResponse = async (userMessage) => {
  // Simulate API delay
  await new Promise(resolve => setTimeout(resolve, 1000))

  const mockResponses = [
    "That's an interesting question! To provide you with accurate assistance, please configure the API settings in your .env file.",
    "I understand what you're asking. However, I need to be connected to an AI service to give you a proper response. Please add your API credentials.",
    "Great question! Once you've set up the API configuration, I'll be able to provide more detailed and helpful responses.",
    "I'm currently running in demo mode. To unlock my full potential, please configure the OpenAI-compatible API in your environment settings.",
    "Thanks for your message! For real AI-powered responses, make sure to set up your API endpoint and key in the .env file."
  ]

  // Simple response selection based on message length
  const index = userMessage.length % mockResponses.length
  return mockResponses[index]
}

export default {
  sendMessage
}
