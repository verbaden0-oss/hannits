export const PROMPT_VERSION: number

export const SYSTEM_PROMPTS: {
  line: string
  thought: string
  push: string
  insights: string
}

export function userFor(kind: string, payload: unknown): string
