import { motion } from "framer-motion";
import "../styles/TypingIndicator.css";

export default function TypingIndicator() {
  return (
    <motion.div
      className="typing-indicator"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <span />
      <span />
      <span />
    </motion.div>
  );
}
