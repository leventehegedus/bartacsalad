// Invites a user from the command line, e.g. the first admin: `pnpm user:invite anna@example.com admin`.
// Emails the invite link when RESEND_API_KEY is set, else prints it. Needs DATABASE_URL and APP_URL.
import { INVITE_PARAM, roleSchema } from '../shared/schemas.js'
import { connect } from '../server/db/client.js'
import { resendMailer } from '../server/mail.js'
import { INVITE_DAYS, inviteUser } from '../server/users.js'
import { hu } from '../src/content/hu.js'

const [email, roleArg = 'admin'] = process.argv.slice(2)
const { DATABASE_URL: url, APP_URL: appUrl, RESEND_API_KEY: key, MAIL_FROM: from } = process.env
const role = roleSchema.safeParse(roleArg)
if (!email || !role.success || !url || !appUrl) {
  console.error('Usage: DATABASE_URL=… APP_URL=https://… pnpm user:invite <email> [admin|viewer]')
  process.exit(1)
}

try {
  const u = await inviteUser(connect(url), email, role.data)
  const link = `${appUrl.replace(/\/$/, '')}/?${INVITE_PARAM}=${u.token}`
  if (key) {
    await resendMailer(
      key,
      from ?? 'Barta Családfa <onboarding@resend.dev>',
    )({
      to: u.email,
      subject: hu.invite.mailSubject,
      text: hu.invite.mailBody(u.email, hu.users.roles[u.role], link, INVITE_DAYS),
    })
    console.log(`Invited ${u.email} as ${u.role}; the link was emailed (valid ${INVITE_DAYS} days).`)
  } else {
    console.log(`Invited ${u.email} as ${u.role}. Link (valid ${INVITE_DAYS} days, single use):\n${link}`)
  }
  process.exit(0)
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
