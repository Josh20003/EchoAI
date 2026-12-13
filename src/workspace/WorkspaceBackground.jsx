import React from 'react'
import DarkVeil from '../components/DarkVeil'
import useSystemReducedMotion from './useSystemReducedMotion'

export default function WorkspaceBackground({ reduceMotion }) {
  const systemReducedMotion = useSystemReducedMotion()
  return <div className="workspace-background" aria-hidden="true">
    {!reduceMotion && !systemReducedMotion && <DarkVeil hueShift={18} noiseIntensity={0.025} scanlineIntensity={0.04} speed={0.55} scanlineFrequency={0.02} warpAmount={0.12} resolutionScale={0.55} maxFps={30} maxPixels={500000} saturation={0.35} brightness={0.85} />}
  </div>
}
