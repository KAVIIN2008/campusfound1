import { useCallback, useEffect, useRef, useState } from 'react'
import { languages } from './commands.js'

export function useSpeech() {
  const [status, setStatus] = useState('idle')
  const [transcript, setTranscript] = useState('')
  const recognition = useRef(null)
  const utterance = useRef(null)

  const stopCapture = useCallback(() => {
    const active = recognition.current
    recognition.current = null
    if (active) {
      clearTimeout(active.captureTimer)
      clearTimeout(active.finishTimer)
      active.engine.abort()
      setStatus('idle')
    }
    setTranscript('')
  }, [])

  const stop = useCallback(() => {
    stopCapture()
    if (utterance.current) {
      utterance.current = null
      window.speechSynthesis?.cancel()
    }
    setStatus('idle')
  }, [stopCapture])

  useEffect(() => {
    const interrupt = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', interrupt)
    return () => {
      document.removeEventListener('visibilitychange', interrupt)
      stop()
    }
  }, [stop])

  function finishListening() {
    recognition.current?.finish()
  }

  function listen(language, onCommand, onError, { waitForEnd = false } = {}) {
    stop()
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition || !window.isSecureContext) {
      setStatus('microphone disabled')
      onError('Speech recognition is unavailable here. Type a command instead.')
      return
    }

    const engine = new Recognition()
    let latestText = ''
    let finalResult = false
    let alternatives = []
    const capture = { engine, captureTimer: null, finishTimer: null, finish }
    const isActive = () => recognition.current === capture

    function complete({ final = finalResult, error, abort = false } = {}) {
      if (!isActive()) return
      recognition.current = null
      clearTimeout(capture.captureTimer)
      clearTimeout(capture.finishTimer)
      if (abort) engine.abort()
      setTranscript('')
      setStatus('idle')
      if (error) onError(error, latestText)
      else if (latestText) onCommand(latestText, final, alternatives)
      else onError('No words were transcribed. Try again or type the command.')
    }

    function finish() {
      if (!isActive() || capture.finishTimer !== null) return
      clearTimeout(capture.captureTimer)
      setStatus('processing')
      // LiveKit needs the microphone after Web Speech releases it.
      const abortCapture = () => complete({
        abort: true,
        error: waitForEnd ? 'The browser did not release wake capture. Start the microphone and try again.' : undefined,
      })
      capture.finishTimer = setTimeout(abortCapture, 1800)
      try {
        engine.stop()
      } catch {
        abortCapture()
      }
    }

    recognition.current = capture
    engine.lang = languages[language]
    engine.interimResults = true
    engine.continuous = false
    engine.maxAlternatives = 3
    engine.onstart = () => {
      if (isActive() && capture.finishTimer === null) setStatus('listening')
    }
    engine.onspeechstart = () => {
      if (isActive() && capture.finishTimer === null) setStatus('voice detected')
    }
    engine.onspeechend = () => {
      if (isActive()) setStatus('processing')
    }
    engine.onresult = event => {
      if (!isActive()) return
      const results = Array.from(event.results)
      const text = results.map(result => result[0]?.transcript ?? '').join(' ').trim().replace(/\s+/gu, ' ')
      if (!text) return
      latestText = text
      alternatives = results.length === 1
        ? Array.from(results[0]).slice(1, 3).map(option => option.transcript.trim())
        : []
      setTranscript(text)
      finalResult = results.every(result => result.isFinal)
      if (finalResult) {
        if (waitForEnd) finish()
        else complete({ abort: true })
      } else if (capture.finishTimer === null) {
        setStatus('voice detected')
      }
    }
    engine.onerror = event => {
      const messages = {
        'not-allowed': 'Microphone permission was denied.',
        'service-not-allowed': 'This browser has blocked its speech recognition service.',
        'audio-capture': 'The browser could not read microphone audio.',
        'no-speech': 'No speech was detected.',
        network: 'The browser’s speech recognition service reported a network error.',
        'language-not-supported': 'The browser cannot recognize the selected language.',
      }
      const message = Object.hasOwn(messages, event.error) ? messages[event.error] : 'Speech recognition stopped.'
      complete({ error: `${message} You can still type the command.`, abort: true })
    }
    engine.onend = () => complete()

    setStatus('starting microphone')
    capture.captureTimer = setTimeout(finish, 15_000)
    try {
      engine.start()
    } catch {
      complete({ error: 'The microphone could not start. Type your command.' })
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

  return { status, transcript, listen, finishListening, speak, stop, stopCapture }
}
