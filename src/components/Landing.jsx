import React from 'react'
import DarkVeil from './DarkVeil'
import '../styles/Landing.css'

const Landing = ({ onGetStarted }) => {
  return (
    <div className="landing">
      <DarkVeil
        hueShift={18}
        noiseIntensity={0.05}
        scanlineIntensity={0.12}
        speed={0.7}
        scanlineFrequency={0.02}
        warpAmount={0.08}
        resolutionScale={1}
      />
      <header className="landing-top"><a className="landing-brand" href="#">Echo<span>AI</span></a><span className="landing-label">YOUR SPACE TO THINK</span><button className="nav-btn" onClick={onGetStarted}>Open EchoAI ↗</button></header>

      {/* Hero */}
      <section className="landing-hero">
        <div className="hero-badge"><span /> A clearer mind starts with a conversation</div>
        <h1 className="hero-title">
          <span className="echo-gradient">Echo</span><span className="ai-white">AI</span>
        </h1>
        <h2 className="hero-headline">Make room for your<br /><span>next great idea.</span></h2>
        <p className="hero-description">Untangle a thought, explore a question, or find a fresh perspective. Start wherever you are.</p>
        <div className="cta">
          <button className="primary" onClick={onGetStarted}>Start a conversation <span aria-hidden="true">↗</span></button>
        </div>
        <div className="hero-capabilities"><span>✧ Explore ideas</span><span>⌘ Work through problems</span><span>↗ Create something new</span></div>
      </section>
      <footer className="landing-footer"><span>A little curiosity goes a long way.</span><span>BUILT FOR YOUR EVERYDAY IDEAS</span></footer>
    </div>
  )
}

export default Landing
