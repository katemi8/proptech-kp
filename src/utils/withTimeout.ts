export class TimeoutError extends Error {
  constructor(label: string, ms: number) {
    super(`${label}: нет ответа дольше ${Math.round(ms / 1000)} с`)
    this.name = 'TimeoutError'
  }
}

export async function withTimeout<T>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(label, ms)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}