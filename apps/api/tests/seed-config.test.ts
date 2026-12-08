import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readSeedConfiguration } from '../src/utils/seed-config.js'

const localEnvironment = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://forward:local@127.0.0.1:5432/forward',
  APP_ORIGIN: 'http://localhost:5173',
  SEED_EMAIL: 'Demo@Example.test',
  SEED_PASSWORD: 'a-local-demo-passphrase',
  SEED_TIMEZONE: 'US/Eastern',
}

test('seed configuration canonicalizes demo account values for local targets', () => {
  assert.deepEqual(readSeedConfiguration(localEnvironment), {
    databaseUrl: localEnvironment.DATABASE_URL,
    email: 'demo@example.test',
    password: localEnvironment.SEED_PASSWORD,
    timezone: 'America/New_York',
  })
})

test('seed configuration rejects production mode and remote database or origin targets', () => {
  assert.throws(() => readSeedConfiguration({ ...localEnvironment, NODE_ENV: 'production' }), /disabled in production/i)
  assert.throws(() => readSeedConfiguration({ ...localEnvironment, DATABASE_URL: 'postgresql://forward:local@db.example.test/forward' }), /loopback database/i)
  assert.throws(() => readSeedConfiguration({ ...localEnvironment, APP_ORIGIN: 'https://forward.example.test' }), /local app origin/i)
})

test('seed configuration rejects missing or invalid seed credentials and timezone', () => {
  assert.throws(() => readSeedConfiguration({ ...localEnvironment, SEED_EMAIL: '' }), /SEED_EMAIL/i)
  assert.throws(() => readSeedConfiguration({ ...localEnvironment, SEED_PASSWORD: 'short' }), /12 to 128 characters/i)
  assert.throws(() => readSeedConfiguration({ ...localEnvironment, SEED_TIMEZONE: 'Not/A_Timezone' }), /valid IANA timezone/i)
})
