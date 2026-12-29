import { setTimeout } from 'node:timers/promises'

const url = new URL('/api/ready', process.env.APP_ORIGIN)
const maxAttempts = 31

async function isReady() {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) })
    return response.ok && (await response.json())?.status === 'ok'
  } catch {
    return false
  }
}

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  if (await isReady()) break
  if (attempt < maxAttempts) await setTimeout(2000)
  else process.exitCode = 1
}
