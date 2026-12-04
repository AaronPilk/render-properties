// No account or secret belongs in this file. A server-owned config endpoint
// supplies only a public site key when this isolated preview is ready.
const form = document.querySelector('[data-inquiry-form]')
if (form) {
  const status = form.querySelector('[data-inquiry-status]')
  const fields = form.querySelector('fieldset')
  const submit = form.querySelector('button[type="submit"]')
  const widget = form.querySelector('[data-challenge]')
  let widgetId
  let token = ''
  let stablePayload = ''
  let stableId = ''

  const say = (message) => { status.textContent = message }
  const reset = () => { token = ''; if (widgetId !== undefined && window.turnstile) window.turnstile.reset(widgetId) }
  async function setup() {
    try {
      const response = await fetch('/api/inquiries/config', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      if (!response.ok) return
      const config = await response.json()
      if (!config.enabled || typeof config.siteKey !== 'string' || !config.siteKey) return
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = () => {
        if (!window.turnstile) return
        widgetId = window.turnstile.render(widget, { sitekey: config.siteKey, action: 'submit_inquiry', callback: (value) => { token = value }, 'expired-callback': () => { token = '' }, 'error-callback': () => { token = ''; say('Verification could not be completed. Please try again.') } })
        fields.disabled = false
        say('Complete the form and verification to send your inquiry.')
      }
      script.onerror = () => say('Verification is unavailable. Please try again later.')
      document.head.append(script)
    } catch { say('Inquiry forms are not available in this preview.') }
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!token) { say('Complete the verification before sending.'); return }
    const data = new FormData(form)
    const payload = { kind: form.dataset.inquiryForm, contact: { name: String(data.get('name') || '').trim(), email: String(data.get('email') || '').trim(), ...(data.get('phone') ? { phone: String(data.get('phone')).trim() } : {}) }, location: { ...(data.get('city') ? { city: String(data.get('city')).trim() } : {}), ...(data.get('state') ? { state: String(data.get('state')).trim() } : {}), ...(data.get('postalCode') ? { postalCode: String(data.get('postalCode')).trim() } : {}) }, consent: data.get('consent') === 'on' }
    const fingerprint = JSON.stringify(payload)
    if (fingerprint !== stablePayload) { stableId = crypto.randomUUID(); stablePayload = fingerprint }
    submit.disabled = true
    say('Sending your inquiry…')
    try {
      const result = await fetch('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, id: stableId, token }) })
      if (result.ok) { form.reset(); stableId = ''; stablePayload = ''; say('Your inquiry was received.'); }
      else say('Your inquiry could not be sent. Please complete verification and try again.')
    } catch { say('Your inquiry could not be sent. Please complete verification and try again.') }
    finally { reset(); submit.disabled = false }
  })
  setup()
}
