declare module 'wawoff2/compress.js' {
  export function compress(input: Uint8Array): Promise<Uint8Array>;
}

declare module 'wawoff2/decompress.js' {
  export function decompress(input: Uint8Array): Promise<Uint8Array>;
}
