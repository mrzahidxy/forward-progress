export function canonicalTimezone(timezone: string) {
  try {
    const canonical = new Intl.DateTimeFormat('en', { timeZone: timezone }).resolvedOptions().timeZone
    return /^[+-]/.test(canonical) ? undefined : canonical
  } catch {
    return undefined
  }
}
