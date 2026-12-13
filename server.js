import 'dotenv/config';
import { createApp } from './server/app.js';
const PORT = process.env.PORT || 3001;
// Only expose the API through the local application.
createApp().listen(PORT, '127.0.0.1', () => {
  console.log(`EchoAI backend running on http://127.0.0.1:${PORT}`);
});
