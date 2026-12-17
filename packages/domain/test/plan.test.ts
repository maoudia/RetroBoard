import { describe, expect, it } from 'vitest'
import { capParticipants, FREE_ENTITLEMENT, isParticipantCap, LIMITS, MIN_PARTICIPANTS, planCap } from '../src'

describe('participant cap and the plan (change board-creation-v2)', () => {
  it('knows the free plan: 15 participants, the smallest board is 2', () => {
    expect(FREE_ENTITLEMENT.maxParticipants).toBe(15)
    expect(MIN_PARTICIPANTS).toBe(2)
  })

  it('accepts only whole numbers from the smallest board to the relay limit', () => {
    expect(isParticipantCap(MIN_PARTICIPANTS)).toBe(true)
    expect(isParticipantCap(LIMITS.maxConnections)).toBe(true)
    for (const bad of [
      1,
      0,
      -2,
      LIMITS.maxConnections + 1,
      2.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '5',
      null,
      undefined,
    ])
      expect(isParticipantCap(bad), String(bad)).toBe(false)
  })

  it('bounds the plan by the relay limit and the smallest board', () => {
    expect(planCap()).toBe(15)
    expect(planCap({ maxParticipants: 50 })).toBe(LIMITS.maxConnections)
    expect(planCap({ maxParticipants: 100 })).toBe(LIMITS.maxConnections)
    expect(planCap({ maxParticipants: 1 })).toBe(MIN_PARTICIPANTS)
    expect(planCap({ maxParticipants: 0 })).toBe(MIN_PARTICIPANTS)
    expect(planCap({ maxParticipants: 20.9 })).toBe(20)
  })

  it('caps a request to the plan, defaults to the plan, and never goes under the smallest board', () => {
    expect(capParticipants(10)).toBe(10)
    expect(capParticipants(15)).toBe(15)
    expect(capParticipants(16)).toBe(15)
    expect(capParticipants(500)).toBe(15)
    expect(capParticipants(16, { maxParticipants: 50 })).toBe(16)
    expect(capParticipants(40, { maxParticipants: 50 })).toBe(LIMITS.maxConnections)
    expect(capParticipants(1)).toBe(MIN_PARTICIPANTS)
    expect(capParticipants(-5)).toBe(MIN_PARTICIPANTS)
    expect(capParticipants(null)).toBe(15)
    expect(capParticipants(undefined)).toBe(15)
    expect(capParticipants(Number.NaN)).toBe(15)
    expect(capParticipants(Number.POSITIVE_INFINITY)).toBe(15)
    expect(capParticipants(7.6)).toBe(8)
    expect(capParticipants(null, { maxParticipants: 8 })).toBe(8)
  })
})
