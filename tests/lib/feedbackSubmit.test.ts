import { describe, expect, it, vi, afterEach } from 'vitest'
import { buildFeedbackContext, formatFeedbackContextBlock } from '../../src/lib/feedbackContext'
import {
  generateFeedbackTicketId,
  isValidNotifyEmail,
  submitFeedbackReport,
} from '../../src/lib/feedbackSubmit'

describe('feedbackSubmit', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('buildFeedbackContext excludes personal fields', () => {
    const ctx = buildFeedbackContext('portfolio', 'Mozilla/5.0 Chrome/120 Windows NT 10.0')
    expect(ctx.tab).toBe('Portfolio')
    expect(formatFeedbackContextBlock(ctx)).not.toMatch(/email|name/i)
    expect(ctx.browser).toBe('Chrome')
    expect(ctx.os).toBe('Windows')
  })

  it('honeypot fill short-circuits as success without fetch', async () => {
    const fetchFn = vi.fn()
    const ctx = buildFeedbackContext('overview', 'TestUA')
    const result = await submitFeedbackReport(
      { type: 'idea', description: 'hello', context: ctx, honeypot: 'spam', hCaptchaResponse: '' },
      fetchFn,
    )
    expect(result.ok).toBe(true)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('rejects empty description', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_ACCESS_KEY', 'test-key')
    const ctx = buildFeedbackContext('settings', 'TestUA')
    const result = await submitFeedbackReport(
      { type: 'bug', description: '  ', context: ctx, honeypot: '', hCaptchaResponse: 'tok' },
      vi.fn(),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.kind).toBe('rejected')
  })

  it('rejects missing captcha token', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_ACCESS_KEY', 'test-key')
    const ctx = buildFeedbackContext('settings', 'TestUA')
    const result = await submitFeedbackReport(
      { type: 'bug', description: 'ok', context: ctx, honeypot: '', hCaptchaResponse: '' },
      vi.fn(),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/captcha/i)
  })

  it('generateFeedbackTicketId uses FMT- prefix and six alphanumeric chars', () => {
    expect(generateFeedbackTicketId(new Uint8Array([0, 0, 0, 0, 0, 0]))).toMatch(/^FMT-[A-Z0-9]{6}$/)
  })

  it('isValidNotifyEmail allows empty and rejects bad shapes', () => {
    expect(isValidNotifyEmail('')).toBe(true)
    expect(isValidNotifyEmail('  ')).toBe(true)
    expect(isValidNotifyEmail('a@b.co')).toBe(true)
    expect(isValidNotifyEmail('not-an-email')).toBe(false)
    expect(isValidNotifyEmail('a@b')).toBe(false)
  })

  it('rejects invalid notify email on submit', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_ACCESS_KEY', 'test-key')
    const ctx = buildFeedbackContext('settings', 'TestUA')
    const result = await submitFeedbackReport(
      {
        type: 'bug',
        description: 'ok',
        notifyEmail: 'bad-email',
        context: ctx,
        honeypot: '',
        hCaptchaResponse: 'tok',
      },
      vi.fn(),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/valid email/i)
  })

  it('posts to web3forms when configured', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_ACCESS_KEY', 'test-key')
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    })
    const ctx = buildFeedbackContext('projections', 'TestUA')
    const result = await submitFeedbackReport(
      {
        type: 'bug',
        description: 'Chart flickers',
        context: ctx,
        honeypot: '',
        hCaptchaResponse: 'hcaptcha-test-token',
      },
      fetchFn,
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.ticketId).toMatch(/^FMT-[A-Z0-9]{6}$/)
    }
    expect(fetchFn).toHaveBeenCalledOnce()
    const [, init] = fetchFn.mock.calls[0]!
    const body = JSON.parse(String(init?.body)) as Record<string, string>
    expect(body.access_key).toBe('test-key')
    expect(body.source).toBe('app')
    expect(body.ticket_id).toMatch(/^FMT-[A-Z0-9]{6}$/)
    expect(body.notify_email).toBeUndefined()
    expect(body.message).toContain('Chart flickers')
    expect(body.message).toContain('Automatic context')
    expect(body.message).toMatch(/^Ticket: FMT-/)
    expect(body.subject).toMatch(/\[FMT-[A-Z0-9]{6}\]$/)
    expect(body['h-captcha-response']).toBe('hcaptcha-test-token')
  })

  it('includes notify_email when provided', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_ACCESS_KEY', 'test-key')
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    })
    const ctx = buildFeedbackContext('settings', 'TestUA')
    const result = await submitFeedbackReport(
      {
        type: 'idea',
        description: 'Nice',
        notifyEmail: '  user@example.com  ',
        context: ctx,
        honeypot: '',
        hCaptchaResponse: 'hcaptcha-test-token',
      },
      fetchFn,
    )
    expect(result.ok).toBe(true)
    const body = JSON.parse(String(fetchFn.mock.calls[0]![1]?.body)) as Record<string, string>
    expect(body.notify_email).toBe('user@example.com')
  })
})
