import { useCallback, useEffect, useRef, useState } from 'react'
import { languages } from './commands.js'

export function useSpeech() {
  const [status, setStatus] = useState('idle')
  const [transcript, setTranscript] = useState('')
  const recognition = useRef(null)
  const silence = useRef(null)
  const utterance = useRef(null)

  const stop = useCallback(() => {
    clearTimeout(silence.current)
    const active = recognition.current
    recognition.current = null
    if (active) active.abort()
    if (utterance.current) {
      utterance.current = null
      window.speechSynthesis?.cancel()
    }
    setTranscript('')
    setStatus('idle')
  }, [])

  useEffect(() => {
    const interrupt = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', interrupt)
    return () => {
      document.removeEventListener('visibilitychange', interrupt)
      stop()
    }
  }, [stop])

  function finishListening() {
    if (!recognition.current) return
    setStatus('processing')
    recognition.current.stop()
  }

  function listen(language, onCommand, onError) {
    stop()
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition || !window.isSecureContext) {
      setStatus('microphone disabled')
      onError('Speech recognition is unavailable here. Type a command instead.')
      return
    }
    const session = new Recognition()
    let latestText = ''
    let latestFinal = false
    recognition.current = session
    session.lang = languages[language]
    session.interimResults = true
    session.continuous = false
    session.onstart = () => {
      if (recognition.current === session) setStatus('listening')
    }
    session.onspeechstart = () => {
      if (recognition.current === session) setStatus('voice detected')
    }
    session.onspeechend = () => {
      if (recognition.current === session) setStatus('processing')
    }
    session.onresult = event => {
      if (recognition.current !== session) return
      const results = Array.from(event.results)
      latestText = results.map(result => result[0]?.transcript ?? '').join(' ').trim()
      latestFinal = results.length > 0 && results.every(result => result.isFinal)
      setTranscript(latestText)
      if (latestFinal && latestText) {
        stop()
        onCommand(latestText, true)
      } else if (latestText) {
        setStatus('voice detected')
      }
    }
    session.onerror = event => {
      if (recognition.current !== session) return
      stop()
      const denied = ['not-allowed', 'service-not-allowed', 'audio-capture'].includes(event.error)
      setStatus(denied ? 'microphone disabled' : 'failed')
      onError(denied ? 'Microphone access is blocked or unavailable. Check permissions or type a command.'
        : event.error === 'no-speech' ? 'No speech detected. Try again or type your command.'
          : 'Speech recognition stopped. You can send any captured words or type your command.', latestText)
    }
    session.onend = () => {
      if (recognition.current !== session) return
      recognition.current = null
      stop()
      if (latestText) onCommand(latestText, latestFinal)
      else onError('No completed transcript. Try again or type your command.')
    }
    try {
      session.start()
      setStatus('starting microphone')
      silence.current = setTimeout(() => {
        stop()
        onError('Listening timed out. You can send any captured words or type your command.', latestText)
      }, 15_000)
    } catch {
      stop()
      onError('The microphone could not start. Type your command.')
    }
  }

  function speak(text, language) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return
    stop()
    const message = new window.SpeechSynthesisUtterance(text.slice(0, 1200))
    message.lang = languages[language]
    const voices = window.speechSynthesis.getVoices()
    message.voice = voices.find(voice => voice.lang.toLowerCase() === message.lang.toLowerCase())
      || voices.find(voice => voice.lang.toLowerCase().startsWith(message.lang.slice(0, 2))) || null
    utterance.current = message
    message.onstart = () => { if (utterance.current === message) setStatus('speaking') }
    message.onend = message.onerror = () => {
      if (utterance.current !== message) return
      utterance.current = null
      setStatus('idle')
    }
    window.speechSynthesis.speak(message)
  }

  return { status, transcript, listen, finishListening, speak, stop }
}
