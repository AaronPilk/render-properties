/** Communication windows apply to live transfers and outbound texts, not forms. */
export const LIVE_CALL_ANSWER_WINDOW_SECONDS = 30

export type CommunicationHoursInput = {
  nowMs: number
  timeZone: string
  opensAt?: string
  closesAt?: string
}

export type CommunicationHoursResult = {
  valid: boolean
  isOpen: boolean
  nextOpensAtMs: number | null
}

const closed: CommunicationHoursResult = { valid: false, isOpen: false, nextOpensAtMs: null }

function minutes(value: unknown): number | null {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
}

/** Find the next real occurrence of the configured opening in the market's timezone.
 * Scanning actual instants preserves DST gaps and repeated local times. If the clock
 * jumps into the window, opening occurs at the first real instant inside it.
 */
export function getCommunicationHours(input: CommunicationHoursInput): CommunicationHoursResult {
  if (!input || !Number.isSafeInteger(input.nowMs) || !Number.isFinite(new Date(input.nowMs).getTime()) ||
      typeof input.timeZone !== 'string' || !input.timeZone.trim() || input.timeZone !== input.timeZone.trim() || /^[+-]/.test(input.timeZone)) return { ...closed }
  const opening = minutes(input.opensAt === undefined ? '09:00' : input.opensAt)
  const closing = minutes(input.closesAt === undefined ? '19:00' : input.closesAt)
  if (opening === null || closing === null || opening >= closing) return { ...closed }
  try {
    const clock = new Intl.DateTimeFormat('en-US', { timeZone: input.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    const localMinute = (timestamp: number) => {
      const parts = clock.formatToParts(timestamp)
      const hour = Number(parts.find((part) => part.type === 'hour')?.value)
      const minute = Number(parts.find((part) => part.type === 'minute')?.value)
      if (!Number.isInteger(hour) || !Number.isInteger(minute)) throw new Error('Invalid local clock')
      return hour * 60 + minute
    }
    const nowLocal = localMinute(input.nowMs)
    if (nowLocal >= opening && nowLocal < closing) return { valid: true, isOpen: true, nextOpensAtMs: null }
    const firstMinute = Math.floor(input.nowMs / 60000) * 60000 + 60000
    // Three days covers normal daily openings including a skipped calendar day.
    for (let i = 0; i < 3 * 24 * 60; i++) {
      const candidate = firstMinute + i * 60000
      const candidateLocal = localMinute(candidate)
      if (candidateLocal >= opening && candidateLocal < closing) return { valid: true, isOpen: false, nextOpensAtMs: candidate }
    }
  } catch {
    // Invalid time zones and dates cannot allow outbound communications.
  }
  return { ...closed }
}
