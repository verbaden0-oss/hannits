/** One task/date tag is shared by local reminders and server Web Push. */
export function taskNotificationTag(taskId: string, date: string): string {
  return `task-${taskId}-${date}`
}

export function hasMatchingTaskNotification(tag: string, notifications: readonly { tag: string }[]): boolean {
  return tag.startsWith('task-') && notifications.some((notification) => notification.tag === tag)
}
