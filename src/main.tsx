import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { startErrorReporting } from '@/services/errorReporting'
import { queryClient } from '@/services/queryClient'
import { routeRecoveryLink } from '@/services/passwordReset'
import App from './App'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

startErrorReporting()
routeRecoveryLink()

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
