declare module '#astro-adapter-nitro/static' {
  const data: import('../build/stage.ts').StaticRedirectData;
  export default data;
  /** Prerendered `404.html` / `500.html`, keyed by file name. */
  export const errorPages: Record<string, string | undefined>;
}

declare module 'virtual:astro-adapter-nitro:config' {
  export const bodySizeLimit: number | undefined;
  export const experimentalDisableStreaming: boolean;
  export const port: number;
}
