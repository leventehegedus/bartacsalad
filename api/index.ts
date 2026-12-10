import { createApp } from '../server/app'
import { connect } from '../server/db/client'
import { loadConfig } from '../server/env'

const config = loadConfig()
const app = createApp({ db: connect(config.DATABASE_URL), config })

export default { fetch: app.fetch }
