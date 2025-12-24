# EchoAI 🤖

A personal AI chatbot web app built with React, featuring an interactive chat interface and modern UI design.

![React](https://img.shields.io/badge/React-18.2.0-blue?logo=react)
![Vite](https://img.shields.io/badge/Vite-5.0.0-646CFF?logo=vite)
![License](https://img.shields.io/badge/license-MIT-green)

## ✨ Features

- 🎨 Modern, responsive chat UI with message bubbles
- ⚡ Fast and lightweight using Vite + React
- 💬 Real-time typing indicators
- 🎯 Clean component-based architecture
- 🔌 Modular API service layer for easy OpenAI integration
- 🌙 Dark theme with ReactBits-compatible styling
- 📱 Mobile-responsive design
- ⌨️ Keyboard shortcuts (Enter to send)

## 🏗️ Project Structure

```
EchoAI/
├── public/                 # Static assets
├── src/
│   ├── components/         # React components
│   │   ├── ChatContainer.jsx    # Main chat logic container
│   │   ├── ChatMessage.jsx      # Message bubble component
│   │   ├── ChatInput.jsx        # Input field and send button
│   │   └── TypingIndicator.jsx  # Typing animation
│   ├── services/           # API and service layers
│   │   └── api.js          # OpenAI-compatible API service
│   ├── styles/             # CSS modules
│   │   ├── index.css       # Global styles and variables
│   │   ├── App.css         # App component styles
│   │   ├── ChatContainer.css
│   │   ├── ChatMessage.css
│   │   ├── ChatInput.css
│   │   └── TypingIndicator.css
│   ├── App.jsx             # Root component
│   └── main.jsx            # Application entry point
├── index.html              # HTML template
├── vite.config.js          # Vite configuration
├── package.json            # Dependencies and scripts
├── .env.example            # Environment variables template
└── README.md               # This file
```

## 🚀 Getting Started

### Prerequisites

- **Node.js** (v16 or higher)
- **npm** or **yarn**
- **VSCode** (recommended)

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Josh20003/EchoAI.git
   cd EchoAI
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables (optional):**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add your API credentials:
   ```env
   VITE_API_ENDPOINT=https://api.openai.com/v1/chat/completions
   VITE_API_KEY=your-api-key-here
   VITE_MODEL_NAME=gpt-3.5-turbo
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```

5. **Open your browser:**
   Navigate to `http://localhost:3000`

## 🛠️ VSCode Setup

### Recommended Extensions

Install these VSCode extensions for the best development experience:

1. **ES7+ React/Redux/React-Native snippets** - `dsznajder.es7-react-js-snippets`
2. **Prettier - Code formatter** - `esbenp.prettier-vscode`
3. **ESLint** - `dbaeumer.vscode-eslint`
4. **Auto Rename Tag** - `formulahendry.auto-rename-tag`
5. **Path Intellisense** - `christian-kohler.path-intellisense`

### VSCode Settings

Create or update `.vscode/settings.json`:

```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "files.eol": "\n",
  "javascript.updateImportsOnFileMove.enabled": "always"
}
```

## 📝 Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build locally

## 🔌 API Integration

### Using Mock Responses (Default)

By default, the app runs with mock responses. No API configuration is needed to test the UI.

### Integrating with OpenAI or Compatible APIs

1. **Copy the environment template:**
   ```bash
   cp .env.example .env
   ```

2. **Add your API credentials to `.env`:**
   ```env
   VITE_API_ENDPOINT=https://api.openai.com/v1/chat/completions
   VITE_API_KEY=sk-your-api-key-here
   VITE_MODEL_NAME=gpt-3.5-turbo
   ```

3. **Restart the development server:**
   ```bash
   npm run dev
   ```

### Supported API Providers

The API service supports any OpenAI-compatible endpoint:
- OpenAI
- Azure OpenAI
- OpenRouter
- Local LLMs (like LM Studio, Ollama with OpenAI compatibility)

## 🎨 Styling

The app uses a modern dark theme with CSS custom properties (variables) for easy customization. All colors and spacing can be adjusted in `src/styles/index.css`.

### Color Palette

- **Primary**: #3b82f6 (Blue)
- **Secondary**: #8b5cf6 (Purple)
- **Background**: #0f172a (Dark blue)
- **Surface**: #1e293b (Lighter dark blue)
- **Text**: #f1f5f9 (Light gray)

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📄 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

- Built with [React](https://react.dev/)
- Powered by [Vite](https://vitejs.dev/)
- Styled with inspiration from [ReactBits](https://reactbits.dev/)

## 📧 Contact

For questions or feedback, please open an issue on GitHub.

---

Made with ❤️ by the EchoAI team
