/**
 * Релей подій до socket.io сервісу (mini-services/live-feed на порту 3003).
 * Викликається лише з серверного коду.
 */
export function broadcast(event: string, payload: unknown): void {
  fetch('http://127.0.0.1:3004/internal/emit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, payload }),
    signal: AbortSignal.timeout(2000),
  }).catch(() => {
    // релей може бути недоступний — це не блокує угоду
  })
}
