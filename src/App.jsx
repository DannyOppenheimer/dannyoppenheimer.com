import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import GrassField from './GrassField.jsx'
import CursorTrail from './CursorTrail.jsx'
import ProjectsView from './ProjectsView.jsx'
import { DEFAULT_PROJECT_SLUG, PROJECT_SLUGS, preloadProjectImages } from './projects.js'

function projectSlugFromUrl() {
  const hash = window.location.hash
  if (hash === '#projects') return DEFAULT_PROJECT_SLUG
  const match = hash.match(/^#projects\/([^/?#]+)$/)
  if (!match) return null
  const slug = decodeURIComponent(match[1])
  return PROJECT_SLUGS.includes(slug) ? slug : null
}

function projectUrl(slug) {
  return `${window.location.pathname}${window.location.search}#projects/${slug}`
}

// Bare #projects (shows the default project) keeps the shared link clean
// until the visitor actually picks something from the list.
function projectsUrl() {
  return `${window.location.pathname}${window.location.search}#projects`
}

function pageUrl() {
  return `${window.location.pathname}${window.location.search}`
}

export default function App() {
  const heroRef = useRef(null)
  const nameRef = useRef(null)
  // True while the grass is throwing a dance party (click the profile photo).
  const [dancing, setDancing] = useState(false)
  // The PROJECTS bar's on-screen geometry while the projects "page" is open
  // (null when closed). Set by GrassField on click, cleared when it animates out.
  const [projectsOrigin, setProjectsOrigin] = useState(null)
  const [projectSlug, setProjectSlug] = useState(projectSlugFromUrl)
  const projectSlugRef = useRef(projectSlug)
  const projectsRestOriginRef = useRef(null)
  const pushedProjectHistoryRef = useRef(false)

  const onProjectsReady = useCallback((origin) => {
    projectsRestOriginRef.current = origin
    if (projectSlugRef.current) setProjectsOrigin(current => current ?? origin)
  }, [])

  const openProjects = useCallback((origin) => {
    preloadProjectImages()
    const slug = projectSlugRef.current ?? DEFAULT_PROJECT_SLUG
    projectSlugRef.current = slug
    setProjectSlug(slug)
    setProjectsOrigin(origin)
    pushedProjectHistoryRef.current = true
    window.history.pushState(null, '', slug === DEFAULT_PROJECT_SLUG ? projectsUrl() : projectUrl(slug))
  }, [])

  const changeProject = useCallback((slug) => {
    projectSlugRef.current = slug
    setProjectSlug(slug)
    window.history.replaceState(null, '', projectUrl(slug))
  }, [])

  const closeProjects = useCallback(() => {
    setProjectsOrigin(null)
    projectSlugRef.current = null
    setProjectSlug(null)

    if (pushedProjectHistoryRef.current) {
      pushedProjectHistoryRef.current = false
      window.history.back()
    } else if (projectSlugFromUrl()) {
      window.history.replaceState(null, '', pageUrl())
    }
  }, [])

  // Once the landing page has fully loaded, quietly fetch the project
  // screenshots in the background so the projects page opens with them ready.
  useEffect(() => {
    const hasIdle = 'requestIdleCallback' in window
    let id = 0
    const schedule = () => {
      id = hasIdle
        ? window.requestIdleCallback(preloadProjectImages, { timeout: 3000 })
        : window.setTimeout(preloadProjectImages, 1000)
    }
    if (document.readyState === 'complete') schedule()
    else window.addEventListener('load', schedule, { once: true })
    return () => {
      window.removeEventListener('load', schedule)
      if (hasIdle) window.cancelIdleCallback(id)
      else window.clearTimeout(id)
    }
  }, [])

  useEffect(() => {
    const syncFromUrl = () => {
      const slug = projectSlugFromUrl()
      projectSlugRef.current = slug
      setProjectSlug(slug)
      if (slug) {
        setProjectsOrigin(current => current ?? projectsRestOriginRef.current)
      } else {
        setProjectsOrigin(null)
      }
      pushedProjectHistoryRef.current = false
    }

    window.addEventListener('hashchange', syncFromUrl)
    window.addEventListener('popstate', syncFromUrl)
    return () => {
      window.removeEventListener('hashchange', syncFromUrl)
      window.removeEventListener('popstate', syncFromUrl)
    }
  }, [])

  return (
    <>
      <header className="hero" ref={heroRef}>
        <GrassField
          containerRef={heroRef}
          nameRef={nameRef}
          onDanceChange={setDancing}
          onOpenProjects={openProjects}
          onProjectsReady={onProjectsReady}
          projectsOpen={!!projectsOrigin}
        />
        <h1 className={`hero__name${dancing ? ' hero__name--dancing' : ''}`} ref={nameRef}>
          <span>Danny</span>
          <span>Oppenheimer</span>
        </h1>
        <CursorTrail />
      </header>
      {projectsOrigin && (
        <ProjectsView
          origin={projectsOrigin}
          onClose={closeProjects}
          projectSlug={projectSlug}
          onProjectChange={changeProject}
        />
      )}
    </>
  )
}
