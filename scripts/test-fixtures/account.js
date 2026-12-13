import assert from 'node:assert/strict'

export async function authenticatedFetch(base, email = 'fixture@example.test') {
  const res = await fetch(base + '/api/auth/signup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name: 'Test', password: 'a test account password' })
  })
  assert.equal(res.status, 201)
  const cookie = res.headers.get('set-cookie').split(';')[0]
  return (url, opts = {}) => fetch(url, { ...opts, headers: { ...opts.headers, Cookie: cookie } })
}
