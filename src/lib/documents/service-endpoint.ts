// Connection details for the invoice validator (KoSIT) and ZUGFeRD (Mustang)
// services. Locally they listen on loopback without credentials. Anywhere
// else they sit behind an HTTPS proxy that requires DOCUMENT_SERVICES_TOKEN,
// so invoice data never leaves the machine unencrypted or unauthenticated.
// DOCUMENT_SERVICES_PRIVATE_HOSTS lists hostnames on a private container
// network (for example the worker server's Docker network) that may use http.
const loopbackHosts = ['127.0.0.1', 'localhost', '[::1]']

export function documentServiceRequest(
  url: string,
  contentType: string,
  env: Record<string, string | undefined> = process.env,
): { url: string; headers: Record<string, string> } | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const token = env.DOCUMENT_SERVICES_TOKEN || ''
  const headers: Record<string, string> = { 'Content-Type': contentType }
  const privateHosts = new Set([
    ...loopbackHosts,
    ...(env.DOCUMENT_SERVICES_PRIVATE_HOSTS || '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  ])
  if (!privateHosts.has(parsed.hostname)) {
    // Fail closed: remote services need TLS and a strong shared secret.
    if (parsed.protocol !== 'https:' || token.length < 32) return null
  }
  if (token) headers.Authorization = `Bearer ${token}`
  return { url: parsed.toString(), headers }
}
