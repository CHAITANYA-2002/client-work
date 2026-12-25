import { monthOf } from '../lib/dates'
import type { Chat, User } from './types'

const mean = (values: number[]): number | null => (values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null)

export interface ChatStats {
  total: number
  missed: number
  missRate: number | null
  waitSecs: number | null
  minutes: number | null
  rating: number | null
}

/** Wait and length count answered chats only. A live chat nobody has taken yet is not missed. */
export function chatStats(chats: Chat[]): ChatStats {
  const answered = chats.filter((c) => c.operatorId !== null)
  const missed = chats.filter((c) => !c.open && c.operatorId === null).length
  return {
    total: chats.length,
    missed,
    missRate: chats.length > 0 ? missed / chats.length : null,
    waitSecs: mean(answered.map((c) => c.waitSecs)),
    minutes: mean(answered.map((c) => c.minutes)),
    rating: mean(chats.map((c) => c.rating).filter((r): r is number => r !== null)),
  }
}

export function byOperator(chats: Chat[], users: User[]): (ChatStats & { user: User })[] {
  return users
    .map((user) => ({ user, ...chatStats(chats.filter((c) => c.operatorId === user.id)) }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total)
}

export type Bucket = 'day' | 'week' | 'month'

function bucketOf(at: string, bucket: Bucket): string {
  if (bucket === 'day') return at.slice(0, 10)
  if (bucket === 'month') return monthOf(at)
  const day = new Date(`${at.slice(0, 10)}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return day.toISOString().slice(0, 10)
}

export function chatsOver(chats: Chat[], bucket: Bucket): { key: string; total: number; missed: number; wait: number }[] {
  const groups = new Map<string, Chat[]>()
  for (const chat of chats) {
    const key = bucketOf(chat.startedAt, bucket)
    groups.set(key, [...(groups.get(key) ?? []), chat])
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => {
    const stats = chatStats(list)
    return { key, total: stats.total, missed: stats.missed, wait: Math.round(stats.waitSecs ?? 0) }
  })
}
