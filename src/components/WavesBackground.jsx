import React from 'react'

const WavesBackground = () => {
  return (
    <div className="wavy-bg" aria-hidden="true">
      {/* Layer 1: slower, larger wave */}
      <div className="wave-track layer1">
        <svg className="wave-svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <path className="wave-path wave1" d="M0 67 C 273 143 822 -49 1200 67 L1200 120 L0 120 Z" />
        </svg>
        <svg className="wave-svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <path className="wave-path wave1" d="M0 67 C 273 143 822 -49 1200 67 L1200 120 L0 120 Z" />
        </svg>
      </div>

      {/* Layer 2: faster, smaller wave */}
      <div className="wave-track layer2">
        <svg className="wave-svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <path className="wave-path wave2" d="M0 55 C 300 95 900 5 1200 55 L1200 120 L0 120 Z" />
        </svg>
        <svg className="wave-svg" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <path className="wave-path wave2" d="M0 55 C 300 95 900 5 1200 55 L1200 120 L0 120 Z" />
        </svg>
      </div>
    </div>
  )
}

export default WavesBackground
