import { test } from 'node:test'
import assert from 'node:assert/strict'
import { documentServiceRequest } from '../../src/lib/documents/service-endpoint'

const token = 'a'.repeat(64)

test('loopback document services work without a token', () => {
  const request = documentServiceRequest('http://127.0.0.1:8086', 'application/xml', {})
  assert.deepEqual(request?.headers, { 'Content-Type': 'application/xml' })
  assert.ok(documentServiceRequest('http://localhost:8087/generate', 'application/xml', {}))
})

test('remote document services require https and a strong token', () => {
  const remote = 'https://services.example.test/kosit/'
  assert.equal(documentServiceRequest(remote, 'application/xml', {}), null)
  assert.equal(
    documentServiceRequest(remote, 'application/xml', { DOCUMENT_SERVICES_TOKEN: 'short' }),
    null,
  )
  assert.equal(
    documentServiceRequest('http://services.example.test/kosit/', 'application/xml', {
      DOCUMENT_SERVICES_TOKEN: token,
    }),
    null,
  )
  const request = documentServiceRequest(remote, 'application/pdf', {
    DOCUMENT_SERVICES_TOKEN: token,
  })
  assert.equal(request?.url, remote)
  assert.deepEqual(request?.headers, {
    'Content-Type': 'application/pdf',
    Authorization: `Bearer ${token}`,
  })
})

test('only explicitly listed private hosts may use plain http', () => {
  const url = 'http://invoice-validator:8080'
  assert.equal(documentServiceRequest(url, 'application/xml', {}), null)
  assert.ok(
    documentServiceRequest(url, 'application/xml', {
      DOCUMENT_SERVICES_PRIVATE_HOSTS: 'invoice-validator, zugferd-generator',
    }),
  )
  assert.equal(
    documentServiceRequest('http://evil.example.test', 'application/xml', {
      DOCUMENT_SERVICES_PRIVATE_HOSTS: 'invoice-validator',
    }),
    null,
  )
})

test('malformed service URLs are rejected', () => {
  assert.equal(documentServiceRequest('not a url', 'application/xml', {}), null)
})
