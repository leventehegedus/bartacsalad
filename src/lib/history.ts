/** Bounded LIFO of undo actions. */
export class UndoStack<T> {
  private items: T[] = []
  private readonly limit: number
  constructor(limit = 20) {
    this.limit = limit
  }
  push(item: T) {
    this.items.push(item)
    if (this.items.length > this.limit) this.items.shift()
  }
  pop(): T | undefined {
    return this.items.pop()
  }
  get size() {
    return this.items.length
  }
}
