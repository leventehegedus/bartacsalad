import { createApp } from '../server/app.js'
import { connect } from '../server/db/client.js'
import { loadConfig } from '../server/env.js'

const config = loadConfig()
const app = createApp({ db: connect(config.DATABASE_URL), config })

export default { fetch: app.fetch }
