import type { Request, Response } from 'express'
import app from '../src/server/app'

/** Bridges Vercel's catch-all function path to the shared Express application. */
export default function handler(request: Request, response: Response): void {
  const queryIndex = request.url.indexOf('?')
  const pathname =
    queryIndex === -1 ? request.url : request.url.slice(0, queryIndex)
  if (!pathname.startsWith('/api/')) {
    const query = queryIndex === -1 ? '' : request.url.slice(queryIndex)
    request.url = `/api${pathname === '/' ? '' : pathname}${query}`
  }
  app(request, response)
}
