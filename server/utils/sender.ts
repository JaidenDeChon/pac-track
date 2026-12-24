import type { H3Event } from 'h3'
import { isIP } from 'node:net'

/** IPv4 addresses written as IPv6 (::ffff:203.0.113.7), as Node reports them on dual-stack sockets. */
const MAPPED_IPV4 = /^::ffff:(?=\d+\.)/i

/**
 * The reader's IP address, for rate limits only, or null when it is not known. Netlify sets its header
 * itself and drops one sent by the reader; X-Forwarded-For is not used because a reader can set it.
 */
export function senderAddress(event: H3Event): string | null {
  const raw = getRequestHeader(event, 'x-nf-client-connection-ip') ?? event.node.req.socket?.remoteAddress ?? ''
  const ip = raw.trim().replace(MAPPED_IPV4, '')
  return isIP(ip) ? ip : null
}
