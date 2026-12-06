/// <reference types="vite-plugin-pwa/client" />
declare module 'virtual:content' {
  const manifest: import('./types').Manifest;
  export default manifest;
}
