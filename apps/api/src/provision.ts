import { connectDatabase, databaseUrl } from './db/index.js'
import { hashPassword, normalizeEmail, validEmail } from './utils/password.js'
import { canonicalTimezone } from './utils/timezone.js'

const email = normalizeEmail(process.argv[2] ?? '')
const timezone = process.argv[3] ?? ''

if (!validEmail(email) || !timezone || !process.stdin.isTTY) {
  console.error('Run from an interactive terminal: npm run account:create -- email@example.com Asia/Dhaka')
  process.exit(1)
}

const normalizedTimezone = canonicalTimezone(timezone)
if (!normalizedTimezone) {
  console.error('Supply a valid IANA timezone, such as Asia/Dhaka or UTC.')
  process.exit(1)
}

function readPassword(prompt: string): Promise<string> {
  process.stdout.write(prompt)
  process.stdin.setRawMode(true)
  process.stdin.setEncoding('utf8')
  return new Promise((resolve, reject) => {
    let password = ''
    function onData(data: string) {
      for (const character of data) {
        if (character === '\u0003' || character === '\r' || character === '\n') {
          process.stdin.off('data', onData)
          process.stdin.setRawMode(false)
          process.stdin.pause()
          process.stdout.write('\n')
          if (character === '\u0003') reject(new Error('Cancelled.'))
          else resolve(password)
          return
        }
        if (character === '\b' || character === '\u007f') password = Array.from(password).slice(0, -1).join('')
        else if (character >= ' ') password += character
      }
    }
    process.stdin.on('data', onData)
    process.stdin.resume()
  })
}

try {
  const password = await readPassword('Password (hidden): ')
  if (password.length < 12 || password.length > 128) throw new Error('Use 12–128 characters.')
  if (password !== await readPassword('Confirm password (hidden): ')) throw new Error('Passwords do not match.')

  const db = connectDatabase(databaseUrl())
  const { count } = await hashPassword(password)
    .then(passwordHash => db.account.createMany({
      data: [{ email, timezone: normalizedTimezone, passwordHash }],
      skipDuplicates: true,
    }))
    .finally(() => db.$disconnect())
    .catch(() => {
      throw new Error('Account provisioning failed. Check database connectivity and migrations.')
    })
  if (count === 0) throw new Error('That account already exists.')
  console.log('Account created.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Account provisioning failed.')
  process.exitCode = 1
}
