import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PushSettings } from './PushSettings'

/** Only a public application-server key is returned by this endpoint. */
export function PushPreferences({ client }: { client: SupabaseClient }) {
  const [key, setKey] = useState<string>()
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    async function load() {
      try {
        const response = await fetch('/api/push/config', { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) throw new Error('Unavailable')
        const config: unknown = await response.json()
        if (!config || typeof config !== 'object' || !('enabled' in config) || typeof config.enabled !== 'boolean') throw new Error('Invalid configuration')
        const publicKey = config.enabled && 'publicKey' in config && typeof config.publicKey === 'string' && /^[A-Za-z0-9_-]{87}$/.test(config.publicKey) ? config.publicKey : undefined
        if (config.enabled && !publicKey) throw new Error('Invalid configuration')
        if (active) { setKey(publicKey); setStatus('ready') }
      } catch { if (active) setStatus('error') }
    }
    void load()
    return () => { active = false; controller.abort() }
  }, [revision])
  return <>
    {status === 'loading' && <p role="status">Loading notification settings…</p>}
    {status === 'error' && <div role="alert"><p>Notification settings could not load.</p><button className="workspace-primary" onClick={() => { setStatus('loading'); setRevision(value => value + 1) }}>Try again</button></div>}
    {status !== 'loading' && <PushSettings client={client} publicKey={status === 'ready' ? key : undefined} />}
  </>
}
