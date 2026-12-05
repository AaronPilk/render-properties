import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dollarsToCents, loadMarkets, marketHistory, money, newMarket, normalizeMarket, saveMarket } from './data'
import type { Market, MarketDraft, MarketFields } from './data'
import './marketplace.css'

const moneyFields = [
  ['loPriceCents', 'Loan officer lead price'], ['realtorPriceCents', 'Realtor lead price'],
  ['minimumPurchaseCents', 'Minimum purchase'], ['lowBalanceAlertCents', 'Low-balance alert'],
  ['targetAcquisitionCostCents', 'Target cost to acquire a lead'], ['realtorAcquisitionCeilingCents', 'Realtor acquisition ceiling'],
] as const
type MoneyKey = typeof moneyFields[number][0]
type Amounts = Record<MoneyKey, string>
const amountsFor = (market: MarketFields): Amounts => Object.fromEntries(moneyFields.map(([key]) => [key, (market[key] / 100).toFixed(2)])) as Amounts
const editMarket = (market: Market): MarketDraft => ({ ...market, expectedVersion: market.version, changeReason: '' })

export function MarketSettings({ client }: { client: SupabaseClient }) {
  const [markets, setMarkets] = useState<Market[] | null>(null)
  const [draft, setDraft] = useState<MarketDraft>(newMarket)
  const [amounts, setAmounts] = useState<Amounts>(() => amountsFor(newMarket()))
  const [history, setHistory] = useState<Market[] | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [reload, setReload] = useState(0)
  const title = useRef<HTMLHeadingElement>(null)
  const saveNotice = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    let active = true
    loadMarkets(client, true).then(rows => { if (active) { setMarkets(rows); setError('') } }, () => { if (active) setError('Market settings could not be loaded. Try again.') })
    return () => { active = false }
  }, [client, reload])
  useEffect(() => {
    let active = true
    if (draft.id) marketHistory(client, draft.id).then(rows => { if (active) setHistory(rows) }, () => { if (active) setHistoryError('Saved version history could not be loaded.') })
    return () => { active = false }
  }, [client, draft.id, draft.expectedVersion])
  function choose(value: MarketDraft) {
    setDraft(value); setAmounts(amountsFor(value)); setError(''); setNotice(''); setUncertain(false); setHistory(null); setHistoryError('')
    requestAnimationFrame(() => title.current?.focus())
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || uncertain) return
    let payload: MarketDraft
    try { payload = normalizeMarket({ ...draft, ...Object.fromEntries(moneyFields.map(([key]) => [key, dollarsToCents(amounts[key])])) }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Check the market settings.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const saved = await saveMarket(client, payload)
      setHistory(null); setHistoryError('')
      setDraft(editMarket(saved)); setAmounts(amountsFor(saved))
      setMarkets(current => [...(current ?? []).filter(market => market.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)))
      setNotice(`Saved ${saved.name}, version ${saved.version}. Earlier versions are preserved.`)
      requestAnimationFrame(() => saveNotice.current?.focus({ preventScroll: true }))
    } catch { setUncertain(true); setError('This save could not be confirmed. Another administrator may have changed the market. Reload its saved settings before trying again.') }
    finally { setBusy(false) }
  }
  function field<K extends keyof MarketDraft>(key: K, value: MarketDraft[K]) { setDraft(current => ({ ...current, [key]: value })); setNotice('') }
  async function reloadSaved() {
    setBusy(true)
    try { const rows = await loadMarkets(client, true); setMarkets(rows); const saved = rows.find(item => item.id === draft.id); choose(saved ? editMarket(saved) : newMarket()) }
    catch { setError('The latest settings could not be loaded. Please try again.') }
    finally { setBusy(false) }
  }
  return <section className="marketplace-panel marketplace-admin" aria-labelledby="marketplace-settings-title">
    <h2 id="marketplace-settings-title">Market settings</h2><p>Add markets nationwide and manage prices, hours and availability. Saving a market does not start an advertising campaign or enable payments.</p>
    {markets === null ? <><p role={error ? 'alert' : 'status'}>{error || 'Loading market settings…'}</p>{error && <button type="button" onClick={() => setReload(n => n + 1)}>Try again</button>}</> : <>
      <div className="marketplace-market-list">{markets.map(market => <button type="button" className="marketplace-secondary" disabled={busy} aria-pressed={draft.id === market.id} key={market.id} onClick={() => choose(editMarket(market))}><strong>{market.name}</strong><span>{market.active ? 'Available' : 'Inactive'} · Version {market.version}</span></button>)}<button type="button" disabled={busy} onClick={() => choose(newMarket())}>Add a market</button></div>
      <form className="marketplace-form" onSubmit={submit}><h3 ref={title} tabIndex={-1}>{draft.id ? `Edit ${draft.name}` : 'New market'}</h3>
        <fieldset disabled={busy || uncertain}><legend>Coverage and availability</legend><div className="marketplace-grid">
          <label>Market name<input required maxLength={120} value={draft.name} onChange={e => field('name', e.target.value)} /></label>
          <label>Market code<input required maxLength={40} pattern="[A-Za-z0-9_-]+" value={draft.code} onChange={e => field('code', e.target.value)} /></label>
          <label className="marketplace-wide">Coverage reference<input required maxLength={2000} placeholder="Approved DMA boundary source and version" value={draft.boundaryReference} onChange={e => field('boundaryReference', e.target.value)} /><small>Record the boundary source this market uses. Automatic geographic routing will use the approved boundary data when connected.</small></label>
          <label>Operating time zone<input required list="marketplace-time-zones" maxLength={100} placeholder="America/New_York" value={draft.timeZone} onChange={e => field('timeZone', e.target.value)} /><datalist id="marketplace-time-zones">{['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'].map(zone => <option key={zone} value={zone} />)}</datalist><small>Choose one operating time zone even when the market spans time zones.</small></label>
        </div><label className="marketplace-attestation"><input type="checkbox" checked={draft.active} onChange={e => field('active', e.target.checked)} /><span>Make this market available for professional selection.</span></label></fieldset>
        <fieldset disabled={busy || uncertain}><legend>Prices and advertising limits</legend><div className="marketplace-grid">{moneyFields.map(([key, label]) => <label key={key}>{label} (USD)<input required inputMode="decimal" value={amounts[key]} onChange={e => { setAmounts(current => ({ ...current, [key]: e.target.value })); setNotice('') }} /></label>)}</div><p className="marketplace-hint">Realtor acquisition must stay below the Realtor selling price and never exceed $35. Budgets and actual campaign approvals are managed separately. Zero-balance notices are additional to the low-balance alert.</p><p className="marketplace-note">Each save creates a new settings version. Previously purchased terms must retain their original version. Dollar-balance accounting is awaiting approval; purchasing remains closed.</p></fieldset>
        <fieldset disabled={busy || uncertain}><legend>Hours and duplicate protection</legend><div className="marketplace-grid"><label>Calls and texts open<input required type="time" value={draft.opensAt} onChange={e => field('opensAt', e.target.value)} /></label><label>Calls and texts close<input required type="time" value={draft.closesAt} onChange={e => field('closesAt', e.target.value)} /></label><label>Duplicate protection (elapsed days)<input required type="number" min={1} max={365} step={1} value={draft.duplicateWindowDays} onChange={e => field('duplicateWindowDays', Number(e.target.value))} /></label></div><p className="marketplace-hint">When lead intake opens, forms will be accepted 24/7 and qualified overnight forms assigned immediately. Form notification texts will wait until 9 AM local time or the configured opening, whichever is later. Protection changes apply to new assignments.</p></fieldset>
        <label>Reason for this change<input required disabled={busy || uncertain} maxLength={500} value={draft.changeReason} onChange={e => field('changeReason', e.target.value)} /></label>
        {error && <p className="marketplace-error" role="alert">{error}</p>}{notice && <p ref={saveNotice} tabIndex={-1} className="marketplace-notice" role="status">{notice}</p>}
        <div className="marketplace-actions"><button type="submit" disabled={busy || uncertain}>{busy ? 'Saving…' : 'Save market settings'}</button>{uncertain && <button type="button" className="marketplace-secondary" disabled={busy} onClick={reloadSaved}>Reload saved settings</button>}</div>
      </form>
      {draft.id && <details className="marketplace-history"><summary>Saved settings history</summary>{historyError ? <p role="alert">{historyError}</p> : history === null ? <p role="status">Loading history…</p> : <ol>{history.map(version => <li key={version.version}><strong>Version {version.version}</strong><p>{new Date(version.updatedAt).toLocaleString()} · LO {money(version.loPriceCents)} · Realtor {money(version.realtorPriceCents)} · Minimum {money(version.minimumPurchaseCents)}</p><p>{version.changeReason}</p></li>)}</ol>}</details>}
    </>}
  </section>
}
