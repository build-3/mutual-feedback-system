"use client"

import { useEffect, useRef } from "react"

/**
 * The loading orb: a sphere of fine dots turning slowly on a tilted axis. Dots
 * facing you are ink, the far side fades into sage, and a soft band of light
 * drifts across it, lifting the dots it passes. It breathes a little; nothing
 * spins fast.
 *
 * Ported from the RSVP Escape loader (itself inspired by thinking-orbs, MIT,
 * Jakub Antalik) and redrawn in build3 colours.
 *
 * Plain 2D canvas, device pixel ratio capped at 2. Pauses while the tab is
 * hidden. With reduced motion it draws one still frame.
 */
const COUNT = 190
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const TILT = 0.42

// A Fibonacci lattice: evenly spread points on the unit sphere.
const POINTS = Array.from({ length: COUNT }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / COUNT
  const r = Math.sqrt(1 - y * y)
  const a = i * GOLDEN
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const
})

function rgb(token: string, fallback: [number, number, number]): [number, number, number] {
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
  const m = /^#([0-9a-f]{6})$/i.exec(v)
  if (!m) return fallback
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export default function OrbLoader({ size = 72 }: { size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)

    const front = rgb("--brand-black", [29, 29, 27])
    const back = rgb("--brand-sage", [121, 192, 166])
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    const c = size / 2
    const radius = size * 0.4
    const dot = size / 64
    const sinT = Math.sin(TILT)
    const cosT = Math.cos(TILT)

    const draw = (t: number) => {
      ctx.clearRect(0, 0, size, size)
      const spin = t * 0.38
      const sinS = Math.sin(spin)
      const cosS = Math.cos(spin)
      const breathe = 1 + 0.025 * Math.sin(t * 1.1)
      const band = Math.sin(t * 0.7) * 0.85 // where the light sits, top to bottom
      for (const [x0, y0, z0] of POINTS) {
        // Turn around the vertical axis, then tip the sphere toward the viewer.
        const x1 = x0 * cosS + z0 * sinS
        const z1 = -x0 * sinS + z0 * cosS
        const y = y0 * cosT - z1 * sinT
        const z = y0 * sinT + z1 * cosT
        const depth = (z + 1) / 2 // 0 far side, 1 facing you
        const light = Math.exp(-((y - band) ** 2) / 0.035) * depth
        const mix = Math.min(1, depth * 1.15)
        const col = front.map((f, k) => Math.round(back[k] + (f - back[k]) * mix))
        ctx.globalAlpha = Math.min(1, 0.12 + 0.78 * depth ** 1.6 + 0.35 * light)
        ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`
        ctx.beginPath()
        ctx.arc(c + x1 * radius * breathe, c + y * radius * breathe, dot * (0.55 + 0.6 * depth + 0.3 * light), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    if (still) {
      draw(1.2)
      return
    }
    let frame = 0
    let start = 0
    const loop = (now: number) => {
      if (!start) start = now
      draw((now - start) / 1000)
      frame = requestAnimationFrame(loop)
    }
    const onVisible = () => {
      cancelAnimationFrame(frame)
      if (!document.hidden) frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [size])

  return (
    <canvas
      ref={ref}
      className="orb-loader"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  )
}
