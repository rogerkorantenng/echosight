import { defineConfig } from 'vite';
import { resolve } from 'path';
import { copyFileSync, mkdirSync, existsSync, renameSync, rmSync } from 'fs';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/index.ts'),
        content: resolve(__dirname, 'src/content/index.ts'),
        popup: resolve(__dirname, 'src/popup/index.html'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background') return 'background.js';
          if (chunkInfo.name === 'content') return 'content.js';
          return '[name].js';
        },
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
  plugins: [
    {
      name: 'copy-manifest',
      closeBundle() {
        // Copy manifest.json to dist
        copyFileSync(
          resolve(__dirname, 'manifest.json'),
          resolve(__dirname, 'dist/manifest.json')
        );
        // Copy content styles
        copyFileSync(
          resolve(__dirname, 'src/content/styles.css'),
          resolve(__dirname, 'dist/content.css')
        );
        // Create assets and popup folders
        const assetsDir = resolve(__dirname, 'dist/assets');
        const popupDir = resolve(__dirname, 'dist/popup');
        if (!existsSync(assetsDir)) {
          mkdirSync(assetsDir, { recursive: true });
        }
        if (!existsSync(popupDir)) {
          mkdirSync(popupDir, { recursive: true });
        }
        // Move popup HTML to correct location
        const srcPopup = resolve(__dirname, 'dist/src/popup/index.html');
        const destPopup = resolve(__dirname, 'dist/popup/index.html');
        if (existsSync(srcPopup)) {
          copyFileSync(srcPopup, destPopup);
          rmSync(resolve(__dirname, 'dist/src'), { recursive: true, force: true });
        }
        // Copy icons
        const iconSizes = [16, 48, 128];
        for (const size of iconSizes) {
          const iconSrc = resolve(__dirname, `assets/icon-${size}.png`);
          const iconDest = resolve(__dirname, `dist/assets/icon-${size}.png`);
          if (existsSync(iconSrc)) {
            copyFileSync(iconSrc, iconDest);
          }
        }
        // Copy onboarding page
        const onboardingDir = resolve(__dirname, 'dist/onboarding');
        if (!existsSync(onboardingDir)) {
          mkdirSync(onboardingDir, { recursive: true });
        }
        const onboardingSrc = resolve(__dirname, 'src/onboarding/index.html');
        if (existsSync(onboardingSrc)) {
          copyFileSync(onboardingSrc, resolve(onboardingDir, 'index.html'));
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
