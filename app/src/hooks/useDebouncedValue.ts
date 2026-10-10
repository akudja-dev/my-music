import { useEffect, useState } from "react"

/** Значение, переставшее меняться на delay мс: прогноз не пересчитывается на каждую букву. */
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
