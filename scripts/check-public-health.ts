import { setTimeout } from 'node:timers/promises'

const url = new URL('/api/health', process.env.APP_ORIGIN)
const maxAttempts = 6

async function isHealthy() {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) })
    return response.ok && (await response.json())?.status === 'ok'
  } catch {
    return false
  }
}

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  if (await isHealthy()) break
  if (attempt < maxAttempts) await setTimeout(2000)
  else process.exitCode = 1
}
