declare module '#astro-adapter-nitro/static' {
  const data: import('../build/stage.ts').StaticRedirectData;
  export default data;
}

declare module 'virtual:astro-adapter-nitro:config' {
  export const bodySizeLimit: number | undefined;
  export const experimentalDisableStreaming: boolean;
  export const port: number;
}
