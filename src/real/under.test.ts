import { describe, expect, it } from 'vitest'
import { under } from './under'

const far = 'http://127.0.0.1:5311/api/hub-relay'
const own = 'http://127.0.0.1:5311/hub'

describe('an address made with what a hub named', () => {
  it('is asked when it stays under the hub', () => {
    expect(under(far, '/reads/3f2a9c1e-77aa-4b1e-9d0c-5a1b2c3d4e5f')).toBe(true)
    expect(under(own, '/chats/abc/messages/def')).toBe(true)
    expect(under(own, '/files/abc?token=x%2Fy')).toBe(true)
    expect(under('/hub', '/people/abc/picture?v=2&token=x')).toBe(true)
  })
  it('is not asked when an id walks out of the hub', () => {
    expect(under(far, '/reads/../../conversations/abc/stop')).toBe(false)
    expect(under(own, '/reads/../../api/conversations/abc')).toBe(false)
    expect(under(far, '/chats/../../settings')).toBe(false)
  })
  it('is not asked when the walk is hidden', () => {
    expect(under(far, '/reads/%2e%2e/%2E%2E/conversations/abc/stop')).toBe(false)
    expect(under(far, '/reads/..\\..\\conversations\\abc')).toBe(false)
    expect(under(far, '/reads/.\t./.\n./conversations/abc')).toBe(false)
  })
  it('is not asked when it reaches a neighbour of the root or no path at all', () => {
    expect(under(own, '/../hub-other/x')).toBe(false)
    expect(under(own, '')).toBe(false)
    expect(under(own, 'x')).toBe(false)
    expect(under(own, '//elsewhere.example/x')).toBe(true) // still this machine: "/hub//elsewhere.example/x"
  })
})
