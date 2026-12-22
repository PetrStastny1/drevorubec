import { defineConfig } from 'vite'

// Relative paths so dist/ runs from any folder or portal iframe. The models are inlined into the script
// (?inline), so the build is index.html, one script and one stylesheet.
export default defineConfig({ base: './', assetsInclude: ['**/*.glb'], build: { chunkSizeWarningLimit: 4000 } })
