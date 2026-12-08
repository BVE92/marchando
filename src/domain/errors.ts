/** A command that is well formed but not allowed in the current state (shown to the user as is). */
export class DomainError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DomainError'
  }
}

export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DomainError(message)
}
