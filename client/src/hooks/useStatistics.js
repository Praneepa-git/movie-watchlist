import { useEffect } from 'react'
import useMovies from './useMovies.js'

function useStatistics() {
  // Depending on the provider's ensure callback also reloads an active page after invalidation.
  const { statistics, ensureStatistics, loadStatistics } = useMovies({ autoLoad: false })
  useEffect(() => { ensureStatistics() }, [ensureStatistics])
  return { ...statistics, retry: loadStatistics }
}

export default useStatistics
