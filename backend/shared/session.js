import { createHash } from 'node:crypto'

export function getSessionToken(request, cookieName = 'mintage_session') {
  const cookies = request.headers.cookie?.split(';') ?? []
  const cookie = cookies
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`))

  return cookie?.slice(cookieName.length + 1)
}

export function createRequireSession(
  database,
  {
    cookieName = 'mintage_session',
    secure = process.env.NODE_ENV === 'production',
  } = {},
) {
  return function requireSession(request, response, next) {
    const token = getSessionToken(request, cookieName)
    if (!token || !/^[a-f\d]{64}$/i.test(token)) {
      return response.status(401).json({ error: 'Please sign in.' })
    }

    const tokenHash = createHash('sha256').update(token).digest('hex')
    const user = database
      .prepare(`
        SELECT users.id, users.username
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ? AND sessions.expires_at > ?
      `)
      .get(tokenHash, Date.now())

    if (!user) {
      response.clearCookie(cookieName, {
        httpOnly: true,
        path: '/',
        sameSite: 'lax',
        secure,
      })
      return response.status(401).json({ error: 'Please sign in.' })
    }

    request.user = user
    return next()
  }
}
