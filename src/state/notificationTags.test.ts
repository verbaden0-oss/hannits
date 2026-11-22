import { describe, expect, it } from 'vitest'
import { hasMatchingTaskNotification, taskNotificationTag } from './notificationTags'

describe('notification tags', () => {
  it('groups local and server reminders for the same task and date', () => {
    const taskId = 'task-123'
    const date = '2026-11-22'
    const tag = taskNotificationTag(taskId, date)
    expect(tag).toBe('task-task-123-2026-11-22')
    expect(tag).toBe(`task-${taskId}-${date}`)
    expect(taskNotificationTag(taskId, '2026-11-23')).not.toBe(tag)
  })

  it('skips a local task reminder when the matching push already exists', () => {
    const tag = taskNotificationTag('task-123', '2026-11-22')
    expect(hasMatchingTaskNotification(tag, [{ tag }])).toBe(true)
    expect(hasMatchingTaskNotification(tag, [{ tag: 'task-task-123-2026-11-21' }])).toBe(false)
    expect(hasMatchingTaskNotification('stride-test', [{ tag: 'stride-test' }])).toBe(false)
  })
})
