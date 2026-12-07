// app/providers.tsx
'use client'
import { SessionProvider } from 'next-auth/react'
import { LanguageProvider } from '@/context/LanguageContext'
import SairParado from '@/app/components/SairParado'
import Impressora from '@/app/components/Impressora'

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <LanguageProvider>
        <SairParado />
        <Impressora />
        {children}
      </LanguageProvider>
    </SessionProvider>
  )
}