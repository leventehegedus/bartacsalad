import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { connect } from './db/client.js'
import { loadConfig } from './env.js'

const config = loadConfig()
serve({ fetch: createApp({ db: connect(config.DATABASE_URL), config }).fetch, port: 3000 })
console.log('API on http://localhost:3000')
