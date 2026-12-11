export type Mail = { to: string; subject: string; text: string }
/** Resolves to false when no mail service is configured, so the caller can show the link instead. */
export type Mailer = (mail: Mail) => Promise<boolean>

export const noMailer: Mailer = async () => false

/** Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email); plain text only. */
export const resendMailer =
  (apiKey: string, from: string): Mailer =>
  async ({ to, subject, text }) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text }),
    })
    if (!res.ok) throw new Error(`resend ${res.status}: ${await res.text()}`)
    return true
  }
