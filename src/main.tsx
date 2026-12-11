import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { applyTheme, currentTheme } from '@/features/canvas/themeDom'

// shadcn tokens switch on the .dark class: the saved choice wins, else follow the OS setting.
applyTheme(currentTheme())
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(currentTheme()))

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
