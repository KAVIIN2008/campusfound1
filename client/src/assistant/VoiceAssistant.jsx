import { useLiveVoice } from './useLiveVoice.js'
import { runLiveAction } from './runLiveAction.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { Mic } from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import { getCsrfToken, invalidateCsrfToken } from '../auth/authApi.js'
import { AssistantContext } from './actions.js'
import { destinations, parseCommand, protectedPages, suggestions } from './commands.js'
import { useSpeech } from './useSpeech.js'
import './assistant.css'

const help = 'Try “Open found items”, “Search for a wallet”, or “Report a lost item”.'
const listing = new Set(['search', 'clear', 'refresh', 'latest', 'next', 'previous', 'result', 'report', 'close', 'readItem'])
const readOnlySpeechActions = new Set(['navigate', 'search', 'clear', 'latest', 'next', 'previous', 'result'])
const forms = new Set(['fill', 'review', 'undo', 'submitReport', 'submitClaim'])

async function interpret(text, language, pathname, signal) {
  const csrf = await getCsrfToken()
  const page = pathname === '/' ? 'home' : pathname.slice(1)
  const response = await fetch('/api/assistant/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    credentials: 'include',
    signal,
    body: JSON.stringify({ text, language, page: ['home', 'lost', 'found', 'matched'].includes(page) ? page : 'other' }),
  })
  invalidateCsrfToken(response.status, csrf)
  if (!response.ok) {
    throw new Error(response.status === 422 ? help : 'Gemini is unavailable. You can still use the suggested commands.')
  }
  const { data } = await response.json()
  const action = data?.action
  if (typeof action === 'string' && Object.hasOwn(destinations, action)) return { type: 'navigate', target: action }
  if (['clear', 'latest', 'next', 'previous', 'help'].includes(action)) return { type: action }
  throw new Error(help)
}

export default function VoiceAssistant({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuth()
  const speech = useSpeech()
  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState('en')
  const [muted, setMuted] = useState(false)
  const [cloud, setCloud] = useState(false)
  const [input, setInput] = useState('')
  const [heard, setHeard] = useState('')
  const [waitingForWake, setWaitingForWake] = useState(false)
  const [liveMode, setLiveMode] = useState(false)
  const [messages, setMessages] = useState([])
  const [activity, setActivity] = useState('idle')
  const [confirmation, setConfirmation] = useState(null)
  const [modalHost, setModalHost] = useState(null)
  const scopes = useRef(new Map())
  const queued = useRef(null)
  const pending = useRef(null)
  const active = useRef(null)
  const lastCommand = useRef(null)
  const launcher = useRef(null)
  const inputRef = useRef(null)
  const session = user?.id || user?._id || user?.email || null
  const stopSpeech = speech.stop
  const stopCapture = speech.stopCapture
  const liveContext = useRef({ user: session, path: location.pathname, navigate })
  useEffect(() => {
    liveContext.current = { user: session, path: location.pathname, navigate }
  }, [session, location.pathname, navigate])
  const live = useLiveVoice(session, muted, (action, signal) => runLiveAction(action, signal, liveContext, scopes))

  const register = useCallback((scope, execute) => {
    scopes.current.set(scope, execute)
    return () => {
      if (scopes.current.get(scope) === execute) scopes.current.delete(scope)
    }
  }, [])
  const context = useMemo(() => ({ register, setModalHost }), [register])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    active.current?.abort()
    active.current = null
    queued.current = null
    pending.current = null
    lastCommand.current = null
    stopSpeech()
    const reset = setTimeout(() => {
      setMessages([])
      setInput('')
      setHeard('')
      setWaitingForWake(false)
      setConfirmation(null)
      setActivity('idle')
      setCloud(false)
      setLiveMode(false)
    }, 0)
    return () => clearTimeout(reset)
  }, [session, stopSpeech])

  useEffect(() => {
    return () => {
      stopCapture()
      active.current?.abort()
      active.current = null
      pending.current = null
    }
  }, [location.key, stopCapture])

  useEffect(() => {
    if (!confirmation) return
    const timer = setTimeout(() => {
      if (pending.current === confirmation) pending.current = null
      setConfirmation(current => current === confirmation ? null : current)
      setActivity(current => current === 'waiting for confirmation' ? 'idle' : current)
    }, 30_000)
    return () => clearTimeout(timer)
  }, [confirmation])

  function reply(message, state = 'successful action', spoken = message) {
    setActivity(state)
    setMessages(history => [...history.slice(-7), message])
    if (!muted && !live.active) speech.speak(spoken, language)
  }

  function clearConfirmation() {
    pending.current = null
    setConfirmation(null)
  }

  function cancel() {
    live.stop()
    active.current?.abort()
    active.current = null
    queued.current = null
    clearConfirmation()
    speech.stop()
    setWaitingForWake(false)
    setActivity('cancelled')
  }

  function ask(action) {
    const request = { ...action, session, path: location.pathname, routeKey: location.key, expires: Date.now() + 30_000 }
    pending.current = request
    setConfirmation(request)
    reply(request.label, 'waiting for confirmation', 'Review the details and use Confirm or Cancel.')
  }

  function acceptResult(result) {
    if (result?.confirm) ask(result.confirm)
    else if (result?.message) reply(result.message, result.failure ? 'failed action' : result.state, result.spoken)
    else reply('That command is unavailable here.', 'failed action')
  }

  async function confirm() {
    const request = pending.current
    clearConfirmation()
    if (!request || request.expires < Date.now() || request.session !== session
      || request.routeKey !== location.key) {
      reply('The confirmation expired. Request the action again.', 'failed action')
      return
    }
    setActivity('executing action')
    try {
      if (request.type === 'logout') {
        await logout()
        navigate('/')
        return
      }
      const result = await scopes.current.get('form')?.({ ...request, type: 'confirmed' })
      acceptResult(result)
    } catch {
      reply('The action could not be completed. Check the form or sign in again.', 'failed action')
    }
  }

  function run(action, path = location.pathname) {
    const currentForm = scopes.current.get('form')
    if (action.type === 'help') return reply(help, 'idle')
    if (action.type === 'stop') { speech.stop(); return }
    if (action.type === 'cancel') return cancel()
    if (action.type === 'logout') {
      return user ? ask({ type: 'logout', label: 'Sign out of CampusFind?' }) : reply('You are already signed out.', 'idle')
    }
    if (action.type === 'navigate') {
      const destination = destinations[action.target]
      navigate(protectedPages.has(destination) && !user ? '/login' : destination)
      return reply(protectedPages.has(destination) && !user ? 'Sign in to open that page.' : `Opening ${action.target}.`, 'navigating')
    }
    if (['back', 'forward'].includes(action.type)) {
      navigate(action.type === 'back' ? -1 : 1)
      setActivity('navigating')
      return
    }
    if (['up', 'down'].includes(action.type)) {
      window.scrollBy(0, (action.type === 'up' ? -1 : 1) * window.innerHeight * 0.7)
      return
    }
    if (forms.has(action.type)) return acceptResult(currentForm?.(action))
    if (!listing.has(action.type)) return reply(help, 'failed action')
    if (action.type === 'report' && !user) {
      navigate('/login')
      return reply('Sign in to create a report.', 'navigating')
    }
    const destination = action.target ? '/' + action.target
      : ['/lost', '/found'].includes(path) ? path : '/lost'
    if (['search', 'report'].includes(action.type) && (destination !== path || !scopes.current.has(destination))) {
      queued.current = { action, path: destination, session }
      navigate(destination)
      setActivity(action.type === 'search' ? 'searching' : 'navigating')
      return
    }
    return acceptResult(scopes.current.get(path)?.(action))
  }

  // A lazy route acknowledges queued work only after its actual handler is installed.
  useEffect(() => {
    const request = queued.current
    if (!request || request.path !== location.pathname || request.session !== session) return
    const timer = setInterval(() => {
      if (queued.current !== request || !scopes.current.has(request.path)) return
      queued.current = null
      clearInterval(timer)
      run(request.action, request.path)
    }, 50)
    const timeout = setTimeout(() => {
      clearInterval(timer)
      if (queued.current !== request) return
      queued.current = null
      reply('The page could not be opened. Try again.', 'failed action')
    }, 3500)
    return () => { clearInterval(timer); clearTimeout(timeout) }
    // This work belongs to the route transition that created it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, session])

  async function submit(text) {
    const value = text.trim().slice(0, 320)
    if (!value) return
    const action = parseCommand(value)
    if (action?.type === 'cancel') return cancel()
    if (action?.type === 'stop') {
      if (live.active) return live.stop()
      return speech.stop()
    }
    const duplicate = lastCommand.current
    if (active.current || (duplicate?.value === value && Date.now() - duplicate.at < 1200)) return
    lastCommand.current = { value, at: Date.now() }
    queued.current = null
    speech.stop()
    clearConfirmation()
    setInput('')
    if (action) return run(action)
    if (!cloud || !user || scopes.current.has('form')) return reply(help, 'idle')
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8500)
    active.current = controller
    setActivity('thinking')
    try {
      const interpreted = await interpret(value, language, location.pathname, controller.signal)
      if (active.current === controller && !controller.signal.aborted) run(interpreted)
    } catch (error) {
      if (active.current === controller) reply(
        controller.signal.aborted ? 'Gemini timed out. Try a suggested command.' : error.message === help ? help
          : 'Gemini is unavailable. Try a suggested command.',
        'failed action',
      )
    } finally {
      clearTimeout(timeout)
      if (active.current === controller) active.current = null
    }
  }

  function submitSpeech(text, isFinal, alternatives = []) {
    const action = parseCommand(text)
    if (!action && isFinal) {
      const alternate = alternatives.find(candidate => parseCommand(candidate)?.type === 'navigate')
      if (alternate) {
        setHeard(text)
        setInput(alternate)
        reply(`Did you mean “${alternate}”? Press Send to use this command.`, 'idle')
        return
      }
    }
    setHeard(text)
    if (isFinal || readOnlySpeechActions.has(action?.type)) {
      void submit(text)
      return
    }
    setInput(text.slice(0, 320))
    reply('Check the captured command and press Send to continue.', 'idle')
  }

  function startGaira() {
    setHeard('')
    setActivity('idle')
    setWaitingForWake(true)

    function showCaptureError(message) {
      setWaitingForWake(false)
      setActivity('failed action')
      setMessages(history => [...history.slice(-7), message])
    }

    const wakePattern = /^wake\s+up[\s,]+(?:gaira|gai ra|guy ra|guyra)(?=$|[\s,.!?:—-])[\s,.!?:—-]*(.*)$/iu
    speech.listen('en', (text, isFinal, alternatives = []) => {
      setWaitingForWake(false)
      const phrase = wakePattern.exec(text.trim())
        ?? alternatives.map(option => wakePattern.exec(option)).find(match => match?.[1] === '')
      if (!phrase) {
        setActivity('Wake phrase not recognized. Say “Wake up Gaira.”')
        return
      }

      if (liveMode && user) {
        setActivity('Gaira is awake. Wait for the greeting.')
        void live.start()
        return
      }

      if (phrase[1]) {
        // Strip the wake phrase before parsing, displaying, or sending any command.
        submitSpeech(phrase[1], isFinal)
        return
      }

      setActivity('Gaira is awake. Say one command.')
      speech.listen(language, submitSpeech, (message, captured) => {
        if (captured && readOnlySpeechActions.has(parseCommand(captured)?.type)) {
          submitSpeech(captured, false)
          return
        }
        if (captured) {
          setHeard(captured)
          setInput(captured.slice(0, 320))
        }
        showCaptureError(message)
      })
    }, showCaptureError, { waitForEnd: liveMode && Boolean(user) })
  }

  function close(reset) {
    cancel()
    setOpen(false)
    if (reset) { setMessages([]); setInput(''); setHeard('') }
    launcher.current?.focus()
  }

  if (import.meta.env.VITE_VOICE_ASSISTANT_ENABLED === 'false') return children

  const visibleStatus = speech.status === 'idle' ? activity : speech.status
  const listening = ['listening', 'starting microphone', 'voice detected', 'processing'].includes(speech.status)
  const publicTranscript = (waitingForWake ? '' : speech.transcript) || heard
  const statusLabel = live.status !== 'idle' ? live.status : waitingForWake && listening ? 'Waiting for “Wake up Gaira”' : visibleStatus
  const widget = (
    <aside className={`voice-assistant${modalHost ? ' voice-assistant--embedded' : ''}`} aria-label="Gaira assistant">
      {open && (
        <section className="voice-assistant-panel" aria-label="Voice and text commands">
          <header>
            <strong>Gaira</strong>
            <button type="button" onClick={() => close(false)} aria-label="Minimize assistant">−</button>
            <button type="button" onClick={() => close(true)} aria-label="Close and reset assistant">×</button>
          </header>
          <div className="voice-assistant-status" role="status" data-state={visibleStatus}>
            <span className="voice-assistant-orb" aria-hidden="true" /> {statusLabel}
          </div>
          {publicTranscript && (
            <div>
              <p aria-live="polite">Heard: {publicTranscript}</p>
              <button type="button" onClick={() => void submit(publicTranscript)}>Send captured words</button>
            </div>
          )}
          <div className="voice-assistant-messages" role="log" aria-label="Assistant responses">
            {messages.map((message, index) => <p key={index}>{message}</p>)}
          </div>
          {confirmation && confirmation.routeKey === location.key && (
            <div className="voice-assistant-controls">
              <button type="button" onClick={confirm}>Confirm {confirmation.type === 'logout' ? 'sign out' : confirmation.kind}</button>
              <button type="button" onClick={cancel}>Cancel</button>
            </div>
          )}
          {live.active && <small>Typed commands appear here. Speak to continue the Live conversation.</small>}
          <form onSubmit={event => { event.preventDefault(); void submit(input) }}>
            <input ref={inputRef} aria-label="Assistant command" placeholder="Type a command" value={input} maxLength={320}
              onChange={event => setInput(event.target.value)} />
            <button type="submit">Send</button>
          </form>
          <div className="voice-assistant-controls">
            <button type="button" onClick={() => {
              if (live.active) return live.stop()
              if (listening) return speech.finishListening()
              startGaira()
            }}>
              {live.active ? 'End Live conversation' : listening ? 'Finish listening' : 'Start microphone'}
            </button>
            <button type="button" onClick={cancel}>Stop</button>
            <button type="button" aria-pressed={muted} onClick={() => { speech.stop(); setMuted(!muted) }}>Mute voice</button>
            <select aria-label="Assistant language" value={language} onChange={event => { speech.stop(); setLanguage(event.target.value) }}>
              <option value="en">English</option><option value="ta">தமிழ்</option><option value="mixed">Tanglish</option>
            </select>
          </div>
          {live.active && <button type="button" onClick={live.enableAudio}>Enable Gaira audio</button>}
          {user && import.meta.env.VITE_GAIRA_LIVE_ENABLED === 'true' && (
            <label className="voice-assistant-opt-in">
              <input type="checkbox" checked={liveMode} onChange={event => { cancel(); setLiveMode(event.target.checked) }} />
              Gaira Live. Start a 5-minute conversation and stream microphone audio to LiveKit and Google after the wake phrase.
            </label>
          )}
          <small>Say “Wake up Gaira” to enable one spoken command. Your browser may process microphone audio through its speech service.</small>
          {user && (
            <label className="voice-assistant-opt-in">
              <input type="checkbox" checked={cloud} onChange={event => { cancel(); setCloud(event.target.checked) }} />
              Use optional Google Gemini for supported navigation commands
            </label>
          )}
          <div className="voice-assistant-controls">
            {suggestions.map(command => <button type="button" key={command} onClick={() => void submit(command)}>{command}</button>)}
          </div>
        </section>
      )}
      <button ref={launcher} type="button" className="voice-assistant-launcher" aria-expanded={open}
        aria-label={open ? 'Minimize Gaira' : 'Open Gaira voice assistant'}
        onClick={() => open ? close(false) : setOpen(true)}>
        <Mic aria-hidden="true" />
      </button>
    </aside>
  )

  return <AssistantContext.Provider value={context}>{children}{modalHost ? createPortal(widget, modalHost) : widget}</AssistantContext.Provider>
}
