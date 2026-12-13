import { checkSession } from './account.js'
// The browser calls only our backend. Credentials and model selection stay server-side.
export const sendMessage = async (userMessage, conversationHistory = []) => {
  const messages = conversationHistory
    .filter(message => message.message && !message.isError && !message.deviceOnly)
    .slice(-39)
    .map(message => ({ role: message.isUser ? 'user' : 'assistant', content: message.message }));
  messages.push({ role: 'user', content: userMessage });

  let response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    });
  } catch {
    throw new Error('Unable to reach EchoAI. Check that the backend is running.');
  }
  const data = await response.json().catch(() => null);
  checkSession(response.status)
  if (!response.ok) {
    throw new Error(data?.error || 'EchoAI could not complete the request. Please try again.');
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('EchoAI received an empty answer. Please try again.');
  }
  return content;
};

export default { sendMessage };
