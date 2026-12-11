import { useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { AssistantContext } from '../assistant/actions.js'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'

function ModalDialog({
  title,
  description,
  className = '',
  backdropClassName = '',
  onClose,
  actions = [],
  children,
}) {
  const assistant = useContext(AssistantContext)
  const registerAssistantHost = useCallback(node => {
    assistant?.setModalHost(node)
  }, [assistant])
  const [isClosing, setIsClosing] = useState(false)
  const dialogRef = useRef(null)
  const closeTimerRef = useRef(null)
  const isClosingRef = useRef(false)
  const titleId = useId()
  const descriptionId = useId()

  const closeWith = useCallback((callback = onClose) => {
    if (isClosingRef.current) return
    isClosingRef.current = true
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(callback, 160)
  }, [onClose])

  useEffect(() => {
    const previousActiveElement = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeWith()
        return
      }

      if (event.key !== 'Tab') return

      const focusableElements = dialogRef.current?.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusableElements?.length) {
        event.preventDefault()
        dialogRef.current?.focus()
        return
      }

      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      window.clearTimeout(closeTimerRef.current)
      document.body.style.overflow = previousOverflow
      if (previousActiveElement instanceof HTMLElement && previousActiveElement.isConnected) {
        previousActiveElement.focus()
      }
    }
  }, [closeWith])

  return createPortal(
    <div
      className={`modal-backdrop${backdropClassName ? ` ${backdropClassName}` : ''}${isClosing ? ' is-closing' : ''}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeWith()
      }}
    >
      <section
        ref={dialogRef}
        className={`modal-dialog ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
      >
        <button
          className="modal-dialog-close"
          type="button"
          aria-label="Close dialog"
          onClick={() => closeWith()}
        >
          <X aria-hidden="true" />
        </button>
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        {children}
        <div ref={registerAssistantHost} />
        {actions.length > 0 && (
          <div className="action-modal-options">
            {actions.map(({ label, Icon, onSelect }) => (
              <button
                className="action-modal-option"
                type="button"
                key={label}
                onClick={() => closeWith(onSelect)}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
                <ArrowRight aria-hidden="true" className="action-modal-arrow" />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>,
    document.body,
  )
}

export default ModalDialog
