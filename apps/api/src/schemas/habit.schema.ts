export type HabitWrite = { title: string; detail: string | null }
export type HabitStatus = 'active' | 'paused' | 'archived'
export type HabitEntryWrite = { date: string; status: 'completed' | 'skipped' }

export function validateHabitWrite(body: unknown): {
  value: HabitWrite | undefined
  titleError: string
  detailError: string
} {
  const invalidTitle = 'Enter a single-line title of 1–80 characters.'
  const invalidDetail = 'Enter up to 500 characters without null characters.'
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return { value: undefined, titleError: invalidTitle, detailError: '' }

  const fields = body as Record<string, unknown>
  const title = typeof fields.title === 'string' ? fields.title.trim() : ''
  const rawDetail = typeof fields.detail === 'string' ? fields.detail.trim() : ''
  const detail = rawDetail || null
  const titleError = typeof fields.title !== 'string' || !title || title.length > 80 ||
    /[\r\n\u2028\u2029]/.test(title) || title.includes('\0') ? invalidTitle : ''
  const detailError = fields.detail != null && typeof fields.detail !== 'string' ||
    !!detail && (detail.length > 500 || detail.includes('\0')) ? invalidDetail : ''

  return {
    value: titleError || detailError ? undefined : { title, detail },
    titleError,
    detailError,
  }
}

export function isHabitId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

export function parseHabitStatus(value: unknown): HabitStatus | undefined {
  return value === 'active' || value === 'paused' || value === 'archived' ? value : undefined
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
