/** Очередь асинхронных действий: следующее начинается только после предыдущего, даже если то завершилось ошибкой. */
export type SerialQueue = <T>(job: () => Promise<T>) => Promise<T>

export function createSerialQueue(): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(job: () => Promise<T>) => {
    const result = tail.then(job, job)
    tail = result.catch(() => undefined)
    return result
  }
}
