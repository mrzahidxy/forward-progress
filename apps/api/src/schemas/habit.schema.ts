export type HabitWrite = { title: string; detail: string | null }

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
