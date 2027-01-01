import { describe, expect, it } from 'vitest'
import {
  listReleaseLogEntries,
  shortSha,
  validateReleaseLogForProd,
  type ReleaseLogEntry,
} from '../../src/lib/releaseLog'

describe('releaseLog', () => {
  it('lists merged-PR history newest-first', () => {
    const entries = listReleaseLogEntries()
    expect(entries.length).toBe(45)
    expect(entries[0]?.pending).toBeUndefined()
    expect(entries[0]?.headline).toMatch(/Portfolio cash rollover|past-year|Savings tooltip/i)
    expect(entries[0]?.prodSha).toBe('53eda2294304081445c0baddc0559089bf9c6999')
    expect(entries[1]?.pending).toBeUndefined()
    expect(entries[1]?.headline).toMatch(/Feedback.*notify|ticket/i)
    expect(entries[1]?.prodSha).toBe('7ff1ccdb0dff7c2678935f6f8437b249284fdd9a')
    expect(entries[2]?.pending).toBeUndefined()
    expect(entries[2]?.headline).toMatch(/Financial Clarity|feature guides.*book/i)
    expect(entries[2]?.prodSha).toBe('1891a1d1e7c252d4bf2ec6a6d59aef809a441493')
    expect(entries[3]?.pending).toBeUndefined()
    expect(entries[3]?.headline).toMatch(
      /History Actuals|Comparables tooltips|Budget opening cash/i,
    )
    expect(entries[3]?.prodSha).toBe('aa2afa70865bc204e13c826ac8d832a11f107e4e')
    expect(entries[4]?.pending).toBeUndefined()
    expect(entries[4]?.headline).toMatch(/Budget Sankey|table sort/i)
    expect(entries[4]?.prodSha).toBe('4fc7d24d35f30fd9264ee091422376992299c062')
    expect(entries[5]?.pending).toBeUndefined()
    expect(entries[5]?.headline).toMatch(/Cash hover fixes|CHF|chart totals/i)
    expect(entries[5]?.prodSha).toBe('d30b3e7d00a2cad6f6f2f79960af62ea9714d649')
    expect(entries[6]?.pending).toBeUndefined()
    expect(entries[6]?.headline).toMatch(/Cash hover polish|shared positions|pre-trade/i)
    expect(entries[6]?.prodSha).toBe('ee764b1fbf400db9fc9f612cceefea39c30d3e78')
    expect(entries[7]?.pending).toBeUndefined()
    expect(entries[7]?.headline).toMatch(/Cash liquidity ledger|planned month/i)
    expect(entries[7]?.prodSha).toBe('3256f68acc7ecae0bb9e5703674544ba9b1f7b49')
    expect(entries[8]?.pending).toBeUndefined()
    expect(entries[8]?.headline).toMatch(/Trade log filters|scoped Performance|CHF TWR/i)
    expect(entries[8]?.prodSha).toBe('9b7948726c50b6e97798c72ca2d4802b99cd24d8')
    expect(entries[9]?.pending).toBeUndefined()
    expect(entries[9]?.headline).toMatch(/Faster Performance TWR|Positions trade apply/i)
    expect(entries[9]?.prodSha).toBe('cf7e64bb57eea1f8f03344447ceae737e2c6d82b')
    expect(entries[10]?.pending).toBeUndefined()
    expect(entries[10]?.headline).toMatch(/Performance wires, Value & TWR/i)
    expect(entries[10]?.prodSha).toBe('fd0c0e2530f73a598b6e4ff1cc33f779f44831fa')
    expect(entries[11]?.pending).toBeUndefined()
    expect(entries[11]?.headline).toMatch(/snapshot TWR|MWR|trade links/i)
    expect(entries[11]?.prodSha).toBe('d06ae8330237b0e981be4c5f48507e0725ce7a05')
    expect(entries[12]?.pending).toBeUndefined()
    expect(entries[12]?.headline).toMatch(/Option trades/i)
    expect(entries[12]?.prodSha).toBe('4dfd58d433ce01f33f2ca6e7f062367d5756bfe8')
    expect(entries[13]?.pending).toBeUndefined()
    expect(entries[13]?.prodSha).toBe('bffdd7cdae6be35eeef1a86bde4c951a16a243d8')
    expect(entries[13]?.headline).toMatch(/Trade currency/i)
    expect(entries[14]?.pending).toBeUndefined()
    expect(entries[14]?.prodSha).toBe('d6fccf3b45a69dcd2be49d7a7516e821eff9a3b0')
    expect(entries[14]?.headline).toMatch(/trade ledger/i)
    expect(entries[15]?.pending).toBeUndefined()
    expect(entries[15]?.prodSha).toBe('7edae9a53b413d3047f5d812a92c241778dca0ba')
    expect(entries[15]?.headline).toMatch(/Comparables shelf/i)
    expect(entries[16]?.pending).toBeUndefined()
    expect(entries[16]?.prodSha).toBe('b9fbc9c1e548067f0ad6455144265f9b0dba8c92')
    expect(entries[16]?.headline).toMatch(/Investment thesis editor/i)
    expect(entries[17]?.pending).toBeUndefined()
    expect(entries[17]?.prodSha).toBe('ff2f5325d89965e59036cb557dd17dfeaa58f0a5')
    expect(entries[17]?.headline).toMatch(/market cap more reliably/i)
    expect(entries[18]?.pending).toBeUndefined()
    expect(entries[18]?.prodSha).toBe('09ecc4eaa035806fb5fa9bbef11f36480390d962')
    expect(entries[18]?.headline).toMatch(/ETFs in Analyze/i)
    expect(entries[19]?.pending).toBeUndefined()
    expect(entries[19]?.prodSha).toBe('bd2ed26e80f2bb02161b735683e9acb9e199c9ff')
    expect(entries[19]?.headline).toMatch(/Storage recovery/i)
    expect(entries[20]?.pending).toBeUndefined()
    expect(entries[20]?.prodSha).toBe('76536dd5ed12f8cb38e5839f30ec3eea0c54b111')
    expect(entries[20]?.headline).toMatch(/Portfolio settings, shared cash/i)
    expect(entries[21]?.pending).toBeUndefined()
    expect(entries[21]?.prodSha).toBe('8ada3fa99449f14481b56a8c2e705b44e911da77')
    expect(entries[21]?.headline).toMatch(/Overview upgrades/i)
    expect(entries[22]?.pending).toBeUndefined()
    expect(entries[22]?.prodSha).toBe('e5a1d867e2f2ba2d3bfcbbe6aec02fac1ea5e9b4')
    expect(entries[22]?.headline).toMatch(/Recovery when saved/i)
    expect(entries[23]?.pending).toBeUndefined()
    expect(entries[23]?.prodSha).toBe('1a9bb7ecf1cdc00f4e2a553bb5faf164ad7a34ab')
    expect(entries[23]?.headline).toMatch(/Budget Monthly opening cash/i)
    expect(entries[24]?.pending).toBeUndefined()
    expect(entries[24]?.prodSha).toBe('eec7a555738b8ae90cdf3d28a7ea11c452cafd76')
    expect(entries[24]?.headline).toMatch(/app version.*quote refresh/i)
    expect(entries[25]?.pending).toBeUndefined()
    expect(entries[25]?.prodSha).toBe('5b3063a58131d056bed2028c33a04a6184fddc8e')
    expect(entries[25]?.headline).toMatch(/Question/i)
    expect(entries[26]?.prodSha).toBe('b0c7c89d3de672f7a2f792a173951ad80285edb3')
    expect(entries[27]?.prodSha).toBe('b99d3c3')
    expect(entries.at(-1)?.headline).toMatch(/Budget/i)
  })

  it('shortSha trims long shas', () => {
    expect(shortSha('abcdef1234567890')).toBe('abcdef1')
    expect(shortSha(null)).toBe('—')
  })

  it('validateReleaseLogForProd accepts matching newest entry', () => {
    const log: ReleaseLogEntry[] = [
      {
        releasedAt: '2026-11-08',
        prodSha: 'abc1234def567',
        headline: 'Test',
        notes: ['Note'],
      },
    ]
    expect(validateReleaseLogForProd(log, 'abc1234def567')).toEqual({ ok: true })
    expect(validateReleaseLogForProd(log, 'abc1234')).toEqual({ ok: true })
  })

  it('validateReleaseLogForProd rejects pending or missing sha', () => {
    const pending: ReleaseLogEntry[] = [
      {
        releasedAt: '2026-11-08',
        prodSha: null,
        pending: true,
        headline: 'Upcoming',
        notes: ['x'],
      },
    ]
    const r1 = validateReleaseLogForProd(pending, 'abc1234')
    expect(r1.ok).toBe(false)
    if (!r1.ok) expect(r1.message).toMatch(/pending/i)
  })

  const ciEnv = (
    globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }
  ).process?.env

  it.runIf(ciEnv?.RELEASE_LOG_PROD_BUILD === '1')('passes prod gate for current deploy SHA', () => {
      const sha = ciEnv?.GITHUB_SHA?.trim()
      const parentSha = ciEnv?.RELEASE_LOG_PARENT_SHA?.trim()
      const ancestorShas = ciEnv?.RELEASE_LOG_ANCESTOR_SHAS?.split(/\s+/).filter(Boolean) ?? []
      expect(sha, 'GITHUB_SHA required for prod release log check').toBeTruthy()
      const result = validateReleaseLogForProd(
        listReleaseLogEntries(),
        sha!,
        parentSha || ancestorShas.length
          ? { parentSha: parentSha || undefined, ancestorShas }
          : undefined,
      )
      expect(result.ok, !result.ok ? result.message : undefined).toBe(true)
    },
  )

  it('validateReleaseLogForProd accepts prodSha on deploy parent (release-log finalize)', () => {
    const log: ReleaseLogEntry[] = [
      {
        releasedAt: '2026-11-08',
        prodSha: 'b0c7c89',
        headline: 'Feature',
        notes: ['Note'],
      },
    ]
    expect(validateReleaseLogForProd(log, 'fffffffffff', { parentSha: 'b0c7c89d3de6' })).toEqual({
      ok: true,
    })
  })
})
