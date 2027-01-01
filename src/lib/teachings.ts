import type { AppTab } from '../types'
import { type BookChapterId, GUIDE_BOOK_CHAPTERS } from './financialClarityBook'

export type FeatureGuideId = string

export type GuideLocation = {
  tab: AppTab
  /** Sub-view when the tab has modes/panels, e.g. 'comps' | 'analyze' | 'chart' | 'monthly' */
  view?: string
  /** Matches data-guide-anchor on the target section */
  anchor: string
}

/**
 * Illustration or other media for a guide body.
 * `src` may be a shipped asset (`/guides/...`), an absolute https URL, or a future API URL.
 * In markdown, reference with `![alt](ref:<id>)` or paste `src` directly.
 */
export type GuideReference = {
  id: string
  src: string
  alt: string
  caption?: string
}

export type FeatureGuide = {
  id: FeatureGuideId
  title: string
  /** Short blurb for the guide index and article header. */
  summary: string
  /** Markdown: how it works, how to interpret, one toy numeric example. */
  body: string
  /** Optional figures / media; selective — only when a guide needs them. */
  references?: GuideReference[]
  /** Optional Financial Clarity e-book chapters (1–3 anchors). */
  bookChapters?: BookChapterId[]
  status: 'ready' | 'draft'
  location: GuideLocation
  /** null = top-level under its tab group */
  parentId: string | null
  order: number
}

export type GuideTreeNode = {
  guide: FeatureGuide
  children: GuideTreeNode[]
}

export type GuideTabGroup = {
  tab: AppTab
  label: string
  roots: GuideTreeNode[]
}

export type GuideSidebarSection = {
  id: string
  label: string
  tabs: GuideTabGroup[]
}

const TAB_LABELS: Record<AppTab, string> = {
  projections: 'Projections',
  portfolio: 'Portfolio',
  overview: 'Overview',
  history: 'History',
  'income-cost': 'Budget',
  savings: 'Savings',
  settings: 'Settings',
}

const GUIDES: Record<string, FeatureGuide> = {
  overview: {
    id: 'overview',
    title: 'Overview',
    summary:
      'Builds a year-by-year net-worth picture in CHF by stacking portfolios, savings, and other series. Switch scenarios, chart modes, and the Runway tab without changing underlying Portfolio, Savings, or Budget data.',
    body: `## How it works

**Overview** is the Life tab that rolls your configured assets into one CHF timeline per **scenario**.

### Page tabs

- **Net worth** — stack chart plus **Asset series** editor for the selected scenario
- **Runway** — same asset stack with a cashflow overlay (see the **Runway** guide)

### What stays shared

Portfolios, savings accounts, and Budget lines live in their own tabs. Overview scenarios only **reference** them (which portfolio, which savings accounts, optional Budget bindings on manual series).

> Changing Portfolio or Savings inputs reshapes every Overview scenario that includes those sources.

## How to interpret

Use Overview to answer: “If these sources behave as configured, how big is the stack over time — and how do named what-ifs differ?”

Past bars can show **recorded actuals** when History data exists; future years are modeled. **Now** is the live as-of point between them.

## Example

One scenario stacks **Portfolio A** and **Cash** savings; another adds a **manual** series with Budget surplus routed in from **2026 · Base**. **Compare** mode plots both scenario totals as lines over the same **From / To** range — same underlying books, different inclusion or bindings.
`,
    status: 'ready',
    location: { tab: 'overview', anchor: 'overview' },
    parentId: null,
    order: 0,
  },
  'overview.scenarios': {
    id: 'overview.scenarios',
    title: 'Scenarios',
    summary:
      'Each scenario is a named net-worth stack: enabled asset series, optional notes, and (on Runway) its own cashflow periods. Fork with Save as… without touching Portfolio or Savings source data.',
    body: `## How it works

A scenario stores **which series** are in the stack, their order, and optional **Notes / assumptions**. It does not duplicate portfolio holdings or savings math.

### Toolbar

- **+ New** — blank scenario; savings accounts sync in automatically (at least **Cash**)
- **Save as…** — fork the current stack under a new name (compare sets remember the new id when you had an explicit compare list)
- **Delete** — removed when at least two scenarios exist
- **Select** + name field — switch and rename the active scenario

Notes are text only — they do not change calculations.

## How to interpret

Treat scenarios as **labeled what-ifs**: same global data, different inclusion, bindings, or Runway overlay.

> **Compare** mode uses scenario totals — create a second scenario (often via **Save as…**) before expecting multiple lines.

## Example

**Base** includes Portfolio + all savings. **Save as…** → **Aggressive**; disable one savings account in **Asset series**. **Compare** with both checked shows two total lines; editing series while **Aggressive** is selected only changes that scenario’s stack.
`,
    status: 'ready',
    location: { tab: 'overview', anchor: 'overview.scenarios' },
    parentId: 'overview',
    order: 1,
  },
  'overview.chart': {
    id: 'overview.chart',
    title: 'Net worth',
    summary:
      'Charts the selected scenario as stacked bars or area, or compares scenario totals as lines. Past → Now → future in CHF; optional recorded overlay, goals, and notes on the Net worth tab.',
    body: `## How it works

Timeline reads **From** and **To** calendar years (stored on the scenario). The X-axis is past years, **Now** (live), then projected years.

### From / To range

- **From** / **To** — chart span; years outside the supported window (20 years back, 80 years forward from today) are limited with a short note beside these fields

### Chart mode (Net worth tab)

- **Bars** — stacked columns by enabled series
- **Area** — same stack as filled areas
- **Compare** — one line per scenario total (checkbox **Show** list); portfolio USD series need a USD→CHF rate

### Overlays (Net worth tab only)

- **Show recorded actuals** — amber overlay from History when available; when on, small amber hints list stale months or gaps for enabled portfolio / savings series in **Asset series** — click one to open **Portfolio → Actuals** or **Savings → Actuals** for that series and period
- **Show Goals** — horizontal targets when goals exist
- **Chart notes** — pin annotations on the timeline

Click a year (not in Compare) for the year breakdown panel.

> **Runway** reuses this chart panel but hides Compare, goals, notes, and recorded overlay — open the **Runway** guide for cashflow.

## How to interpret

Read **stack height** and **mix**, not just the total. Colors follow origin: portfolio greens, savings blues, manual amber/violet, leftover pink.

> **Now** uses live portfolio/savings values; future years follow each series’ growth, contributions, and Budget bindings.

## Example

**From 2024 · To 2035**, **Area** mode, one portfolio + savings enabled. Recorded actuals sit on past years; **2030** bar height is pure projection. Switch **Compare**, tick two scenarios — lines show totals only (no stack split).
`,
    status: 'ready',
    location: { tab: 'overview', view: 'networth', anchor: 'overview.chart' },
    parentId: 'overview',
    order: 2,
  },
  'overview.series': {
    id: 'overview.series',
    title: 'Asset series',
    summary:
      'Configure what goes into the selected scenario’s stack: portfolios, savings accounts, manual “other” piles, and permanent leftover cash. Drag stack order; bind Budget years to route surplus.',
    body: `## How it works

Each row is one **stack layer** on the Net worth chart. Drag **⋮⋮** on groups to reorder; expand **▸** to edit.

### Series types

- **Savings** group — every savings account appears here; toggle accounts or the whole group. **Cash** is permanent and stays included
- **Portfolio** — links one portfolio book (USD converted at the Overview FX rate)
- **Other** (manual) — flat **base CHF**, optional **annual rate**, **Year → Budget scenario → %** rows claiming net cash from that year’s Budget
- **Leftover** (permanent) — receives Budget cash not claimed by manual **%** rows; optional **perpetual yearly CHF** after bindings end

### Common fields

- **Compound until** / **Contribute until** — last year growth or additions apply (blank = no limit)
- **Draw locked until** — Runway cannot tap this pile before that year (Runway tab)

Manual **%** on a Budget year must sum with other claims; any unclaimed net from that Budget flows to **Leftover**.

## How to interpret

Disabled series drop out of the chart but stay configured. Missing portfolio links show an amber warning until you pick a valid book. **Year → Budget scenario** rows with a deleted scenario show **Missing budget scenario** and amber text — cash from that link counts as 0 until you re-select.

> Stack order is **bottom-to-top** in bars — the first group in the list is the bottom slice.

## Example

**2026** binding: manual **Invest** at **60%** of **2026 · Base** Budget net, **Leftover** gets the residual. **+ Other** with **CHF 50k** base and **3%** rate adds a layer that compounds after **Now** unless **Compound until** stops it.
`,
    status: 'ready',
    location: { tab: 'overview', view: 'networth', anchor: 'overview.series' },
    parentId: 'overview',
    order: 3,
  },
  'overview.runway': {
    id: 'overview.runway',
    title: 'Runway',
    summary:
      'Forks a scenario’s asset stack and overlays year-by-year income and living costs so you can rehearse phased work, early retirement, or other cashflow paths — and see when the stack runs dry.',
    body: `## How it works

**Runway** keeps the selected Overview scenario’s portfolios, savings, leftover, and other series growing as configured. You only change the **cashflow overlay** — yearly income in, living cost out.

### Start from Scenarios

- **+ New** or **Save as…** — fork a named what-if without touching the base stack
- Notes hold assumptions only
- Then open the **Runway** page tab

### Runway periods

Ordered rows under the chart. Each row’s **From** year lasts until the next row (or chart **To**).

- **Manual income** — enter CHF / year; set **Draw** as **% of income** or **Fixed CHF**
- **Budget income** — pull yearly income from a Budget scenario; still set Draw yourself
- **Keep Budget as in…** — that Budget’s income is in and its costs are the draw

Each row shows resolved **in → out** for its start year. **+ Period** adds the next stage (full work → part-time → stopped).

If a period points at a Budget scenario that was deleted, the row highlights amber with **Missing budget scenario** — income and draw use 0 until you pick a live scenario or switch to **Manual income**.

### Draw order

Which piles pay a deficit (draw > income). Drag to reorder.

- **Locked until** — skip a series before that year
- **Before / After** — when that pile is tapped relative to its own growth

Click a future year on the chart for the year math: income, draw needed, growth, and what left each pile.

## How to interpret

Watch the **stack after Now**, not the past bars. Past years are modeled net-worth history; grow-and-spend starts at **Now**.

- Income covers draw → gap is zero; assets keep compounding (Budget-linked modes can add surplus onto leftover)
- Draw exceeds income → gap comes from assets in draw order
- Stack collapses toward zero before your horizon → path is not sustainable yet — push leaner periods later, cut the draw, or grow the stack first

> **Sustainable** — you can phase work (or other income) down and asset growth still covers living costs through the horizon.

> **Financial independence** — living cost is covered with **no earned income**, and the stack still lasts under these assumptions.

The question to answer: if assets keep behaving as configured, when can I phase work down without running out — and when am I financially independent?

## Example

Same asset stack. Living cost stays **CHF 80k / year**. Only earned income phases out.

- **2026–2034** — Manual income **CHF 100k**, Draw **Fixed CHF 80k** → surplus; stack still grows
- **2035–2039** — Manual income **CHF 40k**, Draw **Fixed CHF 80k** → **CHF 40k / year** from assets
- **2040 onward** — Manual income **CHF 0**, Draw **Fixed CHF 80k** → full **CHF 80k / year** draw

If piles near empty in the early 2040s, start the 40k or 0k period later (or trim the fixed draw) until the stack lasts through the horizon. That start year is the earliest phase-out this stack can fund.

![Phase work down in periods; lasting stack means sustainable path, zero income lasting means FI](ref:runway-phase-out)
`,
    references: [
      {
        id: 'runway-phase-out',
        src: '/guides/overview-runway-phase-out.svg',
        alt: 'Phase work down in periods; lasting stack means sustainable path, zero income lasting means FI',
        caption:
          'Same living cost, stepped-down income: lasting stack = sustainable; lasting at zero earned income = financially independent.',
      },
    ],
    status: 'ready',
    location: {
      tab: 'overview',
      anchor: 'overview.runway',
    },
    parentId: 'overview',
    order: 4,
  },

  'income-cost': {
    id: 'income-cost',
    title: 'Budget',
    summary:
      'Plans income and costs per calendar year in CHF. Named scenarios hold line items; the Budget tab is the annual sheet, Monthly spreads it across months with working balance.',
    body: `## How it works

**Budget** (sidebar label) stores **scenarios** — each has a **Year**, a name, income/cost **positions**, and optional **Monthly** draws.

### Workspace tabs

- **Budget** — annual totals, position tables, and cash-flow Sankey for the selected scenario
- **Monthly** — Jan–Dec path, opening cash, and informative draws (see the **Monthly** guide)

Amounts are **CHF**. Scenarios are ordered by drag on the chip strip; **Copy…** clones lines and draws into a new scenario.

> Overview **Runway** and manual series bindings read Budget scenarios by **calendar year** — keep scenario **Year** aligned with the year you mean.

## How to interpret

Annual **Net / year** is the headline solvency check; **Monthly** catches timing inside the year.

## Example

**2025 · Base** holds salary and rent; **Copy…** → **2026 · Base** and bump salary for a raise scenario. Overview manual series bind to **2026 · Base** by year without duplicating line items here.
`,
    status: 'ready',
    location: { tab: 'income-cost', anchor: 'income-cost' },
    parentId: null,
    order: 0,
  },
  'income-cost.budget': {
    id: 'income-cost.budget',
    title: 'Budget',
    summary:
      'Annual view for the selected scenario: scenario strip and year, summary metrics, Income and Costs tables, and the cash-flow Sankey. Payment months on lines feed the Monthly tab.',
    body: `## How it works

Everything on this tab belongs to the **selected scenario** (chip strip at top).

### Scenario strip

Drag chips to reorder; double-click to rename; **Year** applies to this scenario’s calendar year; **+ Scenario** / **Copy…** / delete (when more than one). Delete warns where the scenario is still linked — e.g. Portfolio **surplus** cash or Overview **year bindings**.

### Summary

**Costs / month** and **Income / month** use **recurring** positions only (yearly ÷ 12). **Costs / year** and **Income / year** include **one-time** lines. **Net** rows follow the same split.

### Income and Costs tables

Each side has **Recurring** and **One-time** sections. Default sort is **yearly amount descending** (persisted per table). Columns include yearly and monthly display; **Payment** schedule:

- **Monthly** (no months picked) — yearly ÷ 12 every month
- Selected months — equal split across those months; rounding remainder on the **last** selected month

One-time lines count in yearly totals only.

### Cash flow Sankey

Shows yearly flows for this scenario: income nodes into **Total income**, out to cost lines and **Left over** (surplus or **Unfunded** gap). Empty income with costs shows an **Unfunded** bridge.

Vertical stack order on **Income** (left) and **Costs** (right) matches each table’s current column sort — **Recurring** block first, then **One-time** — using the same persisted sort as that table (**Position**, **/mo**, or **/yr**). **Total income**, **Unfunded**, and **Left over** stay fixed; lines at **CHF 0** / year are omitted from the chart.

## How to interpret

> **Net / month** ignores one-time spikes — a bonus-only-in-December story still looks “smooth” here; open **Monthly** for timing.

Sankey is yearly-only; it does not include Monthly **Draws**.

## Example

Recurring salary **CHF 120k**, rent **CHF 24k** → **Net / month CHF 8k**, **Net / year CHF 96k**. Insurance **CHF 1,800** one-time on **Jan** adds to **Net / year** but not **Net / month**. Sankey width matches those yearly totals.
`,
    status: 'ready',
    location: { tab: 'income-cost', view: 'budget', anchor: 'income-cost.budget' },
    parentId: 'income-cost',
    order: 1,
  },
  'income-cost.monthly': {
    id: 'income-cost.monthly',
    title: 'Monthly',
    summary:
      'Turns the year’s Budget lines into a Jan–Dec cash path so you can place amounts on the right months, watch working balance move, and plan draws without running short of cash mid-year.',
    body: `## How it works

**Monthly** reads the selected scenario’s income and cost positions from **Budget** and lays them across Jan–Dec.

### Payment schedule (on Budget)

- **Monthly** (no months selected) — yearly amount ÷12 every month
- **Selected months** — yearly total split equally across those months (rounding remainder on the last selected month)

Pin annual bills, bonuses, and one-offs to the months they actually hit. A flat ÷12 average hides timing.

### The cash path

- **Opening cash (Dec prior year)** — when a **Budget** scenario exists for the prior calendar year, that year’s **After draws (Dec)** carries forward (and chains across years). Otherwise permanent **Cash** year-end from **Savings → Actuals**
- A muted line under opening cash shows the source (**From … budget (after draws)** or **From Savings actuals**)
- Missing **December** on **Cash** (actuals-only years) shows an amber hint (0 or latest fallback before year-end); click the hint to jump to that month in **Savings → Actuals**
- **Inflow / Outflow / Net** — budget lines in that month
- **Balance** — cumulative working balance from opening + nets (budget only)
- **Draws** — optional CHF you plan to take from working balance in specific months
- **After draws** — same path with draws subtracted

Use **+ Draw** under **Working balance** to name a reason and enter amounts per month.

> Draws are informative only — they do not change annual Budget net, the Sankey, or portfolio deposits.

The chart and table share the same series (**Inflow**, **Outflow**, **Balance**, **Draws**, **After draws**); toggle series under the chart for a quieter view.

## How to interpret

Watch **where Balance moves**, not only year-end totals. A healthy **Annual net** can still dip negative mid-year if a large cost lands before the cash that funds it.

> **Balance** — “If I only run the budget, does working capital stay solvent month by month?”

> **After draws** — “After the spending I already know is coming out of cash, am I still okay?”

Plan so **After draws** stays comfortable when known outflows cluster. If a trough looks wrong, fix payment months on **Budget** (or shift draws), then re-read this path.

## Example

Opening cash **CHF 2,000**. Salary **CHF 72,000** on **Monthly** (CHF 6,000/mo). Bonus **CHF 12,000** on **Dec** only. Rent **CHF 24,000** on **Monthly** (CHF 2,000/mo). Car insurance **CHF 1,800** on **Jan** only. Draw **Vacation** **CHF 4,000** in **Jul**.

- **Jan** — Inflow 6,000, Outflow 3,800 → Net 2,200 → **Balance 4,200** (insurance spike is visible)
- **Jul** — Balance climbs to **28,200**; after the vacation draw **After draws** is **24,200**
- **Dec** — bonus lands → year-end **Balance 60,200**, **After draws 56,200**

Same yearly totals with insurance and bonus left on **Monthly** would smooth Jan and Dec and hide those timing bumps — the working-capital story would look safer than it is.
`,
    status: 'ready',
    location: {
      tab: 'income-cost',
      view: 'monthly',
      anchor: 'income-cost.monthly',
    },
    parentId: 'income-cost',
    order: 2,
  },

  savings: {
    id: 'savings',
    title: 'Savings',
    summary:
      'Models CHF savings accounts with balances, contribution cadence, and annual rates. Compounding is yearly; projections and actuals history live on separate tabs.',
    body: `## How it works

Savings holds **CHF** end-of-month balances per account. Three sub-tabs split **assumptions**, **recorded history**, and **forward path**.

### Sub-tabs

- **Inputs** — current balance, contributions, rate, and until-years per account
- **Actuals** — year-end and monthly recorded balances (feeds **History** and Budget **Monthly** opening cash when no prior-year budget scenario exists)
- **Projection** — year-end past columns plus the compounded forward path and stacked chart

> Compounding is **always yearly** and applies only **December → January** on the prior balance.

## How to interpret

Use **Inputs** for what should happen next; **Actuals** for what you measured; **Projection** to see the combined timeline without editing monthly detail there.

> **Overview** and other tabs read these accounts — they do not duplicate savings math.

## Example

**Cash** at **CHF 10,000** end-Nov, **4%** rate, **CHF 500** monthly contribution. Nov→Dec adds **500** (no interest mid-year). Dec→Jan applies **4%** on the December balance, then January’s **500** — interest hits once at the year turn, not every month.
`,
    status: 'ready',
    location: { tab: 'savings', anchor: 'savings' },
    parentId: null,
    order: 0,
  },
  'savings.accounts': {
    id: 'savings.accounts',
    title: 'Accounts & compounding',
    summary:
      'Define each account’s current balance, contribution amount and cadence, annual rate, and how long contributions or compounding run. This is the input sheet the projections build from.',
    body: `## How it works

Each row is one savings account. Amounts are **CHF**; the **Now** column is the current end-of-month balance.

### Row fields

- **Contribution** + **Cadence** — **Monthly** adds every month; **Yearly** adds in **January** only (after Dec→Jan compound)
- **Rate %** — annual rate; compounding runs only on **December → January**
- **Compound until** / **Contribute until** — optional last calendar year for interest or deposits (blank = no limit)

> **Cash** is permanent — it cannot be removed; Budget **Monthly** uses its year-end actual as opening working cash. Removing another account warns when **Overview** savings series still reference it.

## How to interpret

The table total is a snapshot at **Now**. Changing inputs reshapes **Projection** and any Overview series tied to these accounts.

## Example

**CHF 20,000** balance, **CHF 1,200** yearly contribution, **3%** rate, **Contribute until 2028**. Through 2028 each January adds **1,200** after compound; from **2029** onward balance still compounds at **3%** but contributions stop.
`,
    status: 'ready',
    location: { tab: 'savings', view: 'inputs', anchor: 'savings.accounts' },
    parentId: 'savings',
    order: 1,
  },
  'savings.actuals': {
    id: 'savings.actuals',
    title: 'Actuals',
    summary:
      'Record year-end balances, the live current month, and optional monthly history. Projection and Budget read these values; detailed charts use History.',
    body: `## How it works

### Yearly actuals

- **Add past year** — inserts a **December** row for that year
- **Now** row — highlighted current month; overrides the simulated path from **Inputs**
- Totals sum accounts for each period

### Monthly detail

Below the yearly grid, enter end-of-month balances per account. These feed **History** when savings series are included.

> Permanent **Cash** year-end **December** is **Opening cash** on Budget → **Monthly** when no **Budget** scenario exists for the prior calendar year (otherwise the prior year’s **After draws (Dec)** carries forward).

## How to interpret

Actuals win over projection wherever you enter a number. Leave cells empty to let **Inputs** + math fill the gap.

## Example

Enter **CHF 15,000** for **Cash** on **2024-12**. Budget **Monthly** for **2025** opens working balance at **15,000**; the same **2024-12** point appears in **History** on a yearly savings series.
`,
    status: 'ready',
    location: { tab: 'savings', view: 'actuals', anchor: 'savings.actuals' },
    parentId: 'savings',
    order: 2,
  },
  'savings.progression': {
    id: 'savings.progression',
    title: 'Balance progression',
    summary:
      'Shows past year-end balances and the forward compounded path for each account, plus a stacked chart of all accounts. Past months stay on Actuals; here the focus is year-end history and the projection.',
    body: `## How it works

### Balance progression table

- Past columns — **December** year-ends (from **Actuals** or added past years)
- **Now** — current month
- Later columns — projected from **Inputs** (dense months, then milestone years)

### All accounts chart

Stacked area of every account on the same timeline as the table — past actuals plus forward projection.

Hover a column: account rows sort **largest to smallest**; each label shows a square swatch in the same color as the legend (zero balances are omitted).

> Monthly detail is not edited here; use **Actuals** or **History** for month-by-month balances.

## How to interpret

**Actual** columns are fixed history; **projected** columns show the path if current inputs hold. The chart total matches the table sum at each point.

## Example

Two accounts: **Cash** **CHF 5,000** actual at last December, **Emergency** projected forward at **2%** with no contributions. The table shows **Cash** flat on past years then both stacks rising in the chart after **Now** only where rates and contributions apply.
`,
    status: 'ready',
    location: { tab: 'savings', view: 'projection', anchor: 'savings.progression' },
    parentId: 'savings',
    order: 3,
  },

  history: {
    id: 'history',
    title: 'History',
    summary:
      'Recorded actuals only — shared portfolio month-end totals and per-account savings balances. Chart controls, series inclusion, and a year-end table; CHF totals with USD portfolio converted when a rate is available.',
    body: `## How it works

History never projects forward. Data comes from **Portfolio → Actuals** (one shared investing total) and **Savings → Actuals** (per account).

### Chart controls

- **Resolution** — **Monthly** points per month; **Yearly** uses the **last month entered** in each calendar year (December if present)
- **Chart** — **Line** or **Stacked**; **Series** — **Total** (one combined CHF line/stack) or **By asset** (each included series)
- **From / To** — filter the chart and table (defaults to your data span)

**Recorded actuals** chart supports the same **Goals** and **notes** widgets as other charts. Below the chart: **Latest** total, as-of label, and **YoY vs prior year-end** (CHF series only).

USD portfolio actuals wait for USD→CHF; until then they are excluded from the CHF total banner.

### Include

Checkboxes under **Portfolios** and **Savings** toggle series on the chart and table. Stale or gap hints (amber) use completeness rules: yearly-style series vs monthly gaps inside the selected range. Repair missing data on **Portfolio → Actuals** or **Savings → Actuals**; use History here to audit what is already recorded.

### Year-end table

Grid of **December (or year rollup) values** per series for each year in range. Sort **Latest** (default, highest recent value first) or **YoY** (strongest growth first). **YoY** column compares last populated year in range to the prior year.

## How to interpret

> **Yearly** resolution is not “calendar year-end only” — it picks the **latest month you entered** that year.

Use History to audit what you typed; Overview **Show recorded actuals** overlays this data on projections.

## Example

Portfolio **USD 100k** in **2024-11**, **Cash CHF 5k** in **2024-12**, rate **0.9** → Latest total ≈ **CHF 95k + 5k**. Switch **Yearly**, **By asset** — two series; table **YoY** sort surfaces which account moved most year over year.
`,
    status: 'ready',
    location: { tab: 'history', anchor: 'history' },
    parentId: null,
    order: 0,
  },

  projections: {
    id: 'projections',
    title: 'Projections',
    summary:
      'Two workspaces for equity outlooks: Analyze builds and saves ticker paths; Comparables ranks saved scenarios side by side with optional goal-path charts. Import and Export packs JSON projection files without touching the rest of your account.',
    body: `## How it works

**Projections** holds saved stock scenarios (market-cap or equity paths) used here, on **Portfolio → Positions**, and in comparables sets.

### Workspace tabs

- **Analyze** — look up a ticker, edit **Easy** and/or **Advanced** assumptions, save scenarios
- **Comparables** — compare saved scenarios in sets, add year columns, chart paths to a goal price

### Import / Export

Header **Import** is a compact drop zone (drag a file or click to browse) and **Export** downloads projection JSON packs only (pick which saves to include). Import can rename collisions with “ (imported)”.

> Delete lists every **Portfolio** holding and **Comparables** row still linked — re-link on **Positions** or edit the set after removal.

## How to interpret

Analyze answers “what path does this assumption set imply?” Comparables answers “which saved names look best on the same yardstick?” Neither tab changes **Actuals** or live brokerage data.

## Example

Save **AAPL · Base case** in **Analyze**, then **Comparables → + New**, add that row, turn on a **2030** column, sort by **2030 ROI**. Tick the row to chart **Remaining upside** or **CAGR** toward that year-end goal price.
`,
    status: 'ready',
    location: { tab: 'projections', anchor: 'projections' },
    parentId: null,
    order: 0,
  },
  'projections.analyze': {
    id: 'projections.analyze',
    title: 'Analyze',
    summary:
      'Look up a ticker, set Easy and/or Advanced valuation rows, and save scenarios. Single or Compare layout; chart and table show trajectories, implied ROI, and CAGRs versus today’s quote or overrides.',
    body: `## How it works

### Getting started

- **New projection** — enter the ticker exactly as your data source lists it (no auto-fix), **Fetch**, then fill assumptions
- Saved scenario — picker at top; **Refresh quote** updates price/mcap without changing your rows

> **ETFs, funds, and indexes** (e.g. **SPY**, **^GSPC**) use **Units** instead of shares. Live **market cap** comes from Nasdaq when available (AUM only if mcap is missing). With price only, the app models **1 unit** at the live price until you set **Market cap (override)** for your “size.”

> If **Fetch** or refresh finds no price, you see a warning (e.g. use **BRK-B** not **BRK.B**, or **NESN.SW** for Swiss listings). Fix the symbol or set **Market cap (override)** before first **Save**.

### Layout

- **Single** — one **ProjectionPanel**
- **Compare** — **Panel A** and **Panel B** side by side; if **Panel B** is still **New projection**, turning **Compare** on fills **Panel B** with your most recently saved other projection (never overwrites a pick you already made)

### Assumptions

- **Easy** — year-by-year **projected market cap** or share price; the other is derived from shares or **units** outstanding. CAGR uses market cap vs today.
- **Advanced** — per year: fundamentals × multiples for implied mcap (manual fund-level inputs for ETFs; no look-through). **Dilution** is that year’s extra shares or units (**1.05** = +5%) and compounds with earlier years; **1.0** = none. Leave unused bases blank.

Toggle basis tabs (**Easy**, **P/S**, etc.) to drive the hero ROI, **Market cap** chart, and **Projection table**.

### Investment thesis

Optional notes per save — use **Add thesis** or the **document** icon under the scenario title (child guide **Guide** in the editor modal).

### Overrides & save

- **Market cap (override)** and **Share price (override)** replace live quote inputs for math
- **Save** (draft) or **Save as…** (copy) persists under the ticker; auto-save updates an open save

> Opening from **Comparables** (click a name) lands here with that scenario’s basis pre-selected.

## How to interpret

Table **ROI** and **CAGR** columns are versus spot (or override) through each stated year-end. Compare mode is for two paths side by side — not linked to portfolio sizing.

## Example

Fetch **MSFT**, set **Easy** **2030** mcap **$8T** with live mcap **$3T** today → table shows multi-year ROI/CAGR to **2030**. **Save as…** a second case, switch **Compare** — **Panel B** opens on that other save when you had not picked **Panel B** yet; contrast the two assumption sets on the same ticker.
`,
    status: 'ready',
    location: { tab: 'projections', view: 'analyze', anchor: 'projections.analyze' },
    parentId: 'projections',
    order: 1,
  },
  'projections.thesis': {
    id: 'projections.thesis',
    title: 'Investment thesis',
    summary:
      'Optional per-scenario notes for your story, key assumptions, and buy/sell criteria — rich-text editor in a large modal on **Analyze**, **4,000** characters. **Comparables** opens **ThesisRail** to read; **Edit** opens the same modal with auto-save.',
    body: `## How it works

On **Analyze**, thesis notes open in a centered modal (about **4xl** wide, most of the viewport height) — not inline under the assumptions.

> Use it for the narrative behind the model — not duplicate every assumption row.

### Opening the editor

- **Add thesis** — outline button with document icon under the scenario title when there is no thesis yet (draft or saved); **Compare** has one control per panel
- **Document** icon — appears next to the title once the save has thesis text; click to reopen the modal
- **Guide** — in the modal header (same child guide as this article)

### What to capture

- **Story** — why this name fits your portfolio or watchlist
- **Key assumptions** — what has to stay true for your valuation path
- **Buy / sell criteria** — what would make you add, trim, or exit

### Toolbar

Formatting shows **immediately** in the editor.

- **B** — bold
- **I** — italic
- **•** — bullet list
- **H** — section heading (level 2)

Pasting plain text with monospace segments is supported; there is no code button.

### Length & persistence

The counter tracks up to **4,000** characters. At the cap you can still delete or replace text; you cannot add more until you free space.

On a **saved** scenario, thesis edits **auto-save** with the row. **Save** / **Save as…** includes the thesis (whitespace trimmed on save); **Save as…** copies it to the new name.

Draft tickers keep thesis in memory until the first **Save**.

### Comparables

A filled-in save shows the same **document** icon beside the row name (click only). It opens the narrow **ThesisRail** side shelf — resizable, **Escape** or **Close** to dismiss.

- **Edit** (header, left of **Close**) — opens the same large thesis modal as **Analyze**; edits **auto-save** and the shelf refreshes
- Row **name** — still jumps to **Analyze** for assumptions and charts

Rows without thesis text have no document icon; start a thesis on **Analyze** first.

## How to interpret

> The thesis does not change ROI, CAGR, or chart math — it documents intent next to the numbers.

## Example

On **MSFT · Cloud bet**, open the modal on **Analyze**, add a **Bull case** heading, bold **Azure**, and a bullet on margin — under **4,000** characters. After **Save**, the document icon appears on **Analyze** and **Comparables**. On **Comparables**, open the shelf from the icon, tap **Edit**, tweak a line — the shelf updates without leaving the table.
`,
    status: 'ready',
    location: {
      tab: 'projections',
      view: 'analyze',
      anchor: 'projections.thesis',
    },
    parentId: 'projections.analyze',
    order: 1,
  },
  'projections.comps': {
    id: 'projections.comps',
    title: 'Comparables',
    summary:
      'Build named sets of saved projections, add year-end columns, and sort by a year’s ROI. Tick rows to chart remaining upside or CAGR to that row’s goal year; set Buy/Sell CAGR hints on sort columns.',
    body: `## How it works

### Import projections

- **Import** (header, same on **Analyze**) — drag a JSON projection pack or full save onto the control, or click to browse; only the first file is used if several are dropped

### Comparable sets

- **Set** dropdown — pick a set; double-click to rename
- **+ New** / **Delete** — manage sets
- **Scenarios** checklist — which saved projections (and **Easy** / **P/S** / **P/FCF** / **P/E** basis) appear in the table

### Year columns

No years show until you add them (**+ Year**). Figures are **year-end** share prices and **ROI** vs spot; the sorted year also shows **CAGR** to that year-end.

Click a year header to sort; optional **Buy** / **Sell** CAGR thresholds on that column tint cells (hints only).

### Goal year & table

**Goal year** (when available) drives upside/CAGR summary columns toward a shared horizon (defaults toward **2030** when present).

Click a **name** to open **Analyze** for that save. Tick a row to feed the chart section below.

## How to interpret

> **ROI** is total return spot → year-end goal price; **CAGR** annualizes the same move over calendar time left.

Sorting ranks names for one year — not a forecast that all goals happen. Threshold colors are nudges, not trade signals.

## Example

Three saves in one set, add **2028** and **2030**, sort **2030 ROI** descending. Tick the top row — **Remaining upside %** chart shows how much non-annualized gap remains from each past close to the **2030** goal price on that row’s basis.
`,
    status: 'ready',
    location: { tab: 'projections', view: 'comps', anchor: 'projections.comps' },
    parentId: 'projections',
    order: 2,
  },
  'comparables.cagrChart': {
    id: 'comparables.cagrChart',
    title: 'CAGR to goal',
    summary:
      'Each point is the implied CAGR from that day’s price to a fixed year-end goal if the target is hit. Higher means a better time-weighted path under that assumption. Only names you already ticked on the comparables list appear.',
    body: `## How it works

Each chart point is the **implied CAGR** from that day’s price to your fixed year-end goal price, assuming the target is hit.

The goal year and price stay fixed; only the starting price (and time left) change along the series.

Names on the chart are the projections you already ticked on the comparables list — nothing else is added automatically.

## How to interpret

> **Higher is better** under that assumption: a higher implied CAGR means you need a stronger annualized path from that day’s price to still reach the same year-end goal.

When price has already risen toward the goal, the required CAGR falls.

Hover the line: tooltip rows sort **largest to smallest** at that date; each label has a dot in the same color as its series (including **Target CAGR** when set).

## Example

Same goal: **$200** at year-end **2028**.

- On **2024-01-02** at **$100**, years left ≈ 5 → implied CAGR ≈ **14.9%** (\`(200/100)^(1/5) − 1\`)
- On **2026-01-02** at **$150**, years left ≈ 3 → implied CAGR ≈ **10.1%** (\`(200/150)^(1/3) − 1\`)

Same finish line; a higher starting price leaves less annualized climb still required.

![Implied CAGR to a fixed goal — two dates, same $200 year-end 2028 target](ref:cagr-example)
`,
    references: [
      {
        id: 'cagr-example',
        src: '/guides/comparables-cagr-implied.jpg',
        alt: 'Implied CAGR to a fixed goal — two dates, same $200 year-end 2028 target',
        caption:
          'Same goal price and date; a higher starting price leaves less annualized climb still required.',
      },
    ],
    status: 'ready',
    location: {
      tab: 'projections',
      view: 'comps',
      anchor: 'comparables.cagrChart',
    },
    parentId: 'projections.comps',
    order: 3,
  },
  'comparables.upsideChart': {
    id: 'comparables.upsideChart',
    title: 'Remaining upside',
    summary:
      'Each point is percentage upside left from that day’s price to a fixed year-end goal price — not annualized. As price rises toward the goal, remaining upside falls. Only ticked comparables rows appear.',
    body: `## How it works

Each chart point uses **remaining upside** \`goal / price − 1\` from that day’s close (or today’s spot on the last point) to the **goal price** for the selected chart year and row basis.

The goal year and price stay fixed along the series; only the starting price changes.

Names on the chart are projections you already ticked on the comparables table — switch **Upside %** vs **CAGR %** for the annualized view (**CAGR to goal** guide).

Optional **Target CAGR %** draws a horizontal reference line on the upside chart.

## How to interpret

> **Higher upside** means more non-annualized room to the same finish line from that date.

When price approaches the goal, upside → **0%**. This is **not** CAGR — use **CAGR %** for time-weighted required return.

Hover the line: tooltip rows sort **largest to smallest** at that date; each label has a dot in the same color as its series (including **Target return** when **Target CAGR %** is set).

## Example

Goal price **$200** at year-end **2028**.

- At **$100** today → upside **100%** (\`200/100 − 1\`)
- At **$160** today → upside **25%** (\`200/160 − 1\`)

Same goal; a higher starting price shrinks the raw gap still required.
`,
    status: 'ready',
    location: {
      tab: 'projections',
      view: 'comps',
      anchor: 'comparables.upsideChart',
    },
    parentId: 'projections.comps',
    order: 4,
  },
  'comparables.tradeMarkers': {
    id: 'comparables.tradeMarkers',
    title: 'Trade markers',
    summary:
      'Overlay equity and option activity from the portfolio trade ledger on ticked Comparables upside and CAGR charts (underlying match for options).',
    body: `## How it works

When at least one ticked row has trades in the **portfolio trade ledger**, a **Trades** toggle appears above the chart (same place for **Upside %** and **CAGR %**).

### Marker shapes

- **Green circle** — equity buy
- **Red square** — equity sell
- **Amber ring** — option trade on the underlying (hollow ring)
- **Amber dot** — option lifecycle on the underlying (**Expired**, **Assigned**, **Exercised**)

Dots sit at the chart value for that ticker on the trade date (or the nearest prior price-history date). Only symbols you ticked for the overlay are shown — no extra tickers.

> Trade ledger data is workspace-wide: any logged buy/sell for that ticker counts, not just one portfolio book.

Hover the line: the tooltip shows the usual series values for that date; when **Trades** is on, it also lists matching trades that share the chart anchor date. Option rows name the contract (underlying, expiry, strike, call/put) and use lifecycle labels instead of plain **Buy** / **Sell**.

## How to interpret

Markers are timing context, not recalculated returns. **Y** is the implied upside or CAGR **on that history date**, not P&L from the trade.

Compare when you bought or sold against the path the ticker needed to reach your comparables goal.

## Example

You tick **PLTR** and toggle **Trades**. A **Sell to open (option)** marker rings an amber hollow dot on the date you sold calls; an **Expired** row fills amber on expiry. Equity buys and sells keep green and red markers.
`,
    status: 'ready',
    location: {
      tab: 'projections',
      view: 'comps',
      anchor: 'comparables.tradeMarkers',
    },
    parentId: 'projections.comps',
    order: 5,
  },

  portfolio: {
    id: 'portfolio',
    title: 'Portfolio',
    summary:
      'Models one or more investing books in your chosen display currency: chart and year grid, shared Actuals, Cash and Positions configuration, optional perpetual Growth, and Contribution effectiveness.',
    body: `## How it works

**Portfolio** holds named books you can switch with the **Portfolio** picker (**New**, **Copy**, **Manage…**).

### Workspace tabs

- **Chart** — value timeline and **Value by year** for the selected book
- **Actuals** — shared month-end **Portfolio value** and **Money in** (all books read the same history)
- **Cash**, **Positions**, **Growth** — configure the selected book
- **Performance** — executed buy/sell ledger and P&L (does not change Positions)
- **Contribution effectiveness** — time-to-goal math for extra deposits

### Display currency

**USD** or **CHF** toggles how numbers are shown. Amounts are stored in the currency you enter on deposits; CHF view converts with a live **USD→CHF** rate when needed.

> **Actuals** and **History** investing series are shared — one portfolio-value track for every book.

## How to interpret

Each book is an isolated scenario (cash, holdings, actions). The picker only changes which book you edit; it does not merge books on the chart.

## Example

**New** → rename in **Manage…** → add holdings on **Positions** and deposits on **Cash** → **Chart** shows **Now** from the live book and forward years from plans. A second book via **Copy** starts from the same structure without touching **Actuals**.
`,
    status: 'ready',
    location: { tab: 'portfolio', anchor: 'portfolio' },
    parentId: null,
    order: 0,
  },
  'portfolio.chart': {
    id: 'portfolio.chart',
    title: 'Chart',
    summary:
      'Portfolio value over time (past actuals → Now → projected years) plus a year grid. Modes, overlays, and From/To range; edit planned trades and opening cash inline in the grid.',
    body: `## How it works

Timeline runs **From** / **To** calendar years (custom range or **Inputs only** to snap back to years with data).

### Chart display

- **By position** — stacked bars per holding (+ cash)
- **Portfolio value** — single total bar

Optional right-axis overlays:

- **Cash / invested** — invested vs cash mix
- **ROI** — return overlay when actuals exist
- **Target** — compounding line from **Year**, **Anchor**, and **Rate** (uses **Money in** in past years, planned **Cash** deposits later)

Past years use **Actuals → Portfolio value** (last month in each year). **Now** is the live book; future bars follow projections, deposits, and actions.

Click a past year bar to open the detail panel below the chart.

### Past year detail (Total / Positions)

Recorded actuals are a **single year-end total** per year — the app does not store how value was split across holdings in that past year.

- **Total** (default) — one portfolio sum; no per-position breakdown
- **Positions** — pie and table use your **current (Now) positions** mix, **scaled** to that year’s recorded total

> **Positions** on a past year is an estimate only — not a historical allocation. When today’s live book total differs from that year’s recorded total, the panel shows the gap before scaling.

Your **Total** / **Positions** choice is remembered across reloads (same pattern as other chart toggles).

### Value by year

Grid of year columns for holdings, **Cash**, and totals.

Click a **position** name in the first column to jump to **Positions**, **Cash**, or **Growth** (when the growth row appears). The target expands, scrolls into view, and highlights briefly. **Total** stays in place.

### Planned actions in the grid

On each **position** row, year columns (not **Now**) support inline **buy/sell** editing:

- Blue **▸** when a planned trade exists — click to change type, year, shares, price, or remove it
- Faint **+** on hover when empty — click to add a trade for that position and year

Same rules as **Positions → Intended actions**; multiple trades can share one year.

### Cash in the grid

- **Cash** row, **Now** only — click the pencil to edit **current cash (opening)** (same as the first row on the **Cash** tab)
- **Now** and future **Cash** year columns show a blue **▸** — hover or tap for a **cash ledger** (opens in a floating panel, not clipped by the grid) through year-end: **Start** (period-beginning cash), then planned deposits, intended sells/buys, and a **running balance** after each step
- **Start** is opening cash on the plan’s opening calendar year, or carry-over from the prior year on later years — it is not a ledger row and does not move when you change ordering
- **End** on a calendar-year ledger always matches that year’s **Cash** table cell; **Start** on **2027** and later always matches the prior year’s **Cash** cell. Flow deltas plus **Start** equal **End** (same USD book as the grid, including CHF nominal and Budget-surplus deposits after FX)
- **Now** ledger **Start** matches the **Now** table cell (opening cash); **End** matches the **current calendar year** **Cash** column when the year’s planned flows are included
- Inside the ledger, pick **Optimistic**, **Pessimistic**, or **Stated date** ordering. The choice is remembered across cells and reloads. **Year** cash totals stay the same; only the **path** (and possible **shortfall** callout) changes
- **Optimistic** — undated rows use illustrative **(assumed)** dates with deposits and sells before buys. **Pessimistic** — undated rows use **(assumed)** dates with buys first. **Stated date** — dated rows first (month → 15th); undated rows grouped at period-end as **(year only)**
- **Buy/Sell** lines show the intended price per share or contract in your display currency (**auto** when the plan uses scenario or live price instead of an explicit trade price)
- Optional **Month** on deposits (**Cash** tab) and planned trades pins rows to the **15th** of that month
- Rows where the running balance goes negative show the **shortfall** for the active ordering. Past months still appear on the **Now** ledger when the full remaining deposit for the year counts in cash math
- Surplus-linked deposits need a valid FX rate — otherwise the ledger shows **needs FX** instead of guessing a USD amount
- Past **Cash** year cells have no ledger (read-only values only)

**Now** for holdings still reflects shares held today; planned buys/sells apply from their year onward.

## How to interpret

> Planned trades in a future year do not change the **Now** column for holdings — only forward years.

Extend **To** to see projection-linked growth or perpetual **Growth** % after the last explicit input year.

## Example

**By position**, **From 2022 · To 2030**, one stock linked to a saved projection. Click **▸** on **2027** to set a **Buy**; the chart and **Cash** row update from that year. On **Cash → Now**, set opening cash to **50K** without leaving the **Chart** tab.
`,
    status: 'ready',
    location: { tab: 'portfolio', view: 'chart', anchor: 'portfolio.chart' },
    parentId: 'portfolio',
    order: 1,
  },
  'portfolio.actuals': {
    id: 'portfolio.actuals',
    title: 'Actuals',
    summary:
      'Recorded portfolio history: month-end total value and yearly money-in. Shared by default across books or separate per portfolio in Settings; the Chart past uses value actuals.',
    body: `## How it works

**Settings → Portfolio actuals** chooses **Shared actuals** (default) or **Separate per portfolio**.

### Shared mode

Two views of the **same shared record** (not per book): **Portfolio value** and **Money in**. Label: **Same record for every portfolio.**

### Separate per portfolio

Each book has its own value actuals and money-in on this tab. Label: **Actuals for this portfolio only.** **Overview** and **History** use the linked book’s record for each portfolio series.

Switch **Portfolio value** / **Money in** with the inner tabs. Opening this guide lands on **Portfolio value**.

## How to interpret

Gaps or stale months surface in **History** completeness hints; filling value here fixes past bars on **Chart** for the active record (all books in shared mode, this book in separate mode).

CHF display with USD-native entries waits on a live rate before converting stored USD actuals.

## Example

In **Shared actuals**, enter **display currency 250k** for **2024-11** under **Portfolio value**. Every book’s **Chart** shows that point in **2024** past bars. In **Separate per portfolio**, only the book you edit gets that month until you enter data on other books.
`,
    status: 'ready',
    location: { tab: 'portfolio', view: 'actuals', anchor: 'portfolio.actuals' },
    parentId: 'portfolio',
    order: 2,
  },
  'portfolio.cash': {
    id: 'portfolio.cash',
    title: 'Cash',
    summary:
      'Opening cash and planned deposits by year — per portfolio or one shared plan (Settings). Fixed or Budget-surplus amounts, optional perpetual yearly deposit; proceeds and buys flow through the cash book.',
    body: `## How it works

In **Settings → Portfolio cash**, choose **Separate per portfolio** (default) or **Shared cash** (one plan for every book, like Actuals).

### Cash & deposits

- **Opening row** — **Current cash (Cash tab)** / **Current cash (opening)** for this calendar year (cannot be removed). Amounts you type are stored as **USD or CHF nominal** on the row (same as the portfolio **display currency** when you save); the other display currency uses **live USD/CHF spot**. **Performance → Activity** and **Chart Now** use this opening figure. **Performance → Value** uses **per-day settlement cash** from the Trade log (wires on their dates + trade proceeds); it does **not** add the opening row on every historical day — log a **wire** if that cash should move Value on a specific date.
- **+ Deposit** — explicit year rows: **Fixed** amount or **% of net surplus** from a linked Budget scenario (needs FX when surplus is CHF and book is USD); optional **Mo** month (blank = year-only plan)
- **Perpetual yearly** — after the last explicit deposit year, repeat a fixed or surplus-linked amount each year
- **Copy cash…** — per-portfolio mode only: push opening + deposits + perpetual row to other books

Shared mode shows: **Same cash plan for every portfolio.**

Columns show plan vs already deposited vs **Cash after** that year.

> **Already deposited** on the current calendar year — portion of that row’s plan already inside **opening cash** (common for Budget surplus received early). The **Chart** / value table **Now** column uses opening only; the current year’s **Cash** column adds the **remainder** (planned minus already). After year rollover, older deposit rows stay for history but no longer add to today’s year columns — keep **opening cash** in sync instead.

> Sale proceeds from **Positions** land in cash; buys spend cash in their action year.

## How to interpret

Deposits are plan lines — they move **Cash** on the **Chart** / grid in future years, not **Actuals Money in** unless you also record contributions there.

Surplus-linked rows resolve when Budget net and FX are available.

If a row’s linked Budget scenario was deleted, the scenario picker shows **Missing budget scenario** in amber — surplus preview and planned amounts use **0** until you pick a live scenario.

## Example

Opening **display currency 10k**, **2026** fixed deposit **5k**, perpetual **+2k/yr** after **2028**. A **2027** sell on **Positions** adds proceeds to **2027** cash before the next buy spends it.
`,
    status: 'ready',
    location: { tab: 'portfolio', view: 'cash', anchor: 'portfolio.cash' },
    parentId: 'portfolio',
    order: 3,
  },
  'portfolio.positions': {
    id: 'portfolio.positions',
    title: 'Positions',
    summary:
      'Holdings for the selected portfolio: stocks from saved projections, manual marks, and options; sort order; saved projection links; and year buy/sell actions.',
    body: `## How it works

### Holdings list

- **+ Add from projections…** — stock rows tied to **Projections → Analyze** saves (symbol, **Shares** or **Units held**, **Saved projection** path; ETFs, funds, and indexes use **Units**)
- **+ Option**, manual / absolute marks — valued without a projection link
- **Sort** — as added, A–Z, or by value (display order only)

### Options vs manual marks

- **Listed options** — **Now** = contracts × live premium × 100. Negative contracts = short. Quotes refresh with stocks every few minutes; if refresh fails, a dismissible hint by the sidebar explains why and when prices last updated. After expiry the last mark is kept.
- **Manual positions** — unit mark × quantity, or absolute $ by year. Negative qty/mark/totals allowed (shorts, liabilities). Not linked to stock projections.

> **Ticker** fields check live quotes. Wrong symbols show a warning and **No quote** on the row; use the provider’s format (e.g. **BRK-B**, **NESN.SW**). Manual marks skip quote checks.

Expand a row to set **Shares held** or **Units held**, projection basis (**Easy mcap**, **P/S**, etc.), and **Actions** by calendar year (buy/sell quantities).

### Copy positions…

Duplicate holdings to other books (optionally with planned buy/sell actions). Hidden when only one book exists or **Shared positions** is on in Settings. Independent of **Shared cash**.

> Without a **Saved projection**, forward value follows marks and actions only — not the equity path from **Projections**.

Perpetual **Growth** % on the **Growth** tab applies after the last year with explicit inputs.

## How to interpret

**Now** share or unit counts drive the live **Chart** slice; year columns show simulated holdings after planned trades.

Negative quantity or marks are allowed (shorts / liabilities).

## Example

Link **AAPL** to a saved **2028** projection scenario; **2026** action buy **100** shares spends **Cash** from the **Cash** tab. **Chart → By position** shows AAPL’s stack growing along the projection path after **Now**.
`,
    status: 'ready',
    location: { tab: 'portfolio', view: 'positions', anchor: 'portfolio.positions' },
    parentId: 'portfolio',
    order: 4,
  },
  'portfolio.growth': {
    id: 'portfolio.growth',
    title: 'Growth',
    summary:
      'Optional portfolio-level perpetual growth rate applied after the last year with explicit inputs (projections, deposits, actions). Compounds the whole book total forward.',
    body: `## How it works

**Perpetual growth after last projection** is a single **% per year on whole portfolio total**.

It runs **after** the last calendar year that still has specific inputs (linked projection years, deposits, or actions). Leave empty or **0** to disable.

> Stock-level paths come from **Saved projection** links on **Positions** — this tab is only the fallback compounding on the **total** after explicit years end.

Use **Chart** **To** year (and **Inputs only** range) to see outer-year bars where perpetual growth applies.

## How to interpret

Perpetual growth does not replace projection-linked revaluation inside stated years — it extends the total when the model would otherwise go flat.

## Example

Last explicit inputs in **2030**; set **3%** perpetual. **Chart To 2035** shows the total climbing **3%** annually on the **2030** end total in **2031–2035** if no new deposits or trades are added.
`,
    status: 'ready',
    location: { tab: 'portfolio', view: 'growth', anchor: 'portfolio.growth' },
    parentId: 'portfolio',
    order: 5,
  },
  'portfolio.goal': {
    id: 'portfolio.goal',
    title: 'Contribution effectiveness',
    summary:
      'Shows how much sooner extra contributions get you to a wealth goal under a compounding rate. Early dollars shorten time-to-goal disproportionately vs later ones — and the absolute years saved loom larger when assumed CAGR is lower.',
    body: `## How it works

Pick a **goal** amount, a **compounding rate** (CAGR), and a **start** (Now, a projected year-end, or a custom amount).

Wealth compounds at that rate each year. Year-end contributions are added with **no growth in the contribution year** (same timing as portfolio Cash deposits).

### Table rows

Each row is cumulative:

- **Base** — start only, no extras
- **+YYYY** — base plus every contribution through that year

For each row you get the goal date, time from the clock origin, how much **faster** that year’s extras are than the previous row, and **relative effectiveness**.

### Extra sources

- **Stated** — pull deposits from the Cash tab after the start year
- **Custom** — what-if only; they never write back to Cash

## How to interpret

> **Earlier contributions count disproportionately more** than later ones of the same size. A dollar that compounds for more years pulls the goal date forward more than a dollar added near the finish.

**Rel. effect.** makes that concrete: exact time saved per currency unit this year, divided by exact time saved per unit in the **last** contribution year (always **1.00×**). Values above 1× mean that year’s money bought more calendar time than the final year’s money.

That imbalance is especially visible when **assumed CAGR is lower**. Growth alone closes less of the gap, so shifting the same contribution earlier saves **more absolute years**. At a higher rate, relative multiples can look larger, but calendar years clawed back from contributing early shrink because compounding already does more of the work.

Use the chart for the whole path; click a table row for the year-by-year math.

## Example

Start **$100k**, goal **$300k**, same **$20k** contribution — only the year and rate change.

### At 4% CAGR

- +$20k in **2026** → about **4.65 years** sooner than base (rel. effect. ≈ **1.59×**)
- +$20k in **2034** → about **2.93 years** sooner than the prior path (rel. effect. **1.00×**)

### At 10% CAGR

- +$20k in **2026** → about **1.91 years** sooner (rel. effect. ≈ **2.43×**)
- +$20k in **2034** → about **0.79 years** sooner (**1.00×**)

Same early-vs-late story both times; at the **lower** rate the early contribution saves far more **calendar** time.

![Early contributions shorten time-to-goal more — especially at lower CAGR](ref:contrib-effectiveness)
`,
    references: [
      {
        id: 'contrib-effectiveness',
        src: '/guides/portfolio-contribution-effectiveness.svg',
        alt: 'Early contributions shorten time-to-goal more — especially at lower CAGR',
        caption:
          'Same $20k contribution: early money saves more years than later money, and the absolute years saved are larger when assumed CAGR is lower.',
      },
    ],
    status: 'ready',
    location: {
      tab: 'portfolio',
      view: 'goal',
      anchor: 'portfolio.goal',
    },
    parentId: 'portfolio',
    order: 7,
  },
  'portfolio.performance': {
    id: 'portfolio.performance',
    title: 'Performance',
    summary:
      'Log executed equity and option trades by date and premium for the selected portfolio book. Average-cost realized and unrealized P&L (short options vs premium received); bulk JSON/CSV import with IB descriptions.',
    body: `## How it works

The **Performance** tab is an **executed trade ledger** (equities and **listed options**). Each trade stores **USD** or **CHF** for **price** (premium) and optional **feesCurrency** for commissions. Options use **contracts** in the **shares** field with multiplier **100**. Short opens (sell with no position) are options-only. P&L converts into the portfolio **display currency** using the live USD/CHF rate.

> **Apply to portfolio** (equity trades only, checked by default in the trade drawer): also updates **opening cash**, **shares held** on the linked position row, and trims matching **planned actions** in the trade year. Uncheck to log only — same as bulk **import**. Option rows and imports never apply automatically. **Sell** cannot exceed **shares held** on the row. Several equity rows on one ticker → pick the row before saving. **Edit** / **Delete** reverts a prior apply before changing the ledger.

> **Trade cash flows** (net capital, peak net invested, MWR flows, ledger realized from premiums) use **ECB daily USD/CHF on each trade date** (one batched fetch per visit, cached locally). If Frankfurter is down, cash flows use **live spot** for ~30 minutes before retrying. **Marks** and terminal NAV still use the **live** spot rate. When any trade-date FX fallback applies, an **amber banner** appears above the stats and affected cards show a small **FX** badge.

> When equity **ledger** share counts disagree with **Positions** (common after **import** with **Apply to portfolio** off, or legacy rows), a **Ledger vs Positions** amber banner lists per-symbol counts. Chart and **Value** use **Positions** marks; Performance P&L uses the trade log — align with **Apply to portfolio** on new equity trades or edit **Positions** manually.

### Adding trades

- **+ Trade** — choose **Equity** or **Option**; OCC or IB description (e.g. HIMS 16OCT26 25 P), contracts, USD premium, optional **CHF** fee currency, lifecycle **Event** (expire / assign / exercise). On **assign** or **exercise**, **Linked trade** picks the follow-on stock row on this book (same underlying, date within 7 days, shares ≈ contracts × multiplier) or **None** to clear; imports still set **linkedTradeId** on the option row only
- **Positions** → expand a stock row → **Log trade** — opens the trade drawer on **Positions** (prefilled symbol); does not switch to **Performance**
- When the symbol matches an equity row on this book (not an option), **Use position** fills **shares** from **Positions** and **price** from the current mark (quote, manual, or history). On save, the trade **auto-links** to the position when the ticker matches **exactly one** equity row (ambiguous or option rows stay unlinked)

> Equities: uppercase tickers. Options: OCC symbol or parsed IB description.

### Editing

Use **Edit** or **Delete** on any row in the trade log. When a trade was saved with a **holdingId** link, expand the log to see **Position** and jump to that row in **Positions**.

**+ Trade** opens **Equity**, **Option**, or **Wire**. Wires are deposits and withdrawals for TWR (not Cash-tab year deposits).

The **Trade log** lists trades and wires on one timeline. Filter chips **All | Equities | Options | Wires** sit in the section header (right on wide screens, wrap below the title on narrow) so you can switch filters while the log is **collapsed**; the **(n)** count beside **Trade log** is the row count for the **active** filter (including **(0)**). Expand to see rows, edit, delete, or paste wire **CSV**. Choice is saved per book. **Equities** respect the scope select; the **Options** filter stays whole-book. **Wires** (and wire rows in **All**) appear only on **Whole portfolio** — they are hidden on one stock. Wire rows show **Deposit** or **Withdrawal** with amount in display currency; **Edit** and **Delete** in the log. Paste wire **CSV** when **Wires** is selected (whole portfolio only). **Implied** TWR cash top-ups appear in a compact list and the return-chart footnote — not as wires and not in deposit totals.

### Scope

The header **select** switches **equity** scope only (**Whole portfolio** or one stock ticker). **Options** are always summarized in **Options P/L (whole book)** below the return chart — not in the scope dropdown.

- **Whole portfolio** — rollup across every **stock** that has any logged trade on this book, including **closed** names (fully sold) and symbol-only trades you never sized in **Positions**
- **One ticker** — summary cards, **By symbol**, and **Trade log** show only that **stock**; option rows stay in the book-wide Options P/L block. Performance **wires** do not apply to one stock — return **Value**, **Net invested**, and **Activity** deposit totals use that ticker's trade cash only (same as books with no wire log).

> Realized P&L on closed tickers still counts in the whole-portfolio rollup. Whole-book **snapshot** cards still include options in total P&L.

> **Peak portfolio value** on the **whole portfolio** uses **Cash tab** balances plus trade-ledger marks over time (year-level cash; marks on trade dates). On **one stock** scope it is **positions only** (no Cash-tab cash). **MWR** on the whole book ends on Cash-tab cash today plus all open marks (shorts count as liabilities); **one stock** scope uses position MTM only.

### Stats blocks

- **Activity** — trade, buy, and sell counts; first / last trade; holding period and open/closed **status** on one ticker; **open · closed symbol counts** on whole portfolio; **peak net invested capital** and **peak portfolio value** for the scope. **Peak portfolio value** on **one stock** is the running peak of **that scope’s marked positions only** (no Cash-tab cash). On **whole portfolio**, it includes Cash-tab cash plus positions, and **Current cash (Cash tab)** matches the Cash tab opening row in the active **USD/CHF** display currency. It is not **Cash after year** and not daily settlement cash from the trade log. When wires are logged, **Total deposits** and **Total withdrawals** (Performance wire log only; not implied top-ups) appear on **whole portfolio** only — not on one stock. The section shows when there are trades **or** wires.
- **Position** (single ticker) — ledger shares, average cost / breakeven, gross buys, sell proceeds, % sold, open cost basis, current value
- **TWR** — time-weighted return **per ticker** using the same progression math as the return chart on that symbol’s trades (settlement cash from its buy/sell flows; book **wires** only when it is the **only** equity on the book). Multi-ticker books do **not** split wires across rows. In **one-ticker** scope, the row matches the snapshot/chart TWR for that name. Shows **Unavailable** when price history cannot cover the window

Whole-portfolio **By symbol** lists **open** ledger rows first (status, **TWR**, return on buys, **Concentration**). Fully sold tickers sit under **Closed positions (N)** (collapsed by default); their realized P&L still rolls into snapshot cards and totals above.

### Snapshot return

A highlighted card shows **today’s** totals for the current scope:

- **$** — realized + unrealized P&L (display currency)
- **%** — on **whole portfolio**, total P&L ÷ **peak net invested capital** (most of your own money at work at any point). With **wires** logged, peak uses cumulative Performance wires (same as chart **Net invested**); without wires, peak tracks the most open **cost basis** you had at work (sells reduce by basis removed, not sale proceeds). On **one stock** scope, **%** uses **current** net capital for that symbol (matches the subtitle); peak and current net in Activity/Position stats are also for that scope only — not the whole book.
- **Net capital** subtitle — without wires, **current** open cost basis on positions still open in scope; with wires logged, trade cash net (buys minus sell proceeds) for this line on **whole portfolio** only (wires are not split per ticker)
- Tap any snapshot or stat **card** for a **detail drawer**: formula, inputs, per-symbol rows (equity vs option), and Chart vs Performance reconciliation on Total P/L and Net capital
- **TWR** — cumulative **linked** time-weighted return on **open positions only** in scope (equities and options), using the same daily math as the **TWR** return chart. The last chart point matches this card. Shows **n/a** with a short reason when price history cannot cover the window
- **MWR (annualized)** — money-weighted return (**XIRR**) from all **trade cash flows** in scope, including **options**, plus ending **mark-to-market** for open positions in scope. On **whole portfolio**, terminal value includes **Cash-tab** cash today; on **one stock** scope it is **position MTM only** (book cash is excluded so IRR is not inflated). Same **n/a** pattern when IRR cannot be solved
- **Gross buys** — cumulative buy notionals (secondary line; includes rebuys funded from sales)

When open **equity** shares are marked from cached **price history** instead of a live quote, the card lists the symbol and history close date. **Options** use live option quotes, manual marks, or intrinsic value from the underlying — daily history is never fetched for OCC symbols.

### Return progression

Below **Activity**, one line chart with a **Value** (or **CHF**) / **TWR** toggle (default **Value**, remembered per book) tracks the scoped book from the first trade through today (equities and options), or from the first Performance **wire** when that date is earlier than the first trade (cash-only days before the first buy show wire-funded **Value** at flat **TWR**). When you have logged **wires** but **no trades yet**, the chart still appears from the first wire date: **Value** follows settlement cash from wires (flat at 0% **TWR** until positions exist). Whole-book scope = all symbols on the book; one-ticker scope = that equity row plus options on the same underlying.

### Chart modes

- **TWR** — cumulative linked time-weighted return on **full NAV** (positions + **floored derived settlement cash**) when you log **wires** in the Trade log (deposits / withdrawals — **not** Cash-tab year deposits). Daily link: (end full NAV − start full NAV − external flow) ÷ (start full NAV + external flow), **ECB trade-date FX** on marks and flows when loaded. Buys, sells, and option lifecycle events are **internal** (they move cash and positions, not external flow). With **no** wire rows, FMT falls back to an **approximate** IBKR-style link on **positions-only** NAV (trade-day cash neutralization); a muted chart note says so. In **CHF** display, past daily marks use the latest loaded **ECB USD/CHF on or before that day** (not today’s spot between trade dates), so the TWR line matches trade cash flows.

> **Wire CSV:** paste generic columns flowDate,direction,amount,currency, or an **IBKR** Activity Flex Cash Transactions export (Settle Date, Amount, Type, Currency or CurrencyPrimary; optional Description). Non-transfer rows such as dividends are skipped. Use the Trade log when **Wires** is selected.

- **Value** — each day is scoped value in display currency: open **positions** marked from **daily price history** (trade-date FX when loaded) on past days and **live quotes** on today, plus **settlement cash through that day**. On **whole portfolio**, cash includes Performance **wires** on each wire date (including any pre–first-trade seed) plus buy/sell cash from all trades. On **one stock**, cash comes from that ticker's trades only — not book-wide wires. Cash does **not** repeat the Cash-tab opening row on every day. A stock sale does not drop Value — proceeds stay in settlement cash. Only logged **withdrawals** shrink cash (whole portfolio). **Activity → Current cash (Cash tab)** is still the opening row, not this cash leg. **Net invested** overlay is cumulative wires on whole portfolio (trade cash on one stock; not implied top-ups). **TWR** linking uses the same floored settlement cash on positions (no Cash-tab opening baseline).

### Net invested overlay

**Net invested** is its own toggle beside **Trades** (not inside the **TWR | Value** group). It works in **both** modes. When on, the chart draws cumulative **Net invested** as a filled area plus line. In **Value** mode it shares the **left money axis** with portfolio value (one scale). In **TWR** mode the left axis stays **%**; the right money axis uses the **same dollar range** as portfolio value and net invested on screen (not a separate auto-scale on net invested alone).

With **wires** logged, **Net invested** = cumulative external wires (deposits minus withdrawals) in display currency — same ledger as the Trade log wire rows, stepped on each flow date (**ECB trade-date FX** when loaded). It is **not** buy notionals minus sell proceeds.

With **no** wires (approximate TWR), **Net invested** follows **open cost basis** on your positions (average-cost ledger). Buys add basis; sells reduce it only by the **cost basis removed**, not the cash you received — so a profitable sale does not drag net invested below zero. Log **wires** when you want true external deposits and withdrawals instead of inferring flows from trades.

Tooltip rows use **Portfolio value**, **TWR (cumulative)**, **Net invested**, and **Return** (money returned = portfolio value − net invested). In **Value** mode, **Return** also shows **(Return ÷ Net invested)** as a percent when net invested is large enough to be meaningful. When implied settlement-cash top-ups exist for TWR, a short footnote points to the implied top-ups list.

> **Marks on the chart:** **Past** days use the latest daily **history close** on or before that date (weekends/holidays carry the prior session). **Today** uses live **quote** or **manual** marks like the snapshot cards. A muted note under the chart lists missing history or carried closes more than seven days old on past dates.

The TWR line is **green above zero** and **red below zero**. Toggle **Trades** for equity buy/sell dots and option lifecycle dots (amber). **Scroll to zoom**; when zoomed, **drag to pan** or **Reset** / double-click (same as Comparables **Remaining upside**).

### Options P/L (whole book)

When the book has option trades, an **Options P/L** block (amber panel) shows **book-wide** totals — independent of the equity scope. The section starts **collapsed**; expand or collapse with the header (state is remembered per book after reload). The **By underlying** sub-table has its own collapse control when present.

- **Realized / unrealized / total** P&L (display currency)
- **Premium received** and **premium paid** (separate lines)
- **Open contracts** and **closed series** (one OCC series = fully flat)
- **Win rate** — share of closed series with **total P&L &gt; 0**
- **By underlying** — optional rollup table with its own collapse control (per-underlying detail only; not a scope filter)

### Bulk import, export, clear

- **Export** — downloads all trades on the **current book** as JSON (round-trippable with **Import**; includes **currency**). When the book has Performance wires, the file also includes a **wires** array (same shape as below). Implied TWR top-ups are **not** exported.
- **Clear** — removes every trade on this book after confirm (export first if you need backup). When Performance **wires** exist, the confirm step offers **Also clear wires** (on by default) so you do not leave deposits/withdrawals driving external-flow TWR with no trades; uncheck to keep wires and read the warning
- **Import** — paste JSON or upload **.json** / **.csv**; preview lists rows (incl. **currency**), valid / invalid counts, book reassignment, and duplicates before you confirm. Import **appends** to the **current book** only. Equity rows **auto-link** to a position when the ticker matches exactly one row (same rules as manual saves); optional **holdingId** in the file is kept when valid on this book. JSON exports may include **wires**; those rows append to the Performance wire log (skip duplicate wire **id** on this book).

**Wires in Performance export JSON** (not Cash-tab deposits):

\`\`\`json
"wires": [
  {
    "id": "uuid",
    "portfolioId": "book-uuid",
    "flowDate": "2024-01-15",
    "direction": "deposit",
    "amount": 10000,
    "currency": "USD",
    "note": "optional"
  }
]
\`\`\`

Full app **Export** also stores all wires under \`portfolioExternalCash.flows\` in the save file.

**JSON** — array of trades or \`{ "trades": [ … ] }\`:

\`\`\`json
[
  {
    "symbol": "AAPL",
    "side": "buy",
    "tradeDate": "2024-01-10",
    "shares": 50,
    "price": 185.2,
    "currency": "USD",
    "fees": 1,
    "note": "Broker fill"
  }
]
\`\`\`

**CSV** — header row; \`portfolioId\` optional (reassigned to this book):

\`\`\`
symbol,side,tradeDate,shares,price,currency,fees,note
AAPL,buy,2024-01-10,50,185.20,USD,1.00,Open
AAPL,sell,2025-03-01,10,210.00,USD,,
\`\`\`

Omit **currency** → stored as **USD** (legacy rows without currency are treated the same on load).

**Agent prompt** (copy to your assistant):

\`\`\`
Convert my broker export into Grok Lab portfolio trades for bulk import.
Output CSV with columns: symbol,side,tradeDate,shares,price,currency,fees,note
Rules: side buy|sell; tradeDate YYYY-MM-DD; equity tickers only (e.g. AAPL);
currency USD or CHF when known (else USD); shares and price positive numbers;
fees optional; omit portfolioId.
\`\`\`

Duplicates match the same **instrument**, **event**, symbol, side, date, shares, price, **currency**, **fees**, **feesCurrency**, option **multiplier**, and **linkedTradeId** (not **note**). They can be skipped (default) or imported anyway.

### Save file / agents

Trades live under \`portfolioTrades\` in **Export** / linked JSON. Invalid rows are dropped on import; missing \`id\` values are minted.

- **version** — always \`1\`
- **trades[]** — each row needs \`portfolioId\`, \`symbol\`, \`side\` (\`buy\` / \`sell\`), \`tradeDate\` (\`YYYY-MM-DD\`), \`shares\`, \`price\`; optional \`currency\` (USD/CHF, default USD), \`fees\`, \`note\`, \`id\`, \`holdingId\`

See \`docs/portfolio-trades-schema.md\` in the repo for agent-oriented examples.

## How to interpret

P&L uses **average cost** on the ledger:

- **Realized** — sells vs average basis (fees on buys add to basis; sell fees reduce proceeds)
- **Unrealized** — long: mark × shares − basis; short option: premium credit + mark liability
- **Return on buys** — (realized + unrealized) ÷ gross buy notional

> Marks: linked projection quote or manual position price first; otherwise the latest **history close** (same cache as Comparables). Unrealized is **No mark** only when no quote and no history.

## Example

Buy **10** \`MSFT\` @ **$400** fee **$5**; later sell **4** @ **$450**. Realized on those four uses average cost **$400.50**/sh; **6** shares stay open for unrealized vs today’s quote.
`,
    status: 'ready',
    location: {
      tab: 'portfolio',
      view: 'performance',
      anchor: 'portfolio.performance',
    },
    parentId: 'portfolio',
    order: 6,
  },
  'portfolio.performance.activity': {
    id: 'portfolio.performance.activity',
    title: 'Activity cash figures',
    summary:
      'Why Current cash (Cash tab) and Settlement cash (Value chart) in Activity can differ—they answer different questions and are not a missing-cash bug.',
    body: `## How it works

On **whole portfolio** scope, **Activity** can show two cash lines:

- **Current cash (Cash tab)** — the **opening row** for this calendar year in the active **USD/CHF** display currency. Same number as the Cash tab summary and **Chart Now**. It does not walk daily trade settlement.
- **Settlement cash today (Value chart)** — cash implied by the Performance ledger through today: **wires** on their dates (including any pre–first-trade deposit) plus buy/sell proceeds from logged trades. This is the cash leg inside **Value** on the return chart for today.

> Neither line is “wrong.” They are different views on purpose after v1.0.14.

### Value vs Cash tab on the chart

**Value** builds each day as open positions (history or live marks) plus **settlement cash through that day**. It does **not** copy the Cash-tab opening row onto every historical day.

> Log a **wire** on the Trade log when opening cash (or new external money) should enter **Value** on a specific date.

## How to interpret

- A **higher Cash tab** line with **lower settlement cash** usually means opening cash lives in the Cash tab plan but is **not** wired into Performance yet.
- After sells, **Value** stays level because proceeds sit in settlement cash; only **withdrawal** wires shrink that leg.
- **TWR** with wires uses **floored** settlement cash in full NAV; **Activity** settlement cash here is the **unfloored** walk (can differ slightly when implied top-ups apply).

## Example

Opening cash **50k** on the Cash tab, one **wire** deposit **50k** on first trade day, buy **10k** of stock. **Current cash (Cash tab)** still reads **50k** opening. **Settlement cash today** reads **40k** (50k wire − 10k buy). **Value** today ≈ position mark **+ 40k** settlement cash—not **50k** opening pasted on top.
`,
    status: 'ready',
    location: {
      tab: 'portfolio',
      view: 'performance',
      anchor: 'portfolio.performance.activity',
    },
    parentId: 'portfolio.performance',
    order: 1,
  },

  settings: {
    id: 'settings',
    title: 'Settings',
    summary:
      'Data file, backups, and portfolio preferences. Local-only storage: browser mirror, optional linked JSON on desktop Chrome/Edge, and JSON export/import. No shared cloud database.',
    body: `## How it works

Everything on this page stays on **this device** unless you export or link a file you sync yourself.

### Portfolio

One **Portfolio** panel groups portfolio-wide modes:

- **Cash** — separate per book (default) or **Shared cash**
- **Positions** — separate per book (default) or **Shared positions**
- **Actuals** — **Shared actuals** (default) or separate per book

Switching either mode asks for confirmation. Turning on a shared mode lets you pick which portfolio seeds the shared record (defaults to the one open on **Portfolio**); each book’s prior data is stashed for optional restore.

### Browser storage

Always active — a fast mirror of the **current account** while you edit.

> Clearing site data or uninstalling the browser profile wipes this copy. Keep a **linked file** or **Export** JSON if you need durability.

If a slice (projections, portfolios, **trade ledger**, budget, etc.) fails to load, a yellow **recovery banner** on that tab explains the problem and offers **Download backup** of the raw bytes from before the app overwrote them. The session starts empty for that slice until you import JSON or dismiss the banner; saving edits does not silently destroy the backup copy.

### Linked data file

Desktop **Chrome** or **Edge** can link a JSON file (File System Access API):

- **Open / link file…** / **Re-link file…** — pick (or re-pick) the JSON on this computer
- **Create new file…** — start an empty linked file
- **Try Allow file access…** — optional; often fails on **Brave** (prefer re-link)
- **Auto-save** — **Edits + periodic** (~4s idle plus at least every 30s while editing) or **Edits only** (~4s idle)
- **Save now** / **Unlink** when linked

Link or create the JSON in a **cloud-synced folder** (Dropbox, iCloud Drive, Google Drive, OneDrive, etc.) — the app writes to that file on this machine, and your sync client copies updates outward. On another **desktop Chrome/Edge** PC, **Open / link file…** to the same synced file for continuous save there too. **iPhone/iPad** cannot continuous-link — use **Export / Import** below.

> If the header says **Re-link file**, the app still runs from **browser storage**. Click **Re-link file** in the header or use **Re-link file…** / **Open / link file…** in Settings to pick the same JSON again (recommended on **Brave** and **OneDrive** placeholders). **Try Allow file access…** is secondary and often does not work in Brave.

**Accounts** (same panel) — switch, rename, add, or remove accounts in the catalog; each account has its own data slice in the JSON snapshot.

### Export / Import

- **Export JSON** — current account (same shape as before); includes warmed **USD/CHF daily rates** for trade-era FX when present (not live price history)
- **Export all accounts** — multi-account catalog file
- **Import JSON** — add as new account or replace current (prompt when ambiguous); multi-account **Replace all** lists accounts with invalid snapshots that were skipped
- **Tables (.xlsx)** — Excel-friendly tables only; **not** re-importable

> Import **merges** imported USD/CHF daily rates into the browser cache: dates you already have locally stay put; missing dates are filled from the file.

On devices without linked files, export is the primary backup path.

## How to interpret

Browser storage is convenience; **JSON** is the round-trip backup format. Linked files add continuous save but still need permission after some browser restarts.

## Example

Link **financial-model.json** in synced folder, leave **Edits + periodic** on, edit **Budget** — file updates after idle/periodic saves. Copy the JSON to a phone via **Export**, then **Import** there to restore the same account.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings' },
    parentId: null,
    order: 0,
  },

  'settings.portfolio': {
    id: 'settings.portfolio',
    title: 'Portfolio settings',
    summary:
      'Settings panel that groups portfolio-wide preferences: cash mode and actuals mode, with room for more portfolio toggles later.',
    body: `## How it works

Open **Settings** and find the **Portfolio** section near the top.

### Subsections

- **Cash** — shared vs separate cash plans (**settings.portfolioCash** guide)
- **Positions** — shared vs separate holdings (**settings.portfolioPositions** guide)
- **Actuals** — shared vs separate value actuals and money-in (**settings.portfolioActuals** guide)

> New portfolio-wide settings belong in this section: implement them in **SettingsPortfolioSection** with their own **data-guide-anchor** and child guide id under **settings.portfolio***.

**Comparables charts** — optional default to show trade markers when tickers have ledger trades (**settings.portfolioComparablesTrades**).

Each subsection has its own **Guide** button for detail.

## How to interpret

Cash, positions, and actuals modes are independent — e.g. shared holdings with separate cash plans per book.

## Example

You keep **Shared actuals** for one history record but use **Separate per portfolio** cash so each book’s deposit schedule stays different.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings.portfolio' },
    parentId: 'settings',
    order: 0,
  },

  'settings.portfolioActuals': {
    id: 'settings.portfolioActuals',
    title: 'Portfolio actuals mode',
    summary:
      'Keep one shared value-actuals and money-in record for all books (default), or separate actuals per portfolio.',
    body: `## How it works

### Shared actuals

Default. **Portfolio → Actuals** edits one record for every book. **Overview**, **History**, and charts use that shared store for portfolio investing series (unless you switch to separate mode).

### Separate per portfolio

Each book stores **actuals**, **actualsCurrency**, and **portfolioMoneyIn** on the portfolio JSON. **Portfolio → Actuals** shows **Actuals for this portfolio only.**

> Turning on shared actuals opens a confirmation with portfolio and display-currency pickers. The choice seeds **both** portfolio value actuals and money-in. Changing the portfolio re-defaults currency.

Each book’s previous actuals are **stashed** when you enable shared mode.

## How to interpret

Money-in follows the same mode as value actuals — no split where value is shared but contributions stay per book.

## Example

Books **Growth** and **Conservative** each had different **2024** month-end values. You enable **Shared actuals** while **Growth** is open — both books’ charts read Growth’s values until you edit the shared record; Conservative’s old values stay in stash if you switch back and choose **Restore stashed**.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings.portfolioActuals' },
    parentId: 'settings.portfolio',
    order: 2,
  },

  'settings.portfolioCash': {
    id: 'settings.portfolioCash',
    title: 'Portfolio cash mode',
    summary:
      'Use separate cash plans per portfolio book, or one shared cash record for all books — independent from actuals mode.',
    body: `## How it works

### Separate per portfolio

Default. **Portfolio → Cash** edits only the selected book. **Copy cash…** can push the plan to other books.

### Shared cash

One opening balance and deposit schedule for **every** portfolio. **Portfolio → Cash** shows **Same cash plan for every portfolio.**

> Turning on shared cash opens a confirmation with portfolio and display-currency pickers (defaults from the book open on Portfolio). Changing the portfolio re-defaults currency.

Each book’s previous cash is **stashed** when you enable shared mode.

## How to interpret

Overview, History, and charts use the active mode: shared cash applies to all linked portfolio series at once.

## Example

Books **Growth** and **Conservative** each had different deposits. You enable **Shared cash** while **Growth** is open — both books now follow Growth’s cash plan; Conservative’s old plan stays in stash if you switch back and choose **Restore stashed**.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings.portfolioCash' },
    parentId: 'settings.portfolio',
    order: 0,
  },

  'settings.portfolioPositions': {
    id: 'settings.portfolioPositions',
    title: 'Portfolio positions mode',
    summary:
      'Use separate holdings per portfolio book, or one shared positions list for all books — planned actions stay per book.',
    body: `## How it works

### Separate per portfolio

Default. **Portfolio → Positions** edits only the selected book. **Copy positions…** can push holdings to other books (optional planned actions).

### Shared positions

One holdings list (stocks, options, manuals, year overrides, sort order) for **every** portfolio. **Portfolio → Positions** shows **Same positions for every portfolio.**

> Turning on shared positions opens a confirmation with a portfolio picker (defaults to the book open on Portfolio). Planned **buy/sell actions** stay on each book.

Each book’s previous holdings are **stashed** when you enable shared mode.

### Switch back

Choose **Separate per portfolio** — **Restore stashed** or **Apply shared to all** (same pattern as shared cash).

## How to interpret

Charts and grids read the active mode. Shared positions apply to every linked portfolio series at once; action scenarios can still differ per book.

Top-bar **Copy** clones a book with its actions; holdings come from the shared list when shared mode is on.

## Example

Books **Growth** and **Conservative** share the same tickers but different 2028 sell plans. Enable **Shared positions** while **Growth** is open — both books show Growth’s shares and options; each book keeps its own action rows.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings.portfolioPositions' },
    parentId: 'settings.portfolio',
    order: 1,
  },

  'settings.portfolioComparablesTrades': {
    id: 'settings.portfolioComparablesTrades',
    title: 'Comparables trade markers',
    summary:
      'Choose whether Comparables upside and CAGR charts start with the Trades overlay on when ticked symbols have ledger trades.',
    body: `## How it works

When enabled, opening or refreshing a Comparables chart with eligible trades turns **Trades** on automatically. You can still toggle it off for that session on the chart.

The preference is stored in the browser (not in export JSON).

> See **Trade markers** under Comparables for dot colors, tooltips, and ticker matching.

## How to interpret

Use this when you usually compare execution timing against goal paths. Leave off if you prefer a clean chart unless you opt in each time.

## Example

You log buys often while screening comparables. Enable the default — tick **AAPL** and **MSFT**; both charts open with buy/sell dots without an extra click.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings.portfolioComparablesTrades' },
    parentId: 'settings.portfolio',
    order: 3,
  },

  'settings.feedback': {
    id: 'settings.feedback',
    title: 'Send feedback',
    summary:
      'Anonymous bugs, ideas, and questions from the header. Type, your words, and automatic app context always go through; optional email only if you want a reply when the ticket is resolved.',
    body: `## How it works

Open **Feedback** in the page header.

### What you send

- **Type** — **Bug**, **Idea**, or **Question**
- **Description** — your words in the text box
- **Email (optional)** — leave blank to stay anonymous; if you enter it, we use it only to notify you about this ticket
- **Automatic context** — app version, build id, current page, browser type (read-only; not edited)

Each submission gets a **ticket id** (for example **FMT-ABC123**). The success screen shows **Ticket #…** so you can match a future notification.

### Privacy

> Feedback is **anonymous** when you leave **Email** blank. We do **not** send your **name** or **account data**. Email is included in the Web3Forms relay **only** if you typed it. We do **not** collect your IP in the submission.

### Spam checks

- Complete the **hCaptcha** checkbox before **Send** unlocks (Web3Forms free integration).
- Hidden honeypot plus about **60 seconds** between sends and **10 per day** on this browser.

## How to interpret

Submissions are handled by the maintainers; not every note becomes a backlog item.

## Example

On **Portfolio**, open **Feedback**, choose **Question**, ask how **Contribution effectiveness** picks its start year, and send — the note includes **Portfolio** and your browser type automatically. If you add an email, save the **Ticket #FMT-…** line for reference.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'settings.feedback' },
    parentId: 'settings',
    order: 2,
  },

  'system.releaseLog': {
    id: 'system.releaseLog',
    title: 'Release log',
    summary:
      'A short, user-facing history of production updates — version, build id, and what changed when **v1-prod** ships.',
    body: `## How it works

Use the small **Release log** link at the bottom of the sidebar.

### What you see

- **This build** — package version and git build id baked in at deploy time
- **Entries** — date, optional prod commit id, and plain-language notes for each production promotion

> Entries are maintained in the repository when **DEV** is promoted to **v1-prod** (see ship workflow). Upcoming work may show as **upcoming** before it ships.

## How to interpret

This is a devlog for curious users, not release notes for every local edit. Production deploys must have a matching top entry.

## Example

After a prod deploy, open **Release log** — the first entry headline matches what shipped; the header shows the same build id you are running now.
`,
    status: 'ready',
    location: { tab: 'settings', anchor: 'release-log' },
    parentId: null,
    order: 2,
  },
}

for (const [guideId, chapters] of Object.entries(GUIDE_BOOK_CHAPTERS)) {
  const guide = GUIDES[guideId]
  if (guide) guide.bookChapters = chapters
}

/** Matches App sidebar top-to-bottom (Life → Investing → System). */
const TAB_ORDER: AppTab[] = [
  'overview',
  'income-cost',
  'savings',
  'history',
  'projections',
  'portfolio',
  'settings',
]

/** Sidebar section labels for the registry index. */
const SIDEBAR_SECTIONS: { id: string; label: string; tabs: AppTab[] }[] = [
  {
    id: 'life',
    label: 'Life',
    tabs: ['overview', 'income-cost', 'savings', 'history'],
  },
  {
    id: 'investing',
    label: 'Investing',
    tabs: ['projections', 'portfolio'],
  },
  {
    id: 'system',
    label: 'System',
    tabs: ['settings'],
  },
]

export function getGuide(id: FeatureGuideId): FeatureGuide | undefined {
  return GUIDES[id]
}

/** True only when the guide exists and is marked ready for in-app Guide buttons. */
export function isGuideReady(id: FeatureGuideId): boolean {
  return getGuide(id)?.status === 'ready'
}

/** Parent guide from `parentId`, if registered. */
export function getParentGuide(id: FeatureGuideId): FeatureGuide | undefined {
  const guide = getGuide(id)
  if (!guide?.parentId) return undefined
  return getGuide(guide.parentId)
}

/** Root-to-parent chain for breadcrumbs (excludes `id` itself). */
export function getGuideAncestors(id: FeatureGuideId): FeatureGuide[] {
  const ancestors: FeatureGuide[] = []
  let current = getParentGuide(id)
  while (current) {
    ancestors.unshift(current)
    current = getParentGuide(current.id)
  }
  return ancestors
}

/** Direct children of this guide, ordered like the sidebar tree. */
export function listChildGuides(id: FeatureGuideId): FeatureGuide[] {
  return Object.values(GUIDES)
    .filter((g) => g.parentId === id)
    .sort((a, b) => a.order - b.order)
}

export function listGuides(): FeatureGuide[] {
  return Object.values(GUIDES).sort((a, b) => {
    const ta = TAB_ORDER.indexOf(a.location.tab)
    const tb = TAB_ORDER.indexOf(b.location.tab)
    if (ta !== tb) return ta - tb
    return a.order - b.order
  })
}

function guideTabGroup(tab: AppTab, all: FeatureGuide[]): GuideTabGroup {
  const byId = new Map(all.map((g) => [g.id, g]))

  function childrenOf(parentId: string): GuideTreeNode[] {
    return all
      .filter((g) => g.parentId === parentId)
      .sort((a, b) => a.order - b.order)
      .map((guide) => ({ guide, children: childrenOf(guide.id) }))
  }

  const roots = all
    .filter((g) => g.location.tab === tab && (g.parentId == null || !byId.has(g.parentId)))
    .sort((a, b) => a.order - b.order)
    .map((guide) => ({ guide, children: childrenOf(guide.id) }))
  return { tab, label: TAB_LABELS[tab], roots }
}

export function listGuideTree(): GuideTabGroup[] {
  const all = listGuides()
  return TAB_ORDER.map((tab) => guideTabGroup(tab, all)).filter((g) => g.roots.length > 0)
}

/** Registry index: sidebar sections, then page tabs left-to-right within each page. */
export function listGuideSidebarTree(): GuideSidebarSection[] {
  const all = listGuides()
  return SIDEBAR_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    tabs: section.tabs
      .map((tab) => guideTabGroup(tab, all))
      .filter((g) => g.roots.length > 0),
  })).filter((s) => s.tabs.length > 0)
}
