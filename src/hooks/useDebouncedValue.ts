import { useEffect, useState } from 'react'

/** `value`, once it has stopped changing for `ms`. An empty string comes through at once. */
export function useDebouncedValue(value: string, ms = 300) {
  const [debounced, setDebounced] = useState(value)
  if (value === '' && debounced !== '') setDebounced('')
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return value === '' ? '' : debounced
}
