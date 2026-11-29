import { describe, expect, it, vi } from 'vitest'
import { buildChatContext, sendChatMessage, completedChatHistory } from './chat'

describe('chat service', () => {
  it('builds bounded context and rejects malformed replies', async () => {
    const context = buildChatContext(null, null, null)
    expect(context.location).toBeNull()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ nope: true }), { status: 200 })))
    await expect(sendChatMessage({ message: 'hello', history: [], context })).rejects.toThrow('invalid reply')
  })

  it('handles non-ok and non-JSON responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('oops', { status: 500 })))
    await expect(sendChatMessage({ message: 'hello', history: [], context: buildChatContext(null, null, null) })).rejects.toThrow('could not process')
  })

  it('returns completed history pairs', () => {
    expect(completedChatHistory([
      { role: 'user', text: 'one' },
      { role: 'assistant', text: 'answer' },
      { role: 'assistant', text: 'orphan' },
      { role: 'user', text: 'two' },
    ])).toEqual([{ user: 'one', assistant: 'answer' }])
  })
})
