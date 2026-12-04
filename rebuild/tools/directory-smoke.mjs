import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { loadDirectoryProfile, loadVendorCategories, saveDirectorySettings, searchDirectory } from '../src/directory/data.ts'

// Only writes to the existing synthetic development accounts. No provider,
// mail, payment, customer import, or legacy system request is made.
if (!process.argv.includes('--execute')) throw Error('Pass --execute for synthetic development profile writes')
const fixture = JSON.parse(readFileSync('../docs/private/development-test-accounts.json', 'utf8'))
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter(line => line.includes('=')).map(line => {
  const separator = line.indexOf('=')
  return [line.slice(0, separator), line.slice(separator + 1).replace(/^"|"$/g, '')]
}))
assert.equal(fixture.project, 'xdunqjoddcoygamyuhbt')
assert.equal(env.VITE_SUPABASE_URL, 'https://xdunqjoddcoygamyuhbt.supabase.co')
assert.ok(fixture.users.every(user => /^render-e2e-[a-f0-9]+-(admin|lender|realtor|vendor)@example\.com$/.test(user.email)))
const clients = {}
const examples = {
  lender: { first_name: 'Alex', last_name: 'Morgan', display_name: 'Alex Morgan · Test loan officer', company_name: 'Render Demo Lending', specialties: 'Purchase and refinance coordination', services_description: 'Synthetic demonstration of a loan officer profile. No lending services are offered by this test account.', service_area: 'Charlotte and the surrounding area' },
  realtor: { first_name: 'Jordan', last_name: 'Rivera', display_name: 'Jordan Rivera · Test realtor', company_name: 'Render Demo Realty', specialties: 'Buyer and seller representation', services_description: 'Synthetic demonstration of a realtor profile. This account is for testing only.', service_area: 'Charlotte and the surrounding area' },
  vendor: { first_name: 'Taylor', last_name: 'Brooks', display_name: 'Render Demo Home Services · Test vendor', company_name: 'Render Demo Home Services', specialties: 'Home inspections and pest inspections', services_description: 'Synthetic demonstration of multiple vendor service categories. No services are offered by this test account.', service_area: 'Charlotte and the surrounding area' },
}
const published = role => ({ directory_published: true, directory_contact_visible: true, vendor_category_slugs: role === 'vendor' ? ['home-inspection', 'pest-control'] : [] })
let vendorSettingsChanged = false
try {
  for (const role of ['lender', 'realtor', 'vendor']) {
    const user = fixture.users.find(item => item.role === role)
    assert.ok(user)
    const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    const login = await client.auth.signInWithPassword({ email: user.email, password: user.password })
    if (login.error || login.data.user?.id !== user.id) throw Error(`Synthetic ${role} sign-in failed`)
    clients[role] = { client, id: user.id }
    const profile = await client.from('profiles').update({ ...examples[role], city: 'Charlotte', state_code: 'NC', postal_code: '28202', bio: 'Synthetic Render test account for exploring the rebuilt professional directory. This is sample profile content.', business_website: 'https://example.com', business_phone: '+1 202-555-0141', license_identifier: 'TEST ONLY' }).eq('user_id', user.id).select('user_id').single()
    if (profile.error || profile.data?.user_id !== user.id) throw Error(`Synthetic ${role} profile setup failed`)
    await saveDirectorySettings(client, user.id, published(role))
  }
  const { client: realtor } = clients.realtor, { client: vendor, id: vendorId } = clients.vendor
  const categories = await loadVendorCategories(realtor)
  assert.ok(categories.some(category => category.slug === 'home-inspection'))
  const all = await searchDirectory(realtor, { query: 'render demo' })
  assert.equal(all.items.length, 3)
  const lender = await searchDirectory(realtor, { role: 'lender', query: 'alex', city: 'charlotte', state: 'nc', postalCode: '28202' })
  assert.deepEqual(lender.items.map(item => item.user_id), [clients.lender.id])
  for (const vendorCategory of ['home-inspection', 'pest-control']) {
    const result = await searchDirectory(realtor, { role: 'vendor', vendorCategory })
    assert.deepEqual(result.items.map(item => item.user_id), [vendorId])
  }
  assert.equal((await searchDirectory(realtor, { query: '%' })).total, 0)
  assert.equal((await searchDirectory(realtor, { city: 'NoSuchSyntheticCity' })).total, 0)
  const page1 = await searchDirectory(realtor, { query: 'render demo', pageSize: 1 })
  const page2 = await searchDirectory(realtor, { query: 'render demo', pageSize: 1, page: 2 })
  assert.equal(page1.total, 3); assert.equal(page2.total, 3)
  assert.notEqual(page1.items[0].user_id, page2.items[0].user_id)
  const empty = await searchDirectory(realtor, { query: 'render demo', page: 100, pageSize: 1 })
  assert.equal(empty.total, 3); assert.equal(empty.items.length, 0)
  console.log('PASS hosted name/company, role, city/state/ZIP, multiple categories, literal search and pagination')
  const nearby = await searchDirectory(realtor, { postalCode: '28202', radiusMiles: 10 })
  const wider = await searchDirectory(realtor, { postalCode: '28202', radiusMiles: 100 })
  assert.ok(nearby.items.length >= 3)
  assert.ok(nearby.items.every(item => wider.items.some(candidate => candidate.user_id === item.user_id)))
  assert.ok(nearby.items.every(item => typeof item.distance_miles === 'number' && item.distance_miles >= 0))
  await assert.rejects(searchDirectory(realtor, { postalCode: '99999', radiusMiles: 10 }), /could not find that ZIP code/)
  console.log('PASS hosted ZIP radius, approximate distance, wider-radius result preservation and unsupported ZIP recovery')
  const detail = await loadDirectoryProfile(realtor, clients.lender.id)
  assert.equal(detail?.connection_status, 'accepted')
  assert.ok(detail?.connection_id)
  assert.equal(detail?.business_website, 'https://example.com')
  assert.equal('email' in detail, false)
  const raw = await realtor.from('profiles').select('user_id').eq('user_id', vendorId)
  assert.equal(raw.error, null); assert.equal(raw.data.length, 0)
  console.log('PASS hosted profile details, current connection state, email exclusion and owner-only raw records')
  vendorSettingsChanged = true
  await saveDirectorySettings(vendor, vendorId, { ...published('vendor'), directory_contact_visible: false })
  const hiddenContact = await loadDirectoryProfile(realtor, vendorId)
  assert.equal(hiddenContact?.business_phone, null); assert.equal(hiddenContact?.business_website, null); assert.equal(hiddenContact?.license_identifier, null)
  await saveDirectorySettings(vendor, vendorId, { ...published('vendor'), directory_published: false })
  assert.equal(await loadDirectoryProfile(realtor, vendorId), null)
  assert.equal((await searchDirectory(realtor, { role: 'vendor' })).items.some(item => item.user_id === vendorId), false)
  console.log('PASS hosted contact visibility and immediate publication withdrawal')
  const anonymous = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
  assert.ok((await anonymous.rpc('search_professionals')).error)
  assert.ok((await anonymous.rpc('professional_profile', { p_user_id: vendorId })).error)
  console.log('PASS anonymous directory and profile access denied')
} catch {
  console.error('FAIL directory smoke check; inspect the named test locally. Credentials and raw responses are intentionally omitted.')
  process.exitCode = 1
} finally {
  if (vendorSettingsChanged && clients.vendor) {
    try { await saveDirectorySettings(clients.vendor.client, clients.vendor.id, published('vendor')) }
    catch { console.error('FAIL restoring synthetic vendor publication'); process.exitCode = 1 }
  }
  for (const { client } of Object.values(clients)) await client.auth.signOut({ scope: 'local' })
}
