import type { NextAuthConfig } from 'next-auth'

// Edge-compatible config — no Prisma, no bcrypt
// Used by middleware to verify JWT tokens only
const SHIFT_SECONDS = 12 * 60 * 60

export const authConfig = {
  trustHost: true,
  session: { strategy: 'jwt' as const },
  pages: { signIn: '/login' },
  callbacks: {
    jwt({ token, user }: any) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.engineerPrefix = user.engineerPrefix
        // "Keep me signed in" unchecked: the session ends after one shift instead of the 30-day default.
        if (!user.remember) token.shiftEndsAt = Math.floor(Date.now() / 1000) + SHIFT_SECONDS
      }
      if (token.shiftEndsAt && Math.floor(Date.now() / 1000) > token.shiftEndsAt) return null
      return token
    },
    session({ session, token }: any) {
      if (session.user) {
        session.user.id = token.id
        session.user.role = token.role
        session.user.engineerPrefix = token.engineerPrefix
      }
      return session
    },
  },
  providers: [],
} satisfies NextAuthConfig
