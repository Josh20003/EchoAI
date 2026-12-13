import { memo } from "react";
import { motion } from "framer-motion";
import "../styles/ChatMessage.css";

const ChatMessage = ({ message, isUser, timestamp, isError = false, children }) => {
  const formattedTime = timestamp
    ? new Date(timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <motion.div
      className={`message-wrapper ${isUser ? "user-message" : "ai-message"} ${isError ? 'message-error' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <div className="message-bubble">
        <div className="message-content">{message}</div>
        {children}

        {formattedTime && (
          <div className="message-timestamp">{formattedTime}</div>
        )}
      </div>
    </motion.div>
  );
};

export default memo(ChatMessage);
