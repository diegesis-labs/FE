/** `POST /api/spotify/token`의 응답 (BE docs/API.md 4.13절). 메모리에만 둔다 */
export type SpotifyToken = {
  access_token: string
  /** ISO 8601. 한 시간쯤 뒤다 */
  expires_at: string
}
