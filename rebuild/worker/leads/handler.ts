/**
 * Fail closed until intake has secure persistence and operational safeguards.
 * Never read the body while disabled, including in errors or logs.
 */
export function unavailableLeadIntake(request: Request): Response {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  })
  if (request.method !== 'POST') {
    headers.set('Allow', 'POST')
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers })
  }
  return new Response(JSON.stringify({ error: 'intake_unavailable' }), { status: 503, headers })
}
