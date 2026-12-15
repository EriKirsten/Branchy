declare module '*.txt?dc' {
  import type { DcDef } from './runtime'
  const def: DcDef
  export default def
}

declare module 'virtual:dc-shared' {
  const css: string
  export default css
}
