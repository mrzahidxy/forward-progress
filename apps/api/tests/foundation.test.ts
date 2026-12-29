import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/db/index.js'
import { hashPassword } from '../src/utils/password.js'

test('Foundation on PostgreSQL', async t => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a disposable local PostgreSQL database named forward_test.')
  const database = new URL(process.env.TEST_DATABASE_URL)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) && database.pathname === '/forward_test',
    'Integration tests require a disposable local database named forward_test.')

  const prismaCli = fileURLToPath(new URL('./build/index.js', import.meta.resolve('prisma/package.json')))
  const migrationEnv = { ...process.env, DATABASE_URL: database.toString() }
  for (let run = 0; run < 2; run++) {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], { env: migrationEnv, stdio: 'inherit' })
  }

  const db = connectDatabase(database.href)
  const fixtureIds: string[] = []
  t.after(async () => {
    try {
      if (fixtureIds.length) {
        await db.$transaction([
          db.habit.deleteMany({ where: { accountId: { in: fixtureIds } } }),
          db.account.deleteMany({ where: { id: { in: fixtureIds } } }),
        ])
      }
    } finally {
      await db.$disconnect()
    }
  })

  const prefix = randomUUID()
  const password = 'test-fixture-passphrase'
  const passwordHash = await hashPassword(password)
  const select = { id: true, email: true } as const
  const [owner, other] = await db.$transaction([
    db.account.create({ select, data: { email: `owner-${prefix}@example.test`, passwordHash, timezone: 'Asia/Dhaka' } }),
    db.account.create({ select, data: { email: `other-${prefix}@example.test`, passwordHash, timezone: 'UTC' } }),
  ])
  fixtureIds.push(owner.id, other.id)
  await db.habit.createMany({ data: [
    { accountId: owner.id, title: 'Owner habit' },
    { accountId: other.id, title: 'Other habit' },
  ] })

  const origin = 'https://forward.example.test'
  let habitNow = new Date('2026-12-10T17:59:59Z')
  const server = createServer(createApp(db, { origin, secure: true, now: () => habitNow })).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}/api`
  const send = (path: string, init?: RequestInit) => fetch(`${base}${path}`, init)
  const signIn = (email: string, suppliedPassword = password, suppliedOrigin = origin) => send('/session', {
    method: 'POST', headers: { origin: suppliedOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: suppliedPassword }),
  })
  const register = (body: unknown, suppliedOrigin = origin) => send('/accounts', {
    method: 'POST', headers: { origin: suppliedOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

  await t.test('startup and protected reads', async () => {
    const health = await send('/health')
    assert.equal(health.status, 200)
    assert.deepEqual(await health.json(), { status: 'ok' })
    const readiness = await send('/ready')
    assert.equal(readiness.status, 200)
    assert.deepEqual(await readiness.json(), { status: 'ok' })
    assert.equal((await send('/session')).status, 401)
    assert.equal((await send('/habits')).status, 401)
    assert.equal((await send('/habits?include=account')).status, 401)
  })

  await t.test('API routing preserves JSON errors', async () => {
    const missing = await send('/missing', { headers: { 'X-Request-Id': 'client-supplied-id' } })
    assert.equal(missing.status, 404)
    const requestId = missing.headers.get('x-request-id') ?? ''
    assert.match(requestId, /^[0-9a-f-]{36}$/)
    assert.deepEqual(await missing.json(), { error: 'Page not found.' })

    const invalid = await send('/session', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{',
    })
    assert.equal(invalid.status, 400)
    const invalidRequestId = invalid.headers.get('x-request-id') ?? ''
    assert.match(invalidRequestId, /^[0-9a-f-]{36}$/)
    assert.notEqual(invalidRequestId, requestId)
    assert.deepEqual(await invalid.json(), { error: 'Invalid request.' })
  })

  await t.test('sign-in checks origin, credentials, and session cookie attributes', async () => {
    assert.equal((await signIn(owner.email, password, 'https://unrelated.example.test')).status, 403)
    const badPassword = await signIn(owner.email, 'wrong-fixture-password')
    const badEmail = await signIn(`unknown-${prefix}@example.test`)
    assert.equal(badPassword.status, 401)
    assert.equal(badEmail.status, 401)
    assert.deepEqual(await badPassword.json(), await badEmail.json())

    const signedIn = await signIn(` ${owner.email.toUpperCase()} `)
    assert.equal(signedIn.status, 200)
    assert.equal(signedIn.headers.get('cache-control'), 'no-store')
    const cookie = signedIn.headers.get('set-cookie') ?? ''
    assert.match(cookie, /^__Host-forward=[A-Za-z0-9_-]{43};/)
    for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=604800']) {
      assert.ok(cookie.includes(`; ${attribute}`))
    }
    assert.doesNotMatch(cookie, /; Domain=/i)
    assert.deepEqual(await signedIn.json(), { account: { ...owner, timezone: 'Asia/Dhaka' } })
  })

  await t.test('registration validates input and atomically creates an account with a session', async () => {
    const valid = { email: `registered-${prefix}@example.test`, password, timezone: 'UTC' }
    const invalidBodies = [
      { ...valid, email: 'not-an-email' },
      { ...valid, password: 'short' },
      { ...valid, password: 'x'.repeat(129) },
      { ...valid, timezone: 'Not/A_Timezone' },
      null,
    ]
    for (const body of invalidBodies) {
      const invalid = await register(body)
      assert.equal(invalid.status, 400)
    }
    assert.equal(await db.account.count({ where: { email: valid.email } }), 0)
    assert.equal((await register(valid, 'https://unrelated.example.test')).status, 403)
    assert.equal(await db.account.count({ where: { email: valid.email } }), 0)

    const created = await register({ ...valid, email: ` ${valid.email.toUpperCase()} ` })
    assert.equal(created.status, 201)
    assert.equal(created.headers.get('cache-control'), 'no-store')
    const cookie = created.headers.get('set-cookie') ?? ''
    assert.match(cookie, /^__Host-forward=[A-Za-z0-9_-]{43};/)
    for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=604800']) {
      assert.ok(cookie.includes(`; ${attribute}`))
    }
    assert.doesNotMatch(cookie, /; Domain=/i)
    const registration = await created.json()
    assert.deepEqual(Object.keys(registration), ['account'])
    assert.equal(registration.account.email, valid.email)
    assert.equal(registration.account.timezone, 'UTC')
    const createdAccount = await db.account.findUnique({ where: { email: valid.email }, select: { id: true } })
    assert.ok(createdAccount)
    fixtureIds.push(createdAccount.id)
    const rawToken = cookie.match(/^__Host-forward=([^;]+)/)?.[1]
    assert.ok(rawToken)
    const storedSession = await db.session.findUnique({ where: { tokenHash: createHash('sha256').update(rawToken).digest('hex') } })
    assert.ok(storedSession)
    assert.notEqual(storedSession.tokenHash, rawToken)
    assert.equal(storedSession.accountId, createdAccount.id)
    assert.equal(storedSession.expiresAt.getTime() - Date.now() > 6 * 24 * 60 * 60 * 1000, true)
    const authenticated = await send('/session', { headers: { cookie: cookie.split(';')[0] } })
    assert.equal(authenticated.status, 200)
    assert.deepEqual(await authenticated.json(), registration)

    const duplicate = await register(valid)
    assert.equal(duplicate.status, 409)
    assert.deepEqual(await duplicate.json(), { error: 'Unable to create an account with these details.' })
  })

  await t.test('concurrent registrations for a normalized email create only one account and session', async () => {
    const email = `racing-${prefix}@example.test`
    const attempts = await Promise.all([
      register({ email, password, timezone: 'UTC' }),
      register({ email: ` ${email.toUpperCase()} `, password, timezone: 'UTC' }),
    ])
    assert.deepEqual(attempts.map(response => response.status).sort(), [201, 409])
    const account = await db.account.findUnique({ where: { email }, select: { id: true } })
    assert.ok(account)
    fixtureIds.push(account.id)
    assert.equal(await db.account.count({ where: { email } }), 1)
    assert.equal(await db.session.count({ where: { accountId: account.id } }), 1)
  })

  await t.test('local demo seeding is repeatable and does not print its password', async () => {
    const email = `seed-${prefix}@example.test`
    const seedCommand = fileURLToPath(new URL('../src/seed.ts', import.meta.url))
    const seedEnvironment = {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      NODE_ENV: 'test',
      APP_ORIGIN: 'http://localhost:5173',
      SEED_EMAIL: email,
      SEED_PASSWORD: password,
      SEED_TIMEZONE: 'UTC',
    }
    const firstOutput = execFileSync(process.execPath, ['--import', 'tsx', seedCommand], { env: seedEnvironment }).toString()
    assert.doesNotMatch(firstOutput, new RegExp(password))
    const account = await db.account.findUnique({ where: { email }, select: { id: true, timezone: true } })
    assert.ok(account)
    fixtureIds.push(account.id)
    assert.equal(account.timezone, 'UTC')
    assert.deepEqual((await db.habit.findMany({ where: { accountId: account.id }, orderBy: { title: 'asc' }, select: { title: true } })).map(habit => habit.title), [
      'Make room for reading',
      'Move my body',
      'Plan a new recipe',
      'Practice guitar',
      'Take a quiet moment',
    ])

    execFileSync(process.execPath, ['--import', 'tsx', seedCommand], { env: seedEnvironment, stdio: 'pipe' })
    assert.equal(await db.habit.count({ where: { accountId: account.id } }), 5)
    assert.equal(await db.session.count({ where: { accountId: account.id } }), 0)
  })

  await t.test('two sessions can only read their own habits and sign-out revokes the session', async () => {
    const ownerCookie = (await signIn(owner.email)).headers.get('set-cookie')!.split(';')[0]
    const otherCookie = (await signIn(other.email)).headers.get('set-cookie')!.split(';')[0]
    // Supplying another account ID cannot change the server-derived owner.
    const scopedHabits = (cookie: string, accountId: string) => send(`/habits?accountId=${accountId}`, { headers: { cookie } })
    const own = await scopedHabits(ownerCookie, other.id)
    const theirs = await scopedHabits(otherCookie, owner.id)
    assert.equal(own.status, 200)
    assert.equal(theirs.status, 200)
    const ownList = await own.json()
    const otherList = await theirs.json()
    assert.deepEqual(Object.keys(ownList), ['habits'])
    assert.deepEqual(ownList.habits.map((habit: { title: string }) => habit.title), ['Owner habit'])
    assert.deepEqual(otherList.habits.map((habit: { title: string }) => habit.title), ['Other habit'])

    const snapshot = await send(`/habits?include=account&accountId=${other.id}`, { headers: { cookie: ownerCookie } })
    assert.equal(snapshot.status, 200)
    assert.deepEqual(await snapshot.json(), { account: { ...owner, timezone: 'Asia/Dhaka' }, habits: ownList.habits })
    const otherSnapshot = await send(`/habits?include=account&accountId=${owner.id}`, { headers: { cookie: otherCookie } })
    assert.equal(otherSnapshot.status, 200)
    assert.deepEqual(await otherSnapshot.json(), { account: { ...other, timezone: 'UTC' }, habits: otherList.habits })

    const rotated = await send('/session', {
      method: 'POST', headers: { origin, cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ email: owner.email, password }),
    })
    assert.equal(rotated.status, 200)
    const rotatedCookie = rotated.headers.get('set-cookie')!.split(';')[0]
    assert.notEqual(rotatedCookie, ownerCookie)
    assert.equal((await send('/session', { headers: { cookie: ownerCookie } })).status, 401)
    assert.equal((await send('/session', { headers: { cookie: rotatedCookie } })).status, 200)
    const logout = await send('/session', { method: 'DELETE', headers: { origin, cookie: rotatedCookie } })
    assert.equal(logout.status, 204)
    assert.equal((await send('/session', { headers: { cookie: rotatedCookie } })).status, 401)
    assert.equal((await send('/session', { headers: { cookie: otherCookie } })).status, 200)

    const tokenHash = createHash('sha256').update(otherCookie.split('=')[1]).digest('hex')
    await db.session.update({ where: { tokenHash }, data: { expiresAt: new Date(0) } })
    assert.equal((await send('/habits', { headers: { cookie: otherCookie } })).status, 401)
  })

  const freshCookie = async (email: string) => {
    const response = await signIn(email)
    assert.equal(response.status, 200)
    const cookie = response.headers.get('set-cookie')
    assert.ok(cookie)
    return cookie.split(';')[0]
  }
  const writeHabit = (method: 'POST' | 'PUT', path: string, body: unknown, cookie?: string, suppliedOrigin = origin) => send(path, {
    method,
    headers: { origin: suppliedOrigin, 'content-type': 'application/json', ...(cookie && { cookie }) },
    body: JSON.stringify(body),
  })
  const storedHabits = () => db.habit.findMany({
    where: { accountId: { in: [owner.id, other.id] } },
    orderBy: { id: 'asc' },
    select: { id: true, accountId: true, title: true, detail: true, status: true },
  })
  const ownerCookie = await freshCookie(owner.email)
  const otherCookie = await freshCookie(other.email)

  await t.test('creates and edits an owned habit', async () => {
    const cookie = ownerCookie
    const created = await writeHabit('POST', '/habits', { accountId: other.id, title: ' Read ', detail: ' First line\nSecond line ' }, cookie)
    assert.equal(created.status, 201)
    const body = await created.json()
    const { id } = body.habit
    assert.match(id, /^[0-9a-f-]{36}$/i)
    assert.deepEqual(body, { habit: { id, title: 'Read', detail: 'First line\nSecond line', status: 'active' } })
    assert.deepEqual((await storedHabits()).find(habit => habit.id === id), { ...body.habit, accountId: owner.id })

    const edited = await writeHabit('PUT', `/habits/${id}`, { accountId: other.id, title: ' Read more ', detail: ' Ten pages ' }, cookie)
    assert.equal(edited.status, 200)
    const habit = { id, title: 'Read more', detail: 'Ten pages', status: 'active' }
    assert.deepEqual(await edited.json(), { habit })
    const list = await send('/habits', { headers: { cookie } })
    assert.equal(list.status, 200)
    assert.deepEqual((await list.json()).habits.find((row: { id: string }) => row.id === id), habit)
    assert.deepEqual((await storedHabits()).find(row => row.id === id), { ...habit, accountId: owner.id })

    const duplicate = await writeHabit('POST', '/habits', { title: habit.title }, cookie)
    assert.equal(duplicate.status, 201)
    const duplicateBody = await duplicate.json()
    assert.notEqual(duplicateBody.habit.id, id)
    assert.deepEqual(duplicateBody, { habit: { id: duplicateBody.habit.id, title: habit.title, detail: null, status: 'active' } })
  })

  await t.test('clears optional detail on replacement', async () => {
    const cookie = ownerCookie
    const created = await writeHabit('POST', '/habits', { title: 'Walk' }, cookie)
    assert.equal(created.status, 201)
    const { habit } = await created.json()
    assert.equal(habit.detail, null)
    for (const detail of [null, '', ' \n\t ', undefined]) {
      await db.habit.update({ where: { id: habit.id }, data: { detail: 'Outside' } })
      const edited = await writeHabit('PUT', `/habits/${habit.id}`, { title: 'Walk', detail }, cookie)
      assert.equal(edited.status, 200)
      assert.deepEqual(await edited.json(), { habit: { id: habit.id, title: 'Walk', detail: null, status: 'active' } })
      assert.equal((await db.habit.findUniqueOrThrow({ where: { id: habit.id } })).detail, null)
    }
  })

  await t.test('rejects invalid habit writes without changing either account', async () => {
    const cookie = ownerCookie
    const title = '😀'.repeat(40)
    const detail = 'x'.repeat(500)
    const boundary = { title: ` ${title} `, detail: ` ${detail} ` }
    const created = await writeHabit('POST', '/habits', boundary, cookie)
    assert.equal(created.status, 201)
    const { habit: { id } } = await created.json()
    const editPath = `/habits/${id}`
    const edited = await writeHabit('PUT', editPath, boundary, cookie)
    assert.equal(edited.status, 200)
    assert.deepEqual(await edited.json(), { habit: { id, title, detail, status: 'active' } })
    const before = await storedHabits()
    const invalidBodies = [
      { title: title + 'a' },
      { title, detail: detail + 'x' },
      {},
      { title: ' \t\n ' },
      { title: 123 },
      { title: 'Read\nmore' },
      { title: 'Read\u2028more' },
      { title, detail: false },
      { title: 'Read\0more' },
      { title, detail: 'Read\0more' },
      null,
      [],
    ]
    for (const body of invalidBodies) {
      for (const [method, path] of [['POST', '/habits'], ['PUT', editPath]] as const) {
        const rejected = await writeHabit(method, path, body, cookie)
        assert.equal(rejected.status, 400, `${method} body ${JSON.stringify(body)}`)
        assert.match((await rejected.json()).error, /\S/)
      }
    }
    for (const id of ['invalid-id', '%ZZ']) {
      const malformed = await writeHabit('PUT', `/habits/${id}`, { title }, cookie)
      assert.equal(malformed.status, 400, `malformed habit ID ${id}`)
      assert.match((await malformed.json()).error, /\S/)
    }
    assert.deepEqual(await storedHabits(), before)
  })

  await t.test('denies foreign and missing habit edits identically', async () => {
    const before = await storedHabits()
    const original = before.find(habit => habit.accountId === owner.id && habit.title === 'Owner habit')
    assert.ok(original)
    for (const id of [original.id, randomUUID()]) {
      const rejected = await writeHabit('PUT', `/habits/${id}`, { title: 'Different title', accountId: owner.id }, otherCookie)
      assert.equal(rejected.status, 404)
      assert.deepEqual(await rejected.json(), { error: 'Habit not found.' })
    }
    assert.deepEqual(await storedHabits(), before)
    const own = await send('/habits', { headers: { cookie: ownerCookie } })
    assert.equal(own.status, 200)
    assert.deepEqual((await own.json()).habits.find((habit: { id: string }) => habit.id === original.id), {
      id: original.id, title: original.title, detail: original.detail, status: 'active',
    })
  })

  await t.test('rejects stale account expectations before writing habits', async () => {
    const before = await storedHabits()
    const otherHabit = before.find(habit => habit.accountId === other.id)
    assert.ok(otherHabit)
    const editPath = `/habits/${otherHabit.id}`
    const body = { title: 'Draft from another account' }
    const writeWithExpectation = (method: 'POST' | 'PUT', path: string, expectedAccountId: string) => send(path, {
      method,
      headers: { origin, 'content-type': 'application/json', cookie: otherCookie, 'x-expected-account-id': expectedAccountId },
      body: JSON.stringify(body),
    })
    for (const [method, path] of [['POST', '/habits'], ['PUT', editPath]] as const) {
      const rejected = await writeWithExpectation(method, path, owner.id)
      assert.deepEqual(await storedHabits(), before, `${method} must leave both accounts unchanged`)
      assert.equal(rejected.status, 409)
      assert.deepEqual(await rejected.json(), { error: 'The signed-in account changed. Review your habits before saving.' })
    }

    const created = await writeWithExpectation('POST', '/habits', other.id)
    assert.equal(created.status, 201)
    const { habit } = await created.json()
    assert.deepEqual((await storedHabits()).find(row => row.id === habit.id), {
      id: habit.id, accountId: other.id, title: body.title, detail: null, status: 'active',
    })
    const edited = await writeWithExpectation('PUT', editPath, other.id)
    assert.equal(edited.status, 200)
    assert.deepEqual(await edited.json(), { habit: { id: otherHabit.id, title: body.title, detail: null, status: 'active' } })
    assert.deepEqual((await storedHabits()).find(row => row.id === otherHabit.id), {
      id: otherHabit.id, accountId: other.id, title: body.title, detail: null, status: 'active',
    })
  })

  await t.test('requires an allowed origin and an active session for habit writes', async () => {
    const cookie = ownerCookie
    const expiredCookie = await freshCookie(owner.email)
    const tokenHash = createHash('sha256').update(expiredCookie.split('=')[1]).digest('hex')
    await db.session.update({ where: { tokenHash }, data: { expiresAt: new Date(0) } })
    const before = await storedHabits()
    const owned = before.find(habit => habit.accountId === owner.id)
    assert.ok(owned)
    const body = { title: 'Write requires a session' }
    for (const [method, path] of [['POST', '/habits'], ['PUT', `/habits/${owned.id}`]] as const) {
      assert.equal((await writeHabit(method, path, body)).status, 401)
      assert.equal((await writeHabit(method, path, body, expiredCookie)).status, 401)
      assert.equal((await writeHabit(method, path, body, cookie, 'https://unrelated.example.test')).status, 403)
    }
    assert.deepEqual(await storedHabits(), before)
  })

  const ownerHabit = await db.habit.findFirstOrThrow({ where: { accountId: owner.id, title: 'Owner habit' } })
  const todayPath = `/habits/${ownerHabit.id}/today`
  const readToday = (cookie = ownerCookie) => send('/habits/today', { headers: { cookie } })
  const logToday = (body: unknown, path = todayPath, cookie = ownerCookie) => writeHabit('PUT', path, body, cookie)
  const entries = async () => (await db.habitEntry.findMany({
    where: { habitId: ownerHabit.id },
    orderBy: { date: 'asc' },
    select: { date: true, status: true },
  })).map(({ date, status }) => ({ date: date.toISOString().slice(0, 10), status }))

  await t.test('Today uses the account date and rejects yesterday after local midnight', async () => {
    const before = await readToday()
    assert.equal(before.status, 200)
    const snapshot = await before.json()
    assert.equal(snapshot.account.id, owner.id)
    assert.equal(snapshot.date, '2026-12-10')
    assert.ok(snapshot.habits.every((habit: { entry: null }) => habit.entry === null))
    assert.equal(snapshot.habits.length, await db.habit.count({ where: { accountId: owner.id } }))
    habitNow = new Date('2026-12-10T18:00:00Z')
    assert.equal((await (await readToday()).json()).date, '2026-12-11')
    const response = await logToday({ date: snapshot.date, status: 'completed' })
    assert.equal(response.status, 409)
    assert.equal((await response.json()).code, 'DAY_CHANGED')
    assert.deepEqual(await entries(), [])
  })

  await t.test('Today keeps the same calendar date across a daylight-saving jump', async () => {
    await db.account.update({ where: { id: other.id }, data: { timezone: 'America/New_York' } })
    try {
      for (const [timestamp, date] of [
        ['2026-03-08T04:59:59Z', '2026-03-07'],
        ['2026-03-08T05:00:00Z', '2026-03-08'],
        ['2026-03-08T06:59:59Z', '2026-03-08'],
        ['2026-03-08T07:00:00Z', '2026-03-08'],
      ]) {
        habitNow = new Date(timestamp)
        const result = await readToday(otherCookie)
        assert.equal(result.status, 200)
        assert.equal((await result.json()).date, date)
      }
    } finally {
      habitNow = new Date('2026-12-10T18:00:00Z')
      await db.account.update({ where: { id: other.id }, data: { timezone: 'UTC' } })
    }
  })

  const logging = { date: '2026-12-11', status: 'completed' }
  await t.test('Today guards ownership, origin, session, stale account, and input before writes', async () => {
    assert.equal((await send('/habits/today')).status, 401)
    assert.equal((await writeHabit('PUT', todayPath, logging)).status, 401)
    assert.equal((await writeHabit('PUT', todayPath, logging, ownerCookie, 'https://unrelated.example.test')).status, 403)
    const otherHabit = await db.habit.findFirstOrThrow({ where: { accountId: other.id } })
    for (const id of [otherHabit.id, randomUUID()]) {
      assert.equal((await logToday(logging, `/habits/${id}/today`)).status, 404)
    }
    const stale = await send(todayPath, {
      method: 'PUT', headers: { origin, cookie: ownerCookie, 'Content-Type': 'application/json', 'X-Expected-Account-Id': other.id },
      body: JSON.stringify(logging),
    })
    assert.equal(stale.status, 409)
    for (const body of [null, [], { ...logging, date: '2026-02-30' }, { ...logging, status: 'paused' }]) {
      assert.equal((await logToday(body)).status, 400)
    }
    for (const id of ['invalid-id', '%ZZ']) {
      assert.equal((await logToday(logging, `/habits/${id}/today`)).status, 400)
    }
    assert.deepEqual(await entries(), [])
    assert.equal(await db.habitEntry.count({ where: { habitId: otherHabit.id } }), 0)
  })

  await t.test('Today creates, repeats, and replaces an entry', async () => {
    const first = await logToday(logging)
    assert.equal(first.status, 200)
    assert.deepEqual(await first.json(), { entry: { status: 'completed' } })

    const repeated = await logToday(logging)
    assert.equal(repeated.status, 200)
    assert.deepEqual(await repeated.json(), { entry: { status: 'completed' } })

    const correction = await logToday({ ...logging, status: 'skipped' })
    assert.equal(correction.status, 200)
    assert.deepEqual(await correction.json(), { entry: { status: 'skipped' } })

    // A later request can replace the current status; no revision token is required.
    const laterSave = await logToday(logging)
    assert.equal(laterSave.status, 200)
    assert.deepEqual(await laterSave.json(), { entry: { status: 'completed' } })
    assert.deepEqual(await entries(), [{ date: logging.date, status: 'completed' }])
    const snapshot = await (await readToday()).json()
    assert.deepEqual(snapshot.habits.find((habit: { id: string }) => habit.id === ownerHabit.id).entry, { status: 'completed' })
  })

  await t.test('pause, resume, archive, and restore preserve history and Today eligibility', async () => {
    const previousEntries = await entries()
    const changeStatus = (id: string, status: unknown, cookie = ownerCookie) => writeHabit('PUT', `/habits/${id}/status`, { status }, cookie)
    const paused = await changeStatus(ownerHabit.id, 'paused')
    assert.equal(paused.status, 200)
    assert.equal((await paused.json()).habit.status, 'paused')
    assert.equal((await readToday()).status, 200)
    assert.ok(!(await (await readToday()).json()).habits.some((habit: { id: string }) => habit.id === ownerHabit.id))
    assert.deepEqual(await entries(), previousEntries)

    const resumed = await changeStatus(ownerHabit.id, 'active')
    assert.equal((await resumed.json()).habit.status, 'active')
    assert.ok((await (await readToday()).json()).habits.some((habit: { id: string }) => habit.id === ownerHabit.id))

    const archived = await changeStatus(ownerHabit.id, 'archived')
    assert.equal((await archived.json()).habit.status, 'archived')
    assert.ok(!(await (await readToday()).json()).habits.some((habit: { id: string }) => habit.id === ownerHabit.id))
    assert.deepEqual(await entries(), previousEntries)
    const history = await send(`/habits/${ownerHabit.id}/entries`, { headers: { cookie: ownerCookie } })
    assert.equal(history.status, 200)
    assert.deepEqual((await history.json()).entries, previousEntries)

    const listed = await send('/habits', { headers: { cookie: ownerCookie } })
    assert.equal((await listed.json()).habits.find((habit: { id: string }) => habit.id === ownerHabit.id).status, 'archived')
    assert.equal((await changeStatus(ownerHabit.id, 'invalid')).status, 400)
    assert.equal((await changeStatus(ownerHabit.id, 'paused', otherCookie)).status, 404)

    const restored = await changeStatus(ownerHabit.id, 'active')
    assert.equal((await restored.json()).habit.status, 'active')
    assert.ok((await (await readToday()).json()).habits.some((habit: { id: string }) => habit.id === ownerHabit.id))
    assert.deepEqual(await entries(), previousEntries)
  })
})
