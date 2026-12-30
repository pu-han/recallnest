declare module '@deepseek-ai/cordis' {
  export type Context = any;
  export class Service {
    constructor(...args: any[]);
    [key: string]: any;
  }
}

declare module '@deepseek-ai/dsh-tools' {
  export function defineTool(...args: any[]): any;
}

declare module '@deepseek-ai/dsh-llm' {
  export function createUserMessage(...args: any[]): any;
}
