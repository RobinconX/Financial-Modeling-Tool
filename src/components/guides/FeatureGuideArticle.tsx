import { resolveBookChapterLinks } from '../../lib/financialClarityBook'
import {
  getGuide,
  getGuideAncestors,
  listChildGuides,
  type FeatureGuide,
  type FeatureGuideId,
} from '../../lib/teachings'
import { GuideMarkdown } from './GuideMarkdown'
import { useFeatureGuide } from './FeatureGuideProvider'

type Props = {
  id: FeatureGuideId
}

function RelatedLink({
  guide,
  onSelect,
}: {
  guide: FeatureGuide
  onSelect: (id: FeatureGuideId) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(guide.id)}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/5"
    >
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-sky-300/90 hover:text-sky-200">
        {guide.title}
      </span>
      {guide.status === 'draft' ? (
        <span className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide bg-white/5 text-white/35">
          Draft
        </span>
      ) : null}
    </button>
  )
}

export function FeatureGuideArticle({ id }: Props) {
  const { showIndex, openGuide } = useFeatureGuide()
  const guide = getGuide(id)
  if (!guide) return null

  const isReady = guide.status === 'ready'
  const bookLinks =
    isReady && guide.bookChapters?.length
      ? resolveBookChapterLinks(guide.bookChapters)
      : []
  const ancestors = getGuideAncestors(id)
  const children = listChildGuides(id)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-white/10 px-4 py-3">
        <nav aria-label="Breadcrumb" className="mb-2 text-[12px] leading-snug text-white/45">
          <ol className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
            <li className="inline-flex min-w-0 items-baseline gap-x-1">
              <button
                type="button"
                className="font-medium text-sky-300/90 transition hover:text-sky-200"
                onClick={showIndex}
              >
                Guides
              </button>
            </li>
            {ancestors.map((ancestor) => (
              <li key={ancestor.id} className="inline-flex min-w-0 items-baseline gap-x-1">
                <span aria-hidden className="shrink-0">
                  {' / '}
                </span>
                <button
                  type="button"
                  className="truncate font-medium text-sky-300/90 transition hover:text-sky-200"
                  onClick={() => openGuide(ancestor.id)}
                >
                  {ancestor.title}
                </button>
              </li>
            ))}
            <li className="inline-flex min-w-0 items-baseline gap-x-1">
              <span aria-hidden className="shrink-0">
                {' / '}
              </span>
              <span className="truncate font-semibold text-white" aria-current="page">
                {guide.title}
              </span>
            </li>
          </ol>
        </nav>
        <h2 className="text-sm font-semibold tracking-wide text-white">{guide.title}</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-white/50">{guide.summary}</p>
        {!isReady ? (
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-white/35">
            Coming soon
          </p>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <GuideMarkdown source={guide.body} references={guide.references} />

        {children.length > 0 ? (
          <nav className="mt-8 border-t border-white/10 pt-4" aria-label="Child guides">
            <h3 className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
              In this section
            </h3>
            <div className="space-y-0.5">
              {children.map((child) => (
                <RelatedLink key={child.id} guide={child} onSelect={openGuide} />
              ))}
            </div>
          </nav>
        ) : null}
      </div>

      {bookLinks.length > 0 ? (
        <div className="shrink-0 border-t border-white/10 px-4 py-3">
          <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
            Financial Clarity
          </h3>
          <ul className="space-y-1.5">
            {bookLinks.map((link) => (
              <li key={link.id}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-sky-300/90 transition hover:text-sky-200"
                >
                  {link.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
