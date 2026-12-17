import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

function NotFoundPage() {
  return (
    <div className="space-y-6">
      <p className="font-semibold text-rating">404</p>
      <h1>Page not found</h1>
      <p className="max-w-2xl text-text-secondary">
        The address you opened does not match a page in Movie Watchlist.
      </p>
      <Link to="/" className="button-primary gap-2">
        <ArrowLeft aria-hidden="true" className="size-5" />
        Back to Dashboard
      </Link>
    </div>
  )
}

export default NotFoundPage
