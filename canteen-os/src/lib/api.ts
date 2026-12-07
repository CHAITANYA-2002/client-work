import 'server-only'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { AuthError } from './auth'
import { OrderError } from './orders'

export function ok(data: unknown) {
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

/** Wraps a route so known errors become clean JSON messages and nothing internal leaks. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args)
    } catch (error) {
      if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: 401 })
      if (error instanceof OrderError) return NextResponse.json({ error: error.message }, { status: 409 })
      if (error instanceof ZodError) return NextResponse.json({ error: 'Some details are missing or wrong.' }, { status: 400 })
      console.error(error)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
  }
}
