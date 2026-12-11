import { createContext, useContext, useLayoutEffect } from 'react'

export const AssistantContext = createContext(null)

export function useAssistantActions(scope, execute) {
  const assistant = useContext(AssistantContext)
  const register = assistant?.register
  useLayoutEffect(() => register?.(scope, execute), [register, scope, execute])
}

export function updateDraft(form, action, categories, dateField) {
  const key = action.field === 'date' ? dateField : action.field
  const limits = { name: 100, description: 1000, location: 160, category: 40, [dateField]: 19 }
  if (!Object.hasOwn(limits, key) || action.value.length > limits[key]) return null
  let value = action.value
  if (key === 'category') {
    value = categories.find(category => category.toLowerCase() === value.toLowerCase())
    if (!value || value === 'All Items') return null
  }
  if (key === dateField && value && (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(value)
    || !Number.isFinite(Date.parse(value)) || Date.parse(value) > Date.now()
  )) return null
  return { ...form, [key]: value }
}
