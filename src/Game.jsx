import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { STEP, makeDecoder } from './decoder'

const ROUND = 30 // seconds
const HOLD = 0.25 // seconds the cursor must stay on a target
const TARGET = 0.09 // sizes and distances are fractions of the panel's shorter side
const SPEED = 0.85
const SMOOTH = 0.8

const TOUCH = window.matchMedia('(hover: none)').matches

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

export default function Game({ tuning, onClose }) {
  const canvas = useRef()
  const world = useRef(null)
  const [phase, setPhase] = useState('ready') // ready, playing, done
  const [hits, setHits] = useState(0)
  const [left, setLeft] = useState(ROUND)

  // Retrained every time the implant moves, so you can move it mid-round and feel the change.
  const decoder = useMemo(() => (tuning ? makeDecoder(tuning) : null), [tuning])
  const brain = useRef(decoder)
  useEffect(() => { brain.current = decoder }, [decoder])

  const size = useCallback(() => {
    const el = canvas.current
    const unit = Math.min(el.clientWidth, el.clientHeight)
    return { unit, w: el.clientWidth / unit, h: el.clientHeight / unit }
  }, [])

  const start = () => {
    const { w, h } = size()
    world.current = { cursor: [w / 2, h / 2], speed: [0, 0], aim: [w / 2, h / 2], trail: [], hold: 0, hits: 0, time: ROUND, target: null }
    placeTarget(world.current, w, h)
    setHits(0)
    setLeft(ROUND)
    setPhase('playing')
    canvas.current.focus()
  }

  useEffect(() => {
    const el = canvas.current
    const g = el.getContext('2d')
    const color = { signal: css('--signal'), text: css('--text'), dim: css('--dim') }
    let frame
    let last = performance.now()
    let spare = 0

    const tick = (s, w, h) => {
      const dx = s.aim[0] - s.cursor[0]
      const dy = s.aim[1] - s.cursor[1]
      const d = Math.hypot(dx, dy) || 1
      const push = Math.min(1, d / 0.18) / d
      // The thought goes in, the implant's best guess comes out.
      const out = brain.current ? brain.current.decode(dx * push, dy * push) : [0, 0]
      const limit = [w, h]
      for (const k of [0, 1]) {
        s.speed[k] = SMOOTH * s.speed[k] + (1 - SMOOTH) * out[k]
        s.cursor[k] = Math.min(limit[k] - 0.02, Math.max(0.02, s.cursor[k] + s.speed[k] * SPEED * STEP))
      }
      s.trail.push([...s.cursor])
      if (s.trail.length > 26) s.trail.shift()
      if (Math.hypot(s.target[0] - s.cursor[0], s.target[1] - s.cursor[1]) < TARGET) {
        s.hold += STEP
        if (s.hold >= HOLD) {
          s.hits++
          s.hold = 0
          placeTarget(s, w, h)
          setHits(s.hits)
        }
      } else s.hold = 0
      s.time -= STEP
      setLeft(Math.max(0, Math.ceil(s.time)))
      if (s.time <= 0) setPhase('done')
    }

    const draw = (now) => {
      const { unit, w, h } = size()
      const dpr = Math.min(window.devicePixelRatio, 2)
      if (el.width !== Math.round(el.clientWidth * dpr) || el.height !== Math.round(el.clientHeight * dpr)) {
        el.width = Math.round(el.clientWidth * dpr)
        el.height = Math.round(el.clientHeight * dpr)
      }
      const s = world.current
      if (phase === 'playing' && s) {
        spare = Math.min(spare + (now - last) / 1000, 0.25)
        while (spare >= STEP && s.time > 0) { tick(s, w, h); spare -= STEP }
      }
      last = now
      g.setTransform(dpr * unit, 0, 0, dpr * unit, 0, 0)
      g.clearRect(0, 0, w, h)
      if (phase === 'playing' && s) paint(g, s, color, 1 / unit, spare / STEP)
      if (phase === 'playing') frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [phase, size])

  const aimAt = (e) => {
    if (!world.current) return
    const box = canvas.current.getBoundingClientRect()
    const { unit } = size()
    world.current.aim = [(e.clientX - box.left) / unit, (e.clientY - box.top) / unit]
  }
  const onKeyDown = (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!step || !world.current) return
    e.preventDefault()
    const { w, h } = size()
    const [x, y] = world.current.aim
    world.current.aim = [Math.min(w, Math.max(0, x + step[0] * 0.06)), Math.min(h, Math.max(0, y + step[1] * 0.06))]
  }

  const control = decoder ? Math.round(decoder.control * 100) : 0
  return (
    <section className="game" aria-label="Cursor game">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Steering area. Move the pointer, or use the arrow keys, to think about where the cursor should go."
        onPointerMove={aimAt}
        onPointerDown={aimAt}
        onKeyDown={onKeyDown}
      />
      <div className="score">
        <span><b>{hits}</b> {hits === 1 ? 'target' : 'targets'}</span>
        <span><b>{left}</b> s</span>
      </div>

      {phase !== 'playing' && (
        <div className="card-center">
          {phase === 'ready' ? (
            <p>Your {TOUCH ? 'finger' : 'mouse'} is the thought.<br />The blue dot is what the implant hears.</p>
          ) : (
            <p className="result"><b>{hits}</b>{hits === 1 ? 'target' : 'targets'} hit</p>
          )}
          <button className="pill primary" onClick={start}>{phase === 'ready' ? 'Start' : 'Play again'}</button>
        </div>
      )}

      <div className="game-foot">
        <div className="control">
          <span>Control {control}%</span>
          <i><i style={{ width: `${control}%` }} /></i>
        </div>
        <button className="pill" onClick={onClose}>Done</button>
      </div>
      <p className="sr-only" aria-live="polite">{phase === 'done' ? `Round over. ${hits} targets hit.` : ''}</p>
    </section>
  )
}

function placeTarget(s, w, h) {
  const pad = TARGET + 0.05
  const from = s.target ?? s.cursor
  let next
  let tries = 0
  do {
    next = [pad + Math.random() * (w - 2 * pad), 0.14 + pad + Math.random() * (h - 2 * pad - 0.32)]
  } while (Math.hypot(next[0] - from[0], next[1] - from[1]) < 0.35 && ++tries < 40)
  s.target = next
}

function paint(g, s, color, px, ahead) {
  const [tx, ty] = s.target
  g.lineWidth = 1.5 * px
  g.strokeStyle = color.text
  g.globalAlpha = 0.35
  circle(g, tx, ty, TARGET)
  g.stroke()
  g.globalAlpha = 1
  if (s.hold > 0) {
    g.lineWidth = 3 * px
    g.beginPath()
    g.arc(tx, ty, TARGET, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, s.hold / HOLD))
    g.stroke()
  }

  // The thought: a faint dashed ring at the pointer.
  g.setLineDash([4 * px, 4 * px])
  g.lineWidth = 1.2 * px
  g.strokeStyle = color.dim
  circle(g, s.aim[0], s.aim[1], 11 * px)
  g.stroke()
  g.setLineDash([])

  g.strokeStyle = color.signal
  g.lineWidth = 2 * px
  g.lineCap = 'round'
  for (let i = 1; i < s.trail.length; i++) {
    g.globalAlpha = (i / s.trail.length) * 0.45
    g.beginPath()
    g.moveTo(...s.trail[i - 1])
    g.lineTo(...s.trail[i])
    g.stroke()
  }
  g.globalAlpha = 1
  g.fillStyle = color.signal
  circle(g, s.cursor[0] + s.speed[0] * SPEED * STEP * ahead, s.cursor[1] + s.speed[1] * SPEED * STEP * ahead, 8 * px)
  g.fill()
}

function circle(g, x, y, r) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
}
