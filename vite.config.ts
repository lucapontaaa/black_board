/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Il sito è pubblicato su https://lucapontaaa.github.io/black_board/
export default defineConfig({
  base: '/black_board/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
