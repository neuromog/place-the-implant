import { useCallback, useEffect, useRef, useState } from 'react'
import BrainScene from './BrainScene'
import Game from './Game'
import { REGIONS, inView, listFor } from './regions'
import './App.css'

// Within this many mm of the center of the hand area counts as on target.
const ON_TARGET = 5
// Within this many mm, several contacts sit over the hand area, which is enough to work.
const COVERS = 12

const GUIDE_KEY = 'place-the-implant-guide'
const guideClosed = () => {
  try { return localStorage.getItem(GUIDE_KEY) === 'closed' } catch { return false }
}

const STEPS = [
  { id: 'place', title: 'Place it', text: 'Drag the clear implant toward the top of the brain until its contacts turn blue.' },
  { id: 'test', title: 'Test it', text: 'Steer a cursor with the signal it picks up. Better placement means better control.' },
  { id: 'explore', title: 'Explore', text: 'Open Brain regions to see what each part does.' },
]

function Guide({ done, onClose }) {
  const now = STEPS.find((s) => !done[s.id])
  return (
    <aside className="guide" aria-label="How it works">
      <p>
        A brain implant can let someone who is paralyzed move a cursor just by thinking about it.
        But it only works in the right spot.
      </p>
      <ol>
        {STEPS.map((s) => (
          <li key={s.id} data-state={done[s.id] ? 'done' : s === now ? 'now' : 'next'}>
            <h2>{s.title}{done[s.id] && <span className="sr-only"> (done)</span>}</h2>
            {s === now && <p>{s.text}</p>}
          </li>
        ))}
      </ol>
      <button className="text" onClick={onClose}>{now ? 'Hide' : 'Got it'}</button>
    </aside>
  )
}

const TOUCH = window.matchMedia('(hover: none)').matches

function Icon({ label, children, ...props }) {
  return (
    <button className="icon" {...props}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
      <span className="tip">{label}</span>
    </button>
  )
}

export default function App() {
  const [mode, setMode] = useState('place') // place, play or regions
  const [mm, setMm] = useState(null)
  const [tuning, setTuning] = useState(null)
  const [moved, setMoved] = useState(false)
  const [showTarget, setShowTarget] = useState(false)
  const [about, setAbout] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [guide, setGuide] = useState(() => !guideClosed())
  const [done, setDone] = useState({})
  const finish = useCallback((id) => setDone((d) => (d[id] ? d : { ...d, [id]: true })), [])
  const showGuide = (open) => {
    setGuide(open)
    setAbout(false)
    try { localStorage.setItem(GUIDE_KEY, open ? 'open' : 'closed') } catch { /* private window */ }
  }

  const [view, setView] = useState('surface')
  const [selected, setSelected] = useState(null)
  const [hovered, setHovered] = useState(null)
  const [turnTo, setTurnTo] = useState(null)
  const tag = useRef()

  const onDistance = useCallback((d) => {
    setMm(d)
    if (d <= COVERS) finish('place')
  }, [finish])
  const onTuning = useCallback((t) => setTuning(t), [])
  const onMove = useCallback(() => setMoved(true), [])
  const onSelect = useCallback((id) => setSelected((s) => (s === id ? null : id)), [])
  const leaving = useRef()
  const onHover = useCallback((id, e) => {
    // Wait a moment before hiding, so crossing a seam between regions doesn't blink.
    clearTimeout(leaving.current)
    if (!id) {
      leaving.current = setTimeout(() => setHovered(null), 90)
      return
    }
    setHovered(id)
    if (e && tag.current) tag.current.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 16}px)`
  }, [])

  const inRegions = mode === 'regions'
  const toggleRegions = () => {
    setMode(inRegions ? 'place' : 'regions')
    finish('explore')
    setSelected(null)
    setHovered(null)
    setAbout(false)
  }
  const changeView = (v) => {
    setView(v)
    setHovered(null)
    setSelected((s) => (s && inView(s, v) ? s : null))
  }
  const step = useCallback((by) => {
    const list = listFor(view)
    const i = list.indexOf(selected)
    const id = list[(i + by + list.length) % list.length]
    setSelected(id)
    setTurnTo({ id })
  }, [view, selected])

  useEffect(() => {
    if (!inRegions) return
    const onKey = (e) => {
      if (e.key === 'Escape') setSelected(null)
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [inRegions, step])

  const on = mm !== null && Math.round(mm) <= ON_TARGET
  const region = selected && REGIONS[selected]

  return (
    <main className="screen" data-mode={mode} data-card={Boolean(inRegions && region)}>
      <BrainScene
        showTarget={showTarget}
        resetKey={resetKey}
        regions={inRegions ? { view, selected, hovered, turnTo, onSelect, onHover } : null}
        onDistance={onDistance}
        onTuning={onTuning}
        onMove={onMove}
      />

      <h1 className="title">Place the Implant</h1>

      {!inRegions && mm !== null && (
        <p className="distance" data-on={on}>
          <b>{Math.round(mm)}</b>
          <span>{on ? 'mm, on target' : 'mm away'}</span>
        </p>
      )}
      <p className="sr-only" aria-live="polite">{on ? 'The implant is on the hand area.' : ''}</p>

      {mode === 'place' && (
        <div className="center">
          {!guide && <p className="hint" data-gone={moved}>Drag the implant to the hand area</p>}
          <button className="pill primary" onClick={() => { setMode('play'); setAbout(false); finish('test') }}>Test the implant</button>
        </div>
      )}

      {mode === 'place' && (guide
        ? <Guide done={done} onClose={() => showGuide(false)} />
        : <button className="text guide-open" onClick={() => showGuide(true)}>How it works</button>)}

      {mode === 'play' && <Game tuning={tuning} onClose={() => setMode('place')} />}

      {inRegions && (
        <>
          <div className="center">
            {!region && <p className="hint strong">{TOUCH ? 'Tap' : 'Click'} any region for a short description</p>}
            <div className="switch" role="group" aria-label="Depth">
              <button aria-pressed={view === 'surface'} onClick={() => changeView('surface')}>Surface</button>
              <button aria-pressed={view === 'deep'} onClick={() => changeView('deep')}>Deep</button>
            </div>
          </div>
          <span className="tag" ref={tag} data-show={Boolean(hovered)} aria-hidden="true">
            {hovered && <>{REGIONS[hovered].name}{hovered !== selected && <small>Click to learn more</small>}</>}
          </span>
          {region && (
            <aside className="region" aria-live="polite" style={{ '--tint': region.color }}>
              <h2>{region.name}</h2>
              <p>{region.does}</p>
              <h3>Linked to</h3>
              <ul>{region.linked.map((d) => <li key={d}>{d}</li>)}</ul>
              {region.note && <p className="note">{region.note}</p>}
              <footer>
                <span className="sources">
                  {region.sources.length > 1 ? 'Sources ' : ''}
                  {region.sources.map((url, i) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer">
                      {region.sources.length > 1 ? <><span className="sr-only">Source </span>{i + 1}</> : 'Source'}
                    </a>
                  ))}
                </span>
                <button className="step" aria-label="Previous region" onClick={() => step(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg></button>
                <button className="step" aria-label="Next region" onClick={() => step(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg></button>
              </footer>
            </aside>
          )}
        </>
      )}

      {about && (
        <aside className="about" id="about">
          <p>
            Some paralyzed people can move a cursor by thinking about moving their hand. It works
            when the implant sits over the part of the brain that controls that hand.
          </p>
          <p>
            For learning only, not medical advice. Brain: <a href="./licenses/Colin27.txt">Colin 27</a>,
            McGill University. Hand area: fMRI average
            from <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6675158/">8 people</a>. Regions are
            simplified, and “linked to” does not mean “the only cause.” The game’s signals are
            simulated. Blood vessels and the cerebellum’s ridges are illustrative.
          </p>
          <p className="by">Made by Jacob Lee</p>
        </aside>
      )}

      {mode !== 'play' && (
        <div className="tools">
          <Icon label={inRegions ? 'Back to implant' : 'Brain regions'} aria-pressed={inRegions} onClick={toggleRegions}>
            <path d="M12 4.5C10.5 3 7.5 3.4 7 5.8 4.6 6.2 4 9 5.3 10.6 3.6 12.3 4.400 15.500 6.800 16c.4 2.600 3.700 3.600 5.200 1.800M12 4.500c1.500-1.500 4.500-1.100 5 1.300 2.400.4 3 3.200 1.700 4.800 1.700 1.700.9 4.900-1.500 5.400-.4 2.600-3.700 3.600-5.200 1.800M12 4.500v13.300M12 11H8.500M12 14h3.500" />
          </Icon>
          {!inRegions && (
            <>
              <Icon label={showTarget ? 'Hide hand area' : 'Show hand area'} aria-pressed={showTarget} onClick={() => setShowTarget((s) => !s)}>
                <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="1.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              </Icon>
              <Icon label="Start over" onClick={() => { setResetKey((k) => k + 1); setMoved(false) }}>
                <path d="M4 12a8 8 0 1 0 2.600-5.900L4 8.500" /><path d="M4 3.500v5h5" />
              </Icon>
            </>
          )}
          <Icon label="About" aria-expanded={about} aria-controls="about" onClick={() => setAbout((a) => !a)}>
            <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.800v.1" />
          </Icon>
        </div>
      )}
    </main>
  )
}
