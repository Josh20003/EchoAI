export function checkSession(status) {
  if (status === 401) window.dispatchEvent(new Event('echoai:expire'))
}

export async function request(path, { user, method = 'GET', data, signal, binary = false } = {}) {
  const headers = {}
  if (user) headers['X-Echo-Account'] = user.id
  if (data) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch('/api/' + path, { method, headers, signal, body: data ? JSON.stringify(data) : undefined })
  } catch {
    throw new Error('Cannot reach EchoAI. Check the connection and try again.')
  }
  if (user) checkSession(response.status)
  if (response.ok && binary) return response.blob()
  if (response.status === 204) return
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'The EchoAI server is unavailable. Try again shortly.')
  return result
}

export function upload(user, file, params, { signal, progress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/files?' + new URLSearchParams({ name: file.name, ...params }))
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.setRequestHeader('X-Echo-Account', user.id)
    xhr.responseType = 'json'
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress?.(Math.round(event.loaded / event.total * 100)) }
    xhr.onload = () => {
      checkSession(xhr.status)
      if (xhr.status === 201 && xhr.response?.file) resolve(xhr.response.file)
      else reject(new Error(xhr.response?.error || 'Unable to save this file.'))
    }
    xhr.onerror = () => reject(new Error('Upload interrupted. Please retry.'))
    xhr.onabort = () => reject(new Error('Upload cancelled.'))
    const abort = () => xhr.abort()
    signal?.addEventListener('abort', abort, { once: true })
    xhr.onloadend = () => signal?.removeEventListener('abort', abort)
    xhr.send(file)
  })
}
