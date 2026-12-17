import { useParams } from 'react-router-dom'
import PagePlaceholder from '../components/PagePlaceholder.jsx'

function MovieDetailsPage() {
  const { id } = useParams()

  return (
    <PagePlaceholder
      title="Movie Details"
      description="Movie information, viewing status, ratings and reviews."
    >
      Details for movie ID <span className="break-all font-medium text-text">{id}</span>{' '}
      will be loaded when data integration is implemented. This page does not yet
      verify whether the movie exists.
    </PagePlaceholder>
  )
}

export default MovieDetailsPage
