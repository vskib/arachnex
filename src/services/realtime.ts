import type { RealtimeChannel } from '@supabase/supabase-js'
import { getSupabase } from './supabase'

export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'off'
export type ChannelKind = 'locations' | 'activity' | 'alerts' | 'places'

export interface TableListener {
  table: string
  event: 'INSERT' | 'UPDATE' | '*'
  onChange: (row: Record<string, unknown>) => void
}

/** Channels still being torn down, so the same topic isn't reopened too early. */
const closing = new Map<string, Promise<unknown>>()

/**
 * Joins the private channel circle:{id}:{kind} and listens to row changes in
 * that circle. Joining is authorized by the realtime.messages policy, and
 * Supabase checks every change against the table's RLS for this user.
 * `onGap` runs whenever changes may have been missed: when the server starts
 * streaming (which is a little after the channel is joined, and long after the
 * page's first fetch) and after every reconnect.
 * Returns the cleanup function.
 */
export function subscribeToCircle(
  circleId: string,
  kind: ChannelKind,
  listeners: TableListener[],
  onGap: () => void,
  onStatus?: (status: RealtimeStatus) => void,
): () => void {
  const supabase = getSupabase()
  const topic = `circle:${circleId}:${kind}`
  let channel: RealtimeChannel | null = null
  let cancelled = false
  let everSubscribed = false

  void (async () => {
    await closing.get(topic)
    try {
      await supabase.realtime.setAuth()
    } catch (err) {
      console.error('[realtime] could not set auth', err)
    }
    if (cancelled) return
    channel = supabase.channel(topic, { config: { private: true } })
    for (const l of listeners) {
      channel.on(
        'postgres_changes',
        // The overloads want a literal event; '*' covers the union's type.
        { event: l.event as '*', schema: 'public', table: l.table, filter: `circle_id=eq.${circleId}` },
        (payload) => l.onChange(payload.new as Record<string, unknown>),
      )
    }
    channel.on('system', {}, (message: { extension?: string; status?: string; message?: string }) => {
      if (cancelled || message.extension !== 'postgres_changes') return
      if (message.status === 'ok') onGap()
      else console.error('[realtime] change feed error', message.message)
    })
    channel.subscribe((state, err) => {
      if (cancelled) return
      if (state === 'SUBSCRIBED') {
        onStatus?.('live')
        if (everSubscribed) onGap()
        everSubscribed = true
      } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
        if (err) console.error('[realtime] channel error', err)
        onStatus?.('reconnecting')
      } else if (state === 'CLOSED') {
        onStatus?.('off')
      }
    })
  })()

  return () => {
    cancelled = true
    if (!channel) return
    const done = supabase.removeChannel(channel).finally(() => {
      if (closing.get(topic) === done) closing.delete(topic)
    })
    closing.set(topic, done)
  }
}
