import React from 'react'
import DarkVeil from './DarkVeil'
import TextType from './TextType'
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

      {/* Hero */}
      <section className="landing-hero">
        <h1 className="hero-title">
          <span className="echo-gradient">Echo</span><span className="ai-white">AI</span>
        </h1>
        <div className="hero-typed">
          <TextType
            text={[
              'Spark ideas. Shape futures.',
              'Turn ambition into action.',
              'Build smarter with EchoAI.'
            ]}
            typingSpeed={75}
            pauseDuration={1500}
            showCursor
            cursorCharacter="|"
          />
        </div>
        <div className="cta">
          <button className="primary" onClick={onGetStarted}>Get Started</button>
          <button className="secondary" onClick={onGetStarted}>Learn More</button>
        </div>
      </section>
    </div>
  )
}

export default Landing
