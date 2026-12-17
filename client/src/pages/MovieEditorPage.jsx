import { useParams } from 'react-router-dom'
import PagePlaceholder from '../components/PagePlaceholder.jsx'

function MovieEditorPage({ mode }) {
  const { id } = useParams()
  const isEditing = mode === 'edit'

  return (
    <PagePlaceholder
      title={isEditing ? 'Edit Movie' : 'Add Movie'}
      description={
        isEditing
          ? 'Update a movie in your collection.'
          : 'Add a movie to your personal collection.'
      }
    >
      {isEditing ? (
        <>
          Editing for movie ID{' '}
          <span className="break-all font-medium text-text">{id}</span> will be
          available when movie forms and data integration are implemented.
        </>
      ) : (
        'The movie creation form will be added in a later task.'
      )}
    </PagePlaceholder>
  )
}

export default MovieEditorPage
