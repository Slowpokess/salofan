const baseUrl = process.env.SALOFAN_HEALTH_URL || 'http://127.0.0.1:3000/api/health'

try {
  const response = await fetch(baseUrl)
  const body = await response.json()
  console.log(JSON.stringify(body))
  if (!response.ok || body.status !== 'ok') process.exit(1)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
