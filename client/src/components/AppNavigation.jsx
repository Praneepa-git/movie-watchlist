import {
  BarChart3,
  Bookmark,
  CircleCheck,
  Heart,
  LayoutDashboard,
  Library,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

const navigationItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/movies', label: 'All Movies', icon: Library },
  { to: '/watchlist', label: 'Watchlist', icon: Bookmark },
  { to: '/watched', label: 'Watched', icon: CircleCheck },
  { to: '/favorites', label: 'Favorites', icon: Heart },
  { to: '/statistics', label: 'Statistics', icon: BarChart3 },
]

function AppNavigation({ onNavigate }) {
  return (
    <nav aria-label="Main navigation">
      <ul className="space-y-2">
        {navigationItems.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex min-h-12 items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium ${
                  isActive
                    ? 'border-primary bg-primary text-text'
                    : 'border-transparent text-text-secondary hover:border-border hover:bg-background hover:text-text'
                }`
              }
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default AppNavigation
