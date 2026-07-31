import { redirect } from 'next/navigation'
import Nav from '@/components/Nav'
import { getSession } from '@/lib/auth/server'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect('/login')
  return (
    <>
      <Nav session={session} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  )
}
