import { tmdb } from '../tmdb'

describe('tmdb client', () => {
  it('getPosterUrl returns full URL', () => {
    expect(tmdb.getPosterUrl('/abc123.jpg')).toBe('https://image.tmdb.org/t/p/w500/abc123.jpg')
  })

  it('getPosterUrl returns null for null path', () => {
    expect(tmdb.getPosterUrl(null)).toBeNull()
  })

  it('getBackdropUrl returns full URL', () => {
    expect(tmdb.getBackdropUrl('/abc123.jpg')).toBe('https://image.tmdb.org/t/p/w1280/abc123.jpg')
  })

  it('getDisplayTitle returns title for movies', () => {
    expect(tmdb.getDisplayTitle({ title: 'Inception', name: undefined } as any)).toBe('Inception')
  })

  it('getDisplayTitle returns name for tv', () => {
    expect(tmdb.getDisplayTitle({ name: 'Breaking Bad', title: undefined } as any)).toBe('Breaking Bad')
  })
})
