import { error, redirect } from '@sveltejs/kit'
import { ApiError, makeApi } from '$lib/api-client'
import type { PageServerLoadEvent } from './$types'

export async function load(event: PageServerLoadEvent) {
  const { me } = await event.parent()
  if (!me) throw redirect(303, '/login')
  const client = makeApi(event.fetch)
  let ticket
  try {
    ticket = await client.ticket(event.params.id)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) throw error(404, 'Ticket not found')
    throw err
  }
  return { ticket }
}
