export type HabitWrite = { title: string; detail: string | null }
export type HabitEntryWrite = { date: string; status: 'completed' | 'skipped' }

export function parseHabitWrite(body: unknown): HabitWrite | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return

  const fields = body as Record<string, unknown>
  if (typeof fields.title !== 'string') return
  if (fields.detail != null && typeof fields.detail !== 'string') return

  const title = fields.title.trim()
  const detail = fields.detail?.trim() || null
  if (!title || title.length > 80 || /[\r\n\u2028\u2029]/.test(title) || title.includes('\0')) return
  if (detail && (detail.length > 500 || detail.includes('\0'))) return

  return { title, detail }
}

export function isHabitId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

export function parseHabitEntryWrite(body: unknown): HabitEntryWrite | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return
  const { date, status } = body as Record<string, unknown>
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return
  const calendarDate = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) return
  if (status !== 'completed' && status !== 'skipped') return
  return { date, status }
}
