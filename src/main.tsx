import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/architects-daughter'
import '@fontsource/permanent-marker'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
