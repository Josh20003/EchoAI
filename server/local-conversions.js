import { fork } from 'node:child_process'
import { ConversionError } from './conversion-errors.js'

export function convertPDFLocally(input, { signal, timeoutMs = 120_000 } = {}) {
  if (signal?.aborted) return Promise.reject(new ConversionError(499, 'The conversion was cancelled.'))
  return new Promise((resolve, reject) => {
    // Native PDF/image libraries run in their own process so a native failure
    // cannot crash the HTTP server. No shell commands or caller paths are used.
    const environment = { ...process.env }
    for (const name of Object.keys(environment)) if (/(?:KEY|TOKEN|SECRET|PASSWORD)$/.test(name)) delete environment[name]
    delete environment.NODE_TEST_CONTEXT
    delete environment.NODE_OPTIONS
    const worker = fork(new URL('./pdf-office-worker.js', import.meta.url), [], {
      execArgv: ['--max-old-space-size=384'], env: environment,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced', windowsHide: true,
    })
    let settled = false
    const finish = (error, result) => {
      if (settled) return
      settled = true
      clearTimeout(timer); signal?.removeEventListener('abort', cancelled)
      if (worker.connected) worker.disconnect()
      worker.kill()
      if (error) reject(error); else resolve(result)
    }
    const cancelled = () => finish(new ConversionError(499, 'The conversion was cancelled.'))
    const timer = setTimeout(() => finish(new ConversionError(504, 'This PDF took too long to convert. Try a smaller document.')), timeoutMs)
    signal?.addEventListener('abort', cancelled, { once: true })
    worker.once('message', result => {
      if (!result.ok) return finish(new ConversionError(result.status || 422, result.message || 'Unable to convert this PDF.'))
      finish(null, { ...result, bytes: Buffer.from(result.bytes) })
    })
    worker.once('error', () => finish(new ConversionError(502, 'The PDF converter could not finish this file. Try a smaller PDF or restart the backend.')))
    worker.once('exit', () => { if (!settled) finish(new ConversionError(502, 'The PDF converter stopped before creating a download.')) })
    worker.send({ toolId: input.toolId, filename: input.filename, bytes: input.bytes }, error => { if (error) finish(new ConversionError(502, 'Unable to start the PDF conversion.')) })
    if (signal?.aborted) cancelled()
  })
}
