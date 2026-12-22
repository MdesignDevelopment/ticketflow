import type { Metadata } from 'next'
import './globals.css'
import Providers from '@/components/Providers'
import { themeInitScript } from '@/lib/theme'

export const metadata: Metadata = {
  title: 'TicketFlow — L1 Support',
  description: 'Internal ticket management and dashboard',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme is set on the server and corrected before paint by themeInitScript;
    // ThemeProvider takes over on the client.
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        {/* Inline on purpose: it runs from the server HTML before first paint (next/script only queues it until
            Next's JS loads, which flashes the light theme). React warns about it only when the whole tree re-renders
            in the browser, e.g. after a page crashes in dev. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before hydration. */}
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
