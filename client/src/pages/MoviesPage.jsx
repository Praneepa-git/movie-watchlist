import PagePlaceholder from '../components/PagePlaceholder.jsx'

const collections = {
  all: {
    title: 'All Movies',
    description: 'Browse your entire movie collection.',
  },
  watchlist: {
    title: 'Watchlist',
    description: 'Find the movies you plan to watch or are currently watching.',
  },
  watched: {
    title: 'Watched',
    description: 'Revisit the movies you have finished watching.',
  },
  favorites: {
    title: 'Favorites',
    description: 'Keep your favorite movies close at hand.',
  },
}

function MoviesPage({ collection }) {
  const { title, description } = collections[collection]

  return (
    <PagePlaceholder title={title} description={description}>
      This collection view will display movie records when data integration is
      implemented.
    </PagePlaceholder>
  )
}

export default MoviesPage
