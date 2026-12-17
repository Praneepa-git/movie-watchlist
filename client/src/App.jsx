import { Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import MoviesPage from './pages/MoviesPage.jsx'
import MovieDetailsPage from './pages/MovieDetailsPage.jsx'
import MovieEditorPage from './pages/MovieEditorPage.jsx'
import StatisticsPage from './pages/StatisticsPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="movies" element={<MoviesPage collection="all" />} />
        <Route path="watchlist" element={<MoviesPage collection="watchlist" />} />
        <Route path="watched" element={<MoviesPage collection="watched" />} />
        <Route path="favorites" element={<MoviesPage collection="favorites" />} />
        <Route path="statistics" element={<StatisticsPage />} />
        <Route path="movies/new" element={<MovieEditorPage mode="add" />} />
        <Route path="movies/:id" element={<MovieDetailsPage />} />
        <Route path="movies/:id/edit" element={<MovieEditorPage mode="edit" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
