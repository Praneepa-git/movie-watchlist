import { useEffect } from 'react'
import useMovies from './useMovies.js'

function useStatistics() {
  const { statistics, ensureStatistics, loadStatistics } = useMovies({ autoLoad: false })
  useEffect(() => { ensureStatistics() }, [ensureStatistics])
  return { ...statistics, retry: loadStatistics }
}

export default useStatistics
