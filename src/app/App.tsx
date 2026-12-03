import { QueryClientProvider } from '@tanstack/react-query'
import { LucideProvider } from 'lucide-react'
import { RouterProvider } from 'react-router/dom'

import { ThemeProvider } from '@/shared/lib/theme'

import { queryClient } from './api/query-client'
import { getRouter } from './router/router'
import './styles/index.css'

export function App() {
  const router = getRouter()
  return (
    <ThemeProvider>
      {/* 아이콘 선은 그린 크기와 상관없이 1.5px (디자인 시스템 6장) */}
      <LucideProvider strokeWidth={1.5} nonScalingStroke>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </LucideProvider>
    </ThemeProvider>
  )
}
