import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_PROJECT_SLUG, PROJECTS } from './projects.js'

const ORANGE_RGB = [194, 65, 12]
function neonRgb(h) {
  const c = 0.8
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0, g = 0, b = 0
  if (hp < 1) [r, g, b] = [c, x, 0]
  else if (hp < 2) [r, g, b] = [x, c, 0]
  else if (hp < 3) [r, g, b] = [0, c, x]
  else if (hp < 4) [r, g, b] = [0, x, c]
  else if (hp < 5) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const m = 0.6 - c / 2
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function projectIndex(slug) {
  const index = PROJECTS.findIndex(project => project.slug === slug)
  return index === -1 ? 0 : index
}

export default function ProjectsView({ origin, onClose, projectSlug = DEFAULT_PROJECT_SLUG, onProjectChange }) {
  const [expanded, setExpanded] = useState(false)
  const closingRef = useRef(false)
  const [leaving, setLeaving] = useState(false)
  const rootRef = useRef(null)

  const initialProject = projectIndex(projectSlug)
  const [selected, setSelected] = useState(initialProject)
  const selectedRef = useRef(initialProject)
  const menuRef = useRef(null)
  const itemRefs = useRef([])
  const [cursorY, setCursorY] = useState(0)
  const wheelCooldown = useRef(false)

  // Neon page background when opened mid dance-party
  useLayoutEffect(() => {
    if (!origin.neon) return
    const el = rootRef.current
    const { hue, hueDrift, fadesIn, fadeDur } = origin
    const start = performance.now()
    let raf = 0
    const apply = (now) => {
      const t = (now - start) / 1000
      const h = hue + Math.min(t, Math.max(fadesIn, 0)) * hueDrift
      const mix = t <= fadesIn ? 1 : 1 - (t - fadesIn) / fadeDur
      if (mix <= 0) {
        el.style.removeProperty('--proj-bg')
        return
      }
      const n = neonRgb(h)
      const r = Math.round(ORANGE_RGB[0] + (n[0] - ORANGE_RGB[0]) * mix)
      const g = Math.round(ORANGE_RGB[1] + (n[1] - ORANGE_RGB[1]) * mix)
      const b = Math.round(ORANGE_RGB[2] + (n[2] - ORANGE_RGB[2]) * mix)
      el.style.setProperty('--proj-bg', `rgb(${r} ${g} ${b})`)
      raf = requestAnimationFrame(apply)
    }
    apply(start)
    return () => cancelAnimationFrame(raf)
  }, [origin])

  const maxScale = useMemo(() => {
    const dx = Math.max(origin.cx, window.innerWidth - origin.cx)
    const dy = Math.max(origin.cy, window.innerHeight - origin.cy)
    const halfLen = Math.max(origin.r - origin.h, 1)
    return Math.max(dy / origin.h, dx / halfLen) * 1.06
  }, [origin])

  // Lock body scroll while open. Only overflow is touched (no position: fixed
  // trick) so the page keeps its scroll offset and size; the vanished
  // scrollbar's width is padded back so the hero (and the grass canvas sized
  // from it) doesn't widen, re-layout, and snap underneath the overlay.
  useEffect(() => {
    // The gap is measured from the body's own (fractional) width rather than
    // innerWidth - clientWidth, which round to whole pixels and leave a
    // sub-pixel width change at non-100% display scaling or zoom.
    const b = document.body
    const prev = { overflow: b.style.overflow, paddingRight: b.style.paddingRight }
    const before = b.getBoundingClientRect().width
    b.style.overflow = 'hidden'
    const scrollbar = b.getBoundingClientRect().width - before
    if (scrollbar > 0) b.style.paddingRight = `${scrollbar}px`
    return () => {
      b.style.overflow = prev.overflow
      b.style.paddingRight = prev.paddingRight
    }
  }, [])

  // Trigger grow-in after first paint
  useEffect(() => {
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setExpanded(true))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [])

  // Keep the visible project in sync with a shared URL or browser navigation.
  useEffect(() => {
    const next = projectIndex(projectSlug)
    if (next === selectedRef.current) return
    selectedRef.current = next
    setSelected(next)
  }, [projectSlug])

  const navigate = useCallback((dir) => {
    const next = Math.max(0, Math.min(PROJECTS.length - 1, selectedRef.current + dir))
    if (next !== selectedRef.current) {
      selectedRef.current = next
      setSelected(next)
      onProjectChange?.(PROJECTS[next].slug)
    }
  }, [onProjectChange])

  const startClose = useCallback(() => {
    closingRef.current = true
    setExpanded(false)
  }, [])

  // Escape closes, arrow keys navigate the menu
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') startClose()
      if (e.key === 'ArrowDown') { e.preventDefault(); navigate(1) }
      if (e.key === 'ArrowUp') { e.preventDefault(); navigate(-1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [startClose, navigate])

  // Wheel scrolls through projects with a cooldown so one gesture = one step
  useEffect(() => {
    if (!expanded) return
    const el = rootRef.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      if (wheelCooldown.current) return
      wheelCooldown.current = true
      navigate(e.deltaY > 0 ? 1 : -1)
      setTimeout(() => { wheelCooldown.current = false }, 380)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [expanded, navigate])

  // Keep the ▶ cursor vertically centered on the selected item
  useLayoutEffect(() => {
    const itemEl = itemRefs.current[selected]
    const menuEl = menuRef.current
    if (!itemEl || !menuEl) return
    const iRect = itemEl.getBoundingClientRect()
    const mRect = menuEl.getBoundingClientRect()
    // 24 ≈ cursor glyph height at 1.4rem
    setCursorY(iRect.top - mRect.top + (iRect.height - 24) / 2)
  }, [selected, expanded])

  function onVeilTransitionEnd(e) {
    if (e.propertyName === 'transform' && closingRef.current) setLeaving(true)
  }

  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(onClose, 160)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving])

  const veilStyle = {
    width: origin.r * 2,
    height: origin.h * 2,
    left: origin.cx - origin.r,
    top: origin.cy - origin.h,
    borderRadius: origin.h,
    transform: `scale(${expanded ? maxScale : 1})`,
  }

  const titleStyle = expanded
    ? {
        left: '50%',
        top: 'calc(clamp(1.4rem, 5vh, 3rem) + clamp(2.4rem, 8vw, 5rem) / 2)',
        transform: 'translate(-50%, -50%)',
        fontSize: 'clamp(2.4rem, 8vw, 5rem)',
      }
    : { left: `${origin.labelCx ?? origin.cx}px`, top: `${origin.labelCy ?? origin.cy}px`, transform: 'translate(-50%, -50%)', fontSize: `${origin.fontPx}px` }

  const p = PROJECTS[selected]
  let sectionStart = 0

  const selectProject = (i) => {
    selectedRef.current = i
    setSelected(i)
    onProjectChange?.(PROJECTS[i].slug)
  }

  return (
    <div className={`projects${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label="Projects" aria-modal="true" ref={rootRef}>
      <div className="projects__veil" style={veilStyle} onTransitionEnd={onVeilTransitionEnd} />
      <div className={`projects__topfade${expanded ? ' is-open' : ''}`} aria-hidden="true" />
      <h1 className="projects__title" style={titleStyle}>Projects</h1>

      <button className={`projects__back${expanded ? ' is-open' : ''}`} onClick={startClose} aria-label="Back">
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
          <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className={`projects__page${expanded ? ' is-open' : ''}`}>
        <div className="arcade">

          {/* Left: scrollable menu list */}
          <nav className="arcade__menu" ref={menuRef} aria-label="Project navigation">
            <p className="arcade__menu-label">Project Select</p>
            <div className="arcade__cursor" style={{ transform: `translateY(${cursorY}px)` }} aria-hidden="true">▶</div>
            {PROJECTS.map((proj, i) => {
              if (proj.section) sectionStart = i
              return (
              <Fragment key={proj.title}>
              {proj.section && (
                <p className="arcade__section" role="presentation">{proj.section}</p>
              )}
              <div
                ref={el => { itemRefs.current[i] = el }}
                className={`arcade__item${selected === i ? ' arcade__item--sel' : ''}`}
                onClick={() => selectProject(i)}
                role="button"
                tabIndex={0}
                aria-pressed={selected === i}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') selectProject(i) }}
              >
                <span className="arcade__num">0{i - sectionStart + 1}</span>
                <span className="arcade__name">{proj.title}</span>
              </div>
              </Fragment>
              )
            })}
            <p className="arcade__hint">↑ ↓ to navigate</p>
          </nav>

          {/* Right: selected project info */}
          <div className="arcade__panel" aria-live="polite" aria-atomic="true">
            <div key={selected} className="arcade__panel-inner">
              {p.video ? (
                <a className="arcade__media-link" href={p.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title}`}>
                  <video
                    className="arcade__video"
                    src={p.video}
                    autoPlay
                    loop
                    muted
                    playsInline
                    aria-label={p.altText}
                  />
                </a>
              ) : p.images ? (
                <a className="arcade__gallery" href={p.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title}`}>
                  {p.images.map(image => (
                    <img className="arcade__gallery-img" key={image.src} src={image.src} alt={image.alt} />
                  ))}
                </a>
              ) : (
                <a className="arcade__media-link" href={p.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.title}`}>
                  <img className="arcade__img" src={p.img} alt={p.altText} />
                </a>
              )}
              {p.href ? (
                <a
                  className="arcade__title-link"
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${p.title} in a new tab`}
                >
                  <h2 className="arcade__proj-title">{p.title}</h2>
                  <svg className="arcade__external-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M14 4h6v6M20 4l-9 9" />
                    <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
                  </svg>
                </a>
              ) : (
                <h2 className="arcade__proj-title">{p.title}</h2>
              )}
              <p className="arcade__proj-desc">{p.desc}</p>
              {p.href && (
                <a className="arcade__launch" href={p.href} target="_blank" rel="noopener noreferrer">
                  {p.action ?? 'OPEN →'}
                </a>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}
