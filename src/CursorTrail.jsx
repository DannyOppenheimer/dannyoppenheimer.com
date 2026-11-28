import { useEffect, useRef } from 'react'

/* ---------------------------------------------------------------------------
   CursorTrail
   Draws the custom arrow cursor and a shape-matched extrusion trail behind it,
   both on one shared canvas. The trail is the cursor's own silhouette stamped
   at intervals along the recent path, so it looks like the cursor's edges are
   stretching and bleeding out behind the direction of motion.
   --------------------------------------------------------------------------- */

const CURSOR_SIZE = 24 * 1.6  // px — the cursor's longer dimension
const HOT_X      = 0.16       // hotspot (tip) as a fraction of drawn width
const HOT_Y      = 0.12       // hotspot (tip) as a fraction of drawn height

// ── Trail tuning ─────────────────────────────────────────────────────────────
const HISTORY_SIZE     = 150   // ring-buffer depth (frames of history)
const EXTRUSION_DECAY  = 0.75  // EMA factor — lower = snappier build-up & retract
const SPEED_SCALE      = 2.2   // extrusion px added per px/frame of raw speed
const MAX_EXTRUSION_PX = 28    // hard cap on trail length (px)
const STAMP_EVERY_PX   = 3     // drop a silhouette stamp every N path-pixels
// ─────────────────────────────────────────────────────────────────────────────

export default function CursorTrail() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches
    if (!fine) return
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const ratio = 3.05389 / 2.6973157  // svg viewBox width / height
    const cw = CURSOR_SIZE
    const ch = CURSOR_SIZE / ratio

    let raf = 0
    function scheduleFrame() {
      if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
    }

    // ── Load cursor SVG and pre-render its black silhouette ──────────────────
    // The silhouette is created once on load so we never touch ctx.filter at
    // runtime — drawing a cached canvas element per stamp is much faster.
    const img = new Image()
    let imgReady  = false
    let cursorCanvas = null // pre-rasterized SVG cursor for fast GPU blits
    let silCanvas = null  // offscreen canvas holding the black silhouette

    img.onload = () => {
      imgReady = true

      cursorCanvas = document.createElement('canvas')
      cursorCanvas.width = Math.ceil(cw * dpr)
      cursorCanvas.height = Math.ceil(ch * dpr)
      const curCtx = cursorCanvas.getContext('2d')
      curCtx.scale(dpr, dpr)
      curCtx.drawImage(img, 0, 0, cw, ch)

      silCanvas = document.createElement('canvas')
      silCanvas.width  = Math.ceil(cw * dpr)
      silCanvas.height = Math.ceil(ch * dpr)
      const silCtx = silCanvas.getContext('2d')
      silCtx.scale(dpr, dpr)
      // Draw the real cursor, then composite a black fill over every opaque
      // pixel — result is a solid-black cutout of the cursor shape.
      silCtx.drawImage(cursorCanvas, 0, 0, cw, ch)
      silCtx.globalCompositeOperation = 'source-in'
      silCtx.fillStyle = '#0a0d0d'
      silCtx.fillRect(0, 0, cw, ch)
      forceDraw = true
      scheduleFrame()
    }
    img.src = '/cursor.svg'

    let width = 0
    let height = 0
    function resize() {
      width  = window.innerWidth
      height = window.innerHeight
      canvas.width  = Math.round(width  * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width  = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // Resizing wipes the canvas, so the next frame must repaint.
      drawnBox = null
      forceDraw = true
      scheduleFrame()
    }

    // What was painted last frame, so each frame clears only that region (not
    // the whole screen) and skips repainting entirely when nothing changed.
    let drawnBox = null      // CSS-px bounds of last frame's ink, or null
    let forceDraw = true
    let lastCursorX = null, lastCursorY = null  // where the cursor was drawn (null = not drawn)
    let lastHadStamps = false

    resize()

    let headX = -9999, headY = -9999
    let prevX = -9999, prevY = -9999
    let seen = false, inside = false

    // Ring buffer of CSS-pixel mouse positions.
    const history = []
    // Smoothed extrusion length (px). EMA decays toward 0 when mouse is still,
    // which causes the trail to retract naturally without any threshold or timer.
    let smoothExtruPx = 0

    function onMove(e) {
      headX = e.clientX
      headY = e.clientY
      seen   = true
      inside = true
      scheduleFrame()
    }
    function onOut(e) {
      if (!e.relatedTarget && !e.toElement) {
        inside = false
        scheduleFrame()
      }
    }

    // Hide the native cursor everywhere while ours is active.
    const style = document.createElement('style')
    style.textContent = '*, *::before, *::after { cursor: none !important }'
    document.head.appendChild(style)

    function frame() {
      raf = 0
      let stamps = null

      if (seen && inside) {
        // ── Speed → extrusion length EMA ──────────────────────────────────────
        // Raw distance moved this frame (guarded against first-frame sentinel).
        const rawSpeed = (prevX === -9999)
          ? 0
          : Math.sqrt((headX - prevX) ** 2 + (headY - prevY) ** 2)

        // Smooth the target extrusion length so it can't flicker: the EMA
        // tracks rawSpeed × scale but decays smoothly to 0 on its own, with
        // no hard threshold to snap on/off at.
        const targetPx = Math.min(rawSpeed * SPEED_SCALE, MAX_EXTRUSION_PX)
        smoothExtruPx  = smoothExtruPx * EXTRUSION_DECAY + targetPx * (1 - EXTRUSION_DECAY)

        history.push({ x: headX, y: headY })
        if (history.length > HISTORY_SIZE) history.shift()
        prevX = headX
        prevY = headY

        // ── Silhouette stamps ──────────────────────────────────────────────────
        // Walk backward along the recorded path by arc-length, collecting a
        // stamp position every STAMP_EVERY_PX pixels until we've covered
        // smoothExtruPx total pixels (or run out of history).
        if (silCanvas && smoothExtruPx >= 1 && history.length >= 2) {
          stamps = []
          let arcDist  = 0
          let nextStop = STAMP_EVERY_PX

          outer: for (let i = history.length - 2; i >= 0; i--) {
            const ax = history[i + 1].x, ay = history[i + 1].y  // recent end
            const bx = history[i].x,     by = history[i].y      // older end
            const dx = bx - ax, dy = by - ay
            const seg = Math.sqrt(dx * dx + dy * dy)
            if (seg === 0) continue

            // Emit every stamp threshold that falls within this segment.
            while (nextStop <= arcDist + seg) {
              if (nextStop > smoothExtruPx) break outer
              const t = (nextStop - arcDist) / seg
              stamps.push({ x: ax + dx * t, y: ay + dy * t })
              nextStop += STAMP_EVERY_PX
            }

            arcDist += seg
            if (arcDist >= smoothExtruPx) break
          }
        }
      }

      const hasStamps = !!stamps && stamps.length > 0
      const showCursor = seen && inside && imgReady
      const cursorX = showCursor ? headX : null
      const cursorY = showCursor ? headY : null

      // Nothing on screen would change (cursor parked, no trail now or last
      // frame) — leave the previous frame up untouched.
      const unchanged = !forceDraw && !hasStamps && !lastHadStamps &&
        cursorX === lastCursorX && cursorY === lastCursorY

      if (!unchanged) {
        // Clear just what was drawn last frame (padded for antialiased edges).
        if (drawnBox) {
          ctx.clearRect(drawnBox.l - 2, drawnBox.t - 2, drawnBox.r - drawnBox.l + 4, drawnBox.b - drawnBox.t + 4)
        }
        let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity

        if (hasStamps) {
          // Draw oldest stamp first so the one nearest the cursor sits on top,
          // creating a continuous solid extrusion that blends into the cursor.
          for (let i = stamps.length - 1; i >= 0; i--) {
            const p = stamps[i]
            const x = p.x - cw * HOT_X
            const y = p.y - ch * HOT_Y
            // silCanvas is cw*dpr × ch*dpr px; specifying cw × ch CSS units
            // lets the DPR transform render it at full physical resolution.
            ctx.drawImage(silCanvas, x, y, cw, ch)
            if (x < l) l = x
            if (y < t) t = y
            if (x + cw > r) r = x + cw
            if (y + ch > b) b = y + ch
          }
        }

        // ── Real cursor — drawn last so it always sits above the extrusion ───
        if (showCursor && cursorCanvas) {
          const x = headX - cw * HOT_X
          const y = headY - ch * HOT_Y
          ctx.drawImage(cursorCanvas, x, y, cw, ch)
          if (x < l) l = x
          if (y < t) t = y
          if (x + cw > r) r = x + cw
          if (y + ch > b) b = y + ch
        }

        drawnBox = l === Infinity ? null : { l, t, r, b }
        forceDraw = false
        lastCursorX = cursorX
        lastCursorY = cursorY
        lastHadStamps = hasStamps
      }

      if (!unchanged || hasStamps || smoothExtruPx >= 0.5) {
        scheduleFrame()
      }
    }

    function onVisibility() {
      if (document.hidden) {
        cancelAnimationFrame(raf)
        raf = 0
      } else if (seen && inside) {
        forceDraw = true
        scheduleFrame()
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerout', onOut)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerout', onOut)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibility)
      style.remove()
    }
  }, [])

  return <canvas ref={canvasRef} className="cursor-canvas" aria-hidden="true" />
}
