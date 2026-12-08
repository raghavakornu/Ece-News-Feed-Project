// Server-side RSS relay. Browsers can't fetch these feeds directly (no CORS
// headers), so the page asks this function instead of a public proxy.
// Only feeds in the allowlist can be fetched, so this isn't an open proxy.
const ALLOWED_FEEDS = new Set([
  'https://spectrum.ieee.org/feeds/feed.rss',
  'https://www.eetimes.com/feed/',
  'https://semiengineering.com/feed/',
])

export default async (req: Request) => {
  const target = new URL(req.url).searchParams.get('url') || ''
  if (!ALLOWED_FEEDS.has(target)) {
    return new Response('Feed not allowed', { status: 400 })
  }

  try {
    const res = await fetch(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SignalsDaily/1.0; +https://signalsdaily.netlify.app)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(9000),
    })
    if (!res.ok) {
      return new Response(`Upstream HTTP ${res.status}`, { status: 502 })
    }
    return new Response(await res.text(), {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        // Cache at the edge for 10 minutes and serve stale copies while refreshing,
        // so most visitors never wait on (or hammer) the upstream sites.
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=600, stale-while-revalidate=3600',
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch (e) {
    const msg = e instanceof Error && e.name === 'TimeoutError' ? 'Upstream timeout' : 'Upstream fetch failed'
    return new Response(msg, { status: 504 })
  }
}

export const config = {
  path: '/api/feed',
}
