import { useRef } from 'react'
import { updateDraft, useAssistantActions } from './actions.js'

export function useReportActions({ form, setForm, categories, dateField, image, formRef, busy, save }) {
  const previous = useRef(null)
  const identity = useRef(null)
  useAssistantActions('form', action => {
    if (busy) return { message: 'Wait for the report to finish saving or reading photo metadata.', failure: true }
    if (action.type === 'fill') {
      const draft = updateDraft(form, action, categories, dateField)
      if (!draft) return { message: 'Use a valid form field and value. For dates, use YYYY-MM-DDTHH:MM.', failure: true }
      previous.current = { before: form, after: draft }
      setForm(draft)
      return { message: `Updated ${action.field}.`, state: 'filling form' }
    }
    if (action.type === 'undo') {
      const change = previous.current
      previous.current = null
      if (change?.after !== form) return { message: 'There is no current assistant edit to undo.', failure: true }
      setForm(change.before)
      return { message: 'Field update undone.', state: 'filling form' }
    }
    const summary = [
      ['Item name', form.name], ['Category', form.category], ['Description', form.description],
      ['Location', form.location], ['Date and time', form[dateField]], ['Photo', image ? 'Attached' : 'Missing'],
    ]
    if (action.type === 'review') {
      const missing = summary.find(([, value]) => !value || value === 'Missing')
      if (action.live) {
        const remaining = summary.filter(([, value]) => !value || value === 'Missing').map(([label]) => label)
        return { message: remaining.length ? `Missing: ${remaining.join(', ')}.` : 'Required fields are filled. Review the report and submit it manually.' }
      }
      return { spoken: missing ? `Please provide ${missing[0].toLowerCase()} next.` : 'Review the completed draft in the assistant panel.', message: summary.map(([label, value]) => `${label}: ${value || 'missing'}.`).join(' ')
        + (missing ? ` Please provide ${missing[0].toLowerCase()} next.` : '') }
    }
    if (action.type === 'submitReport') {
      if (!image || !formRef.current?.reportValidity()) {
        return { message: 'Complete the required fields and attach a JPEG before submitting.', failure: true }
      }
      const label = 'Submit this report? ' + summary.map(([key, value]) => `${key}: ${value}.`).join(' ')
      const token = Symbol('report')
      identity.current = { token, form, image }
      return { confirm: { kind: 'report', token, label } }
    }
    if (action.type === 'confirmed' && action.kind === 'report') {
      const snapshot = identity.current
      identity.current = null
      if (snapshot?.token === action.token && snapshot.form === form && snapshot.image === image
        && formRef.current?.reportValidity()) return save()
      return { message: 'The report changed. Review it and request submission again.', failure: true }
    }
    return { message: 'This command does not apply to the report form.', failure: true }
  })
}
