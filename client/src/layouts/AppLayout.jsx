import { useEffect, useRef, useState } from 'react'
import { Clapperboard, Menu, Plus, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import AppNavigation from '../components/AppNavigation.jsx'

function Branding() {
  return (
    <Link
      to="/"
      className="flex min-h-11 min-w-0 items-center gap-3 rounded-sm font-semibold"
    >
      <Clapperboard aria-hidden="true" className="size-6 shrink-0 text-rating" />
      <span className="text-sm leading-tight sm:text-base">Movie Watchlist</span>
    </Link>
  )
}

function AppLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const location = useLocation()
  const menuButtonRef = useRef(null)
  const mainRef = useRef(null)
  const previousLocationRef = useRef(location.key)

  useEffect(() => {
    const heading = mainRef.current?.querySelector('h1')?.textContent
    document.title = heading ? `${heading} | Movie Watchlist` : 'Movie Watchlist'

    // Route changes close the disclosure and move focus to the newly rendered page.
    if (previousLocationRef.current !== location.key) {
      setIsMobileMenuOpen(false)
      mainRef.current?.focus()
      previousLocationRef.current = location.key
    }
  }, [location.key])

  useEffect(() => {
    if (!isMobileMenuOpen) return

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isMobileMenuOpen])

  function closeMobileNavigation() {
    setIsMobileMenuOpen(false)
    // Selecting the current page must also leave focus outside the hidden menu.
    mainRef.current?.focus()
  }

  return (
    <div className="flex-1 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only rounded-lg bg-text px-4 py-3 font-semibold text-background focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50"
      >
        Skip to content
      </a>

      <aside className="hidden border-r border-border bg-surface p-6 lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:gap-10 lg:overflow-y-auto">
        <Branding />
        <AppNavigation />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="border-b border-border">
          <div className="flex min-h-20 items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                ref={menuButtonRef}
                type="button"
                aria-label={isMobileMenuOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-navigation"
                onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface hover:bg-background"
              >
                {isMobileMenuOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </button>
              <Branding />
            </div>

            <p className="hidden text-sm text-text-secondary lg:block">
              Your personal movie collection
            </p>

            <NavLink
              to="/movies/new"
              onClick={() => setIsMobileMenuOpen(false)}
              className="button-primary shrink-0 gap-2"
            >
              <Plus aria-hidden="true" className="size-5" />
              <span className="sr-only sm:not-sr-only">Add Movie</span>
            </NavLink>
          </div>

          <div
            id="mobile-navigation"
            hidden={!isMobileMenuOpen}
            className="border-t border-border bg-surface px-4 py-4 sm:px-6 lg:hidden"
          >
            <AppNavigation onNavigate={closeMobileNavigation} />
          </div>
        </header>

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-8 focus-visible:-outline-offset-4 sm:px-6 sm:py-10 lg:px-8"
        >
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

export default AppLayout
