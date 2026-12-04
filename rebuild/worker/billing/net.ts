/** Read only a bounded JSON body; provider/API failures never expose contents. */
export async function boundedJson(response: Response, limit: number): Promise<unknown> {
  const length = response.headers.get('content-length')
  if (length && (!/^\d+$/.test(length) || Number(length) > limit)) throw new Error('Response unavailable')
  if (!response.body) throw new Error('Response unavailable')
  const reader = response.body.getReader(), chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.length
      if (size > limit) { await reader.cancel(); throw new Error('Response unavailable') }
      chunks.push(part.value)
    }
  } finally { reader.releaseLock() }
  const raw = new Uint8Array(size); let offset = 0
  for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.length }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(raw)) as unknown
}
