import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react"

export type ThemeChoice = "system" | "light" | "dark"

interface ThemeContextValue {
  theme: ThemeChoice
  resolved: "light" | "dark"
  setTheme: (theme: ThemeChoice) => void
}

const STORAGE_KEY = "mymusic-theme"
const DARK_QUERY = "(prefers-color-scheme: dark)"
const ThemeContext = createContext<ThemeContextValue | null>(null)

function storedTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === "light" || value === "dark" || value === "system" ? value : "system"
  } catch {
    return "system"
  }
}

/** Без matchMedia (тесты, старый WebView) тема считается тёмной: так задумана студия. */
function systemPrefersDark(): boolean {
  return window.matchMedia?.(DARK_QUERY)?.matches ?? true
}

/**
 * Тема интерфейса: класс dark на html и color-scheme. Своя реализация вместо
 * next-themes: та вставляет inline-скрипт, который запрещает CSP приложения.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(storedTheme)
  const [prefersDark, setPrefersDark] = useState(systemPrefersDark)

  useEffect(() => {
    const query = window.matchMedia?.(DARK_QUERY)
    if (!query) return
    const onChange = () => setPrefersDark(query.matches)
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [])

  const resolved = theme === "system" ? (prefersDark ? "dark" : "light") : theme

  useLayoutEffect(() => {
    const root = document.documentElement
    // Тема меняется мгновенно, как в Windows: на время смены класса переходы
    // отключены, иначе цвета элементов с transition плавно перетекают.
    const freeze = document.createElement("style")
    freeze.dataset.themeSwitch = ""
    freeze.textContent = "*, *::before, *::after { transition: none !important; }"
    document.head.appendChild(freeze)
    root.classList.toggle("dark", resolved === "dark")
    root.style.colorScheme = resolved
    void window.getComputedStyle(document.body).color
    const timer = window.setTimeout(() => freeze.remove(), 0)
    return () => {
      window.clearTimeout(timer)
      freeze.remove()
    }
  }, [resolved])

  const setTheme = useCallback((next: ThemeChoice) => {
    setThemeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Хранилище недоступно: тема живёт до перезапуска.
    }
  }, [])

  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) throw new Error("useTheme вызван вне ThemeProvider")
  return value
}
