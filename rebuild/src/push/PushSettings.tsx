import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { disableDevice, enableDevice, getDeviceState, isIosBrowser, isStandalone, webPushAvailable } from './data'

export function PushSettings({ client, publicKey }: { client: SupabaseClient; publicKey?: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const supported = webPushAvailable()
  const needsHomeScreen = isIosBrowser() && !isStandalone()
  useEffect(() => {
    if (!supported) return
    let active = true
    getDeviceState(client).then(value => { if (active) { setEnabled(value); setError('') } }, () => { if (active) { setEnabled(null); setError('Could not check this device. Please try again.') } }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [client, supported, revision])
  async function enable() {
    if (!publicKey || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      // Safari requires this request directly from the user's tap.
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') { setError('Notifications are blocked or were not allowed. Change this in your device or browser settings.'); return }
      await enableDevice(client, publicKey); setEnabled(true); setMessage('Notifications are enabled on this device for up to 30 days.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not enable notifications. Please try again.') }
    finally { setBusy(false) }
  }
  async function disable() {
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try { await disableDevice(client); setEnabled(false); setMessage('Notifications are disabled for this device.') }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not disable notifications. Please try again.') }
    finally { setBusy(false) }
  }
  return <section className="workspace-card" aria-labelledby="push-settings-title">
    <h2 id="push-settings-title">Device notifications</h2>
    <p>Get a private reminder when there is an update. The notification won’t include lead or message details. Each device is managed separately.</p>
    {needsHomeScreen ? <p>On iPhone or iPad, add Render to your Home Screen from the browser’s Share menu, then open it there to enable notifications.</p> : !supported ? <p>This browser does not support device notifications. Your updates remain available in Render.</p> : <>
      {!publicKey && <p>Device notifications are not configured yet.</p>}
      <p>{loading ? 'Checking this device…' : enabled === null ? 'Device notification status is unknown.' : enabled ? 'This device is registered. Re-enable it within 30 days to keep receiving updates.' : 'This device is not registered.'}</p>
      {!loading && enabled === null ? <button type="button" className="workspace-primary" onClick={() => { setLoading(true); setError(''); setRevision(value => value + 1) }}>Retry device check</button> : <button type="button" className="workspace-primary" disabled={busy || loading || (!enabled && !publicKey)} onClick={enabled ? disable : enable}>{busy ? 'Updating…' : enabled ? 'Disable on this device' : 'Enable notifications'}</button>}
    </>}
    {error && <p className="workspace-error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
  </section>
}
