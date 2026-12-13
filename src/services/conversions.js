import { checkSession } from './account.js'
import { MAX_CONVERSION_BYTES, conversionTool } from '../../shared/conversions'

export async function convertFile(file, toolId, { signal } = {}) {
  const tool = conversionTool(toolId)
  if (!tool) throw new Error('This conversion is not supported.')
  if (!file?.size) throw new Error('Attach a nonempty file to convert.')
  if (file.size > MAX_CONVERSION_BYTES) throw new Error('Conversion files must be 30 MB or smaller.')
  let response
  try {
    response = await fetch(`/api/conversions/${encodeURIComponent(toolId)}?filename=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file, signal })
  } catch (error) {
    if (signal?.aborted) throw new Error('Conversion cancelled. The conversion was stopped.')
    throw new Error('Unable to reach the conversion service. Check that the EchoAI backend is running.')
  }
  checkSession(response.status)
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    if (response.status === 503 && /not connected/.test(data?.error || '')) throw new Error('File conversion is not connected yet. The workspace owner needs to connect an iLoveAPI project key.')
    throw new Error(data?.error || 'The conversion could not be completed.')
  }
  const blob = await response.blob()
  if (!blob.size) throw new Error('The conversion service returned an empty download.')
  let name = `${file.name.replace(/\.[^.]+$/, '')}.${tool.output.toLowerCase()}`
  try { name = decodeURIComponent(response.headers.get('X-Output-Filename') || '') || name } catch { /* Use the local fallback filename. */ }
  return new File([blob], name, { type: blob.type || 'application/octet-stream' })
}
