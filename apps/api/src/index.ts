import { startServer } from './server.js'

await startServer({ production: process.argv.includes('--production') })
