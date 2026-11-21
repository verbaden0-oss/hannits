declare module 'bun:sqlite' {
  export interface Statement {
    all(...params: unknown[]): unknown[]
    get(...params: unknown[]): unknown
    run(...params: unknown[]): { changes: number }
  }

  export class Database {
    constructor(path: string, options?: { readonly?: boolean; create?: boolean; strict?: boolean })
    query(sql: string): Statement
    close(): void
  }
}
