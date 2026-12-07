// app/providers.tsx
'use client'
import { SessionProvider } from 'next-auth/react'
import { LanguageProvider } from '@/context/LanguageContext'
import SairParado from '@/app/components/SairParado'

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <LanguageProvider>
        <SairParado />
        {children}
      </LanguageProvider>
    </SessionProvider>
  )
}