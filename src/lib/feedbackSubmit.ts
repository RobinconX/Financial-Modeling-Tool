import {
  feedbackEmailSubject,
  formatFeedbackContextBlock,
  type FeedbackContextPayload,
  type FeedbackType,
} from './feedbackContext'

export function getFeedbackFormAccessKey(): string | null {
  const raw = import.meta.env.VITE_FEEDBACK_FORM_ACCESS_KEY
  if (typeof raw !== 'string') return null
  const key = raw.trim()
  return key.length > 0 ? key : null
}

export function isFeedbackFormConfigured(): boolean {
  return getFeedbackFormAccessKey() !== null
}

const NOTIFY_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidNotifyEmail(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return true
  return NOTIFY_EMAIL_PATTERN.test(trimmed)
}

const TICKET_ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export function generateFeedbackTicketId(randomBytes: Uint8Array = crypto.getRandomValues(new Uint8Array(6))): string {
  let suffix = ''
  for (let i = 0; i < 6; i++) {
    suffix += TICKET_ID_CHARS[randomBytes[i]! % TICKET_ID_CHARS.length]!
  }
  return `FMT-${suffix}`
}

export type FeedbackSubmitResult =
  | { ok: true; ticketId: string }
  | { ok: false; kind: 'not_configured' | 'network' | 'rejected'; message: string }

export async function submitFeedbackReport(
  input: {
    type: FeedbackType
    description: string
    notifyEmail?: string
    context: FeedbackContextPayload
    honeypot: string
    hCaptchaResponse: string
    ticketId?: string
  },
  fetchFn: typeof fetch = fetch,
): Promise<FeedbackSubmitResult> {
  if (input.honeypot.trim()) {
    return { ok: true, ticketId: input.ticketId ?? generateFeedbackTicketId() }
  }

  const accessKey = getFeedbackFormAccessKey()
  if (!accessKey) {
    return {
      ok: false,
      kind: 'not_configured',
      message: 'Feedback is not configured on this build.',
    }
  }

  const description = input.description.trim()
  if (!description) {
    return { ok: false, kind: 'rejected', message: 'Please enter a description.' }
  }

  const captcha = input.hCaptchaResponse.trim()
  if (!captcha) {
    return { ok: false, kind: 'rejected', message: 'Please complete the captcha.' }
  }

  const notifyRaw = input.notifyEmail ?? ''
  const notifyEmail = notifyRaw.trim()
  if (notifyEmail && !NOTIFY_EMAIL_PATTERN.test(notifyEmail)) {
    return { ok: false, kind: 'rejected', message: 'Please enter a valid email address, or leave it blank.' }
  }

  const ticketId = input.ticketId ?? generateFeedbackTicketId()
  const contextBlock = formatFeedbackContextBlock(input.context)
  const bodyMessage = `Ticket: ${ticketId}\n\n${description}\n\n---\nAutomatic context (not personal):\n${contextBlock}`

  const payload: Record<string, string> = {
    access_key: accessKey,
    subject: `${feedbackEmailSubject(input.type)} [${ticketId}]`,
    from_name: 'FMT App',
    type: input.type,
    message: bodyMessage,
    source: 'app',
    ticket_id: ticketId,
    botcheck: '',
    'h-captcha-response': captcha,
  }
  if (notifyEmail) {
    payload.notify_email = notifyEmail
  }

  let res: Response
  try {
    res = await fetchFn('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    return {
      ok: false,
      kind: 'network',
      message: 'Could not reach the feedback service. Check your connection and try again.',
    }
  }

  let data: { success?: boolean; message?: string }
  try {
    data = (await res.json()) as { success?: boolean; message?: string }
  } catch {
    return {
      ok: false,
      kind: 'network',
      message: 'Unexpected response from the feedback service.',
    }
  }

  if (!res.ok || !data.success) {
    const detail = data.message?.trim()
    return {
      ok: false,
      kind: 'rejected',
      message: detail || 'The feedback service could not accept this submission.',
    }
  }

  return { ok: true, ticketId }
}
