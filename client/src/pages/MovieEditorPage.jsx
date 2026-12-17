import { useParams } from 'react-router-dom'
import PagePlaceholder from '../components/PagePlaceholder.jsx'
import AddMoviePage from './AddMoviePage.jsx'

function MovieEditorPage({ mode }) {
  const { id } = useParams()
  const isEditing = mode === 'edit'

  if (!isEditing) return <AddMoviePage />

  return (
    <PagePlaceholder
      title="Edit Movie"
      description="Update a movie in your collection."
    >
      Editing for movie ID{' '}
      <span className="break-all font-medium text-text">{id}</span> will be
      available in a later task.
    </PagePlaceholder>
  )
}

export default MovieEditorPage
