export const PROJECTS = [
  {
    section: 'Personal Projects',
    slug: 'brackethub',
    title: 'BracketHub',
    href: 'https://brackethub.club',
    img: '/projects/brackethub.webp',
    desc: 'Bringing march-madness style tournament grouping, picking, and scoring to any custom tournament. Compete with friends, join public brackets, all for free. Built with React & Firebase.',
    altText: 'BracketHub tournament bracket interface showing custom tournament creation and competition features',
  },
  {
    slug: 'citi-defense',
    title: 'Citi-Defense',
    href: 'https://github.com/DannyOppenheimer/citi-defense',
    video: '/projects/citi-defense.mp4',
    desc: 'A classic & fun tower defense game built and shipped on a floppy disk for Macintosh Plus 1MB. Defend the Eastern United States from waves of monsters attacking your favorite destinations. Email oppenheimerd1@gmail.com to purchase a floppy disk (I can ship globally!). Built in C with Retro86.',
    altText: 'Citi-Defense gameplay on a classic Macintosh Plus',
  },
  {
    slug: 'bide',
    title: 'Bide',
    href: 'https://trybide.app',
    images: [
      {
        src: '/projects/bide-solo.webp',
        alt: 'Bide app showing an active meetup session and solo trip planning',
      },
      {
        src: '/projects/bide-imessage.webp',
        alt: 'Bide app creating a meetup directly inside an iMessage conversation',
      },
    ],
    desc: 'Have you ever agreed to pick up a friend from the airport, not been able to figure out a flight tracker, and ended up circling the arrivals loop for 20 minutes as you wait for their delayed plane to land? Use Bide: the app that makes meeting up as easy as possible. Share planned trips and outings with groups built directly into iMessage to make sure everyone gets there, without wasting a second of time. Built in Swift with PostgreSQL.',
  },
  {
    slug: 'agent-tracker',
    title: 'agent-tracker',
    href: 'https://github.com/DannyOppenheimer/agent-tracker/releases',
    img: '/projects/agent-tracker.webp',
    desc: 'A Windows terminal dashboard built in Python for monitoring live AI coding agent sessions, account usage limits, and session recaps.',
    altText: 'agent-tracker terminal dashboard showing live AI agent sessions, animated mascots, and account usage cards',
  },
  {
    slug: 'drawtex',
    title: 'Drawtex',
    href: 'https://github.com/DannyOppenheimer/Drawtex/releases',
    img: '/projects/drawtex.webp',
    desc: 'A Machine-Learning backed note taking app that quickly and easily converts drawn diagrams into Latex. Built with Python, PyTorch, scikit-learn, and more.',
    altText: 'Drawtex interface demonstrating hand-drawn diagram recognition and LaTeX conversion',
  },
  {
    slug: 'spyfall',
    title: 'Spyfall',
    href: 'https://spyfall.dannyoppenheimer.com/',
    img: '/projects/spyfall.webp',
    desc: 'A minimalist online version of the popular social deduction game of Spyfall, built with JS.',
    altText: 'Spyfall online game interface showing location-based social deduction gameplay',
  },
  {
    section: 'Open Source',
    slug: 'anyps5',
    title: 'AnyPS5',
    href: 'https://github.com/boykopovar/AnyPS5/',
    img: '/projects/anyps5.webp',
    desc: 'Contributed runs of my RX 5700 XT (built on similar gfx10.1 architecture to the PS5 GPU) as an "oracle" to fix issues with AnyPS5\'s graphics shader translation including rounding issues, texture binding, tiny number handling, and more that newer GPUs can\'t catch. Top 25% contributor.',
    altText: 'AnyPS5 logo on a dark blue background',
  },
  {
    slug: 'senior-map',
    title: 'Senior Map',
    href: 'https://apc-mhs.com/seniormap/',
    img: '/projects/seniormap.webp',
    desc: 'Contributed to a long-running high school project tracking post-grad plans. Updated and integrated new Google Maps API features.',
    altText: 'Senior Map showing interactive college and career planning tracker with Google Maps integration',
  },
]

export const PROJECT_SLUGS = PROJECTS.map(project => project.slug)
export const DEFAULT_PROJECT_SLUG = PROJECTS[0].slug

// Warm the browser cache with every project screenshot so the projects page
// shows them instantly the first time it opens. Images are fetched one at a
// time (default project first) so they never compete with each other or with
// anything the page itself needs, and each is decoded off the main thread
// before the next starts. The decoded Image objects are kept referenced so the
// browser keeps them ready to paint. Videos are skipped: they're large and
// stream fine on their own. Idempotent; honours the data-saver setting.
const warmed = []
let preloadStarted = false
export function preloadProjectImages() {
  if (preloadStarted || navigator.connection?.saveData) return
  preloadStarted = true
  const srcs = PROJECTS.flatMap(p => (p.images ? p.images.map(i => i.src) : p.img ? [p.img] : []))
  const next = () => {
    const src = srcs.shift()
    if (!src) return
    const img = new Image()
    img.src = src
    warmed.push(img)
    img.decode().catch(() => {}).finally(next)
  }
  next()
}
