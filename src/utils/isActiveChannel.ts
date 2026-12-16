/**
 * A review channel is active when it has a non-blank URL. This is the only
 * reliable signal: `selected` is a form-only flag the backend never persists
 * (stored channels are `{ url, name }`), and newer channels (tiktok, podcast)
 * may be missing entirely on older reviewer documents.
 *
 * Shared by the public ReviewerCard and the copy-request gate so both agree on
 * what counts as a channel.
 */
const isActiveChannel = <T extends { url?: string }>(
  channel: T | null | undefined,
): channel is T => Boolean(channel?.url?.trim());

export default isActiveChannel;
