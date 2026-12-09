/**
 * SERVER-ONLY TikTok credentials.
 * Used by /api/auth/* routes. Never import this from frontend/src.
 */

export const TIKTOK_CREDENTIALS = {
  clientKey: 'sbawm6a9sm8ieqe6kj',
  clientSecret: '9FucqaRYBjpR4OdUcA9BEghAwZTRWKyt',
  redirectUri: 'https://keepclip.vercel.app/api/auth/tiktok/callback',
  siteUrl: 'https://keepclip.vercel.app',
} as const

export function getTikTokConfig() {
  return {
    clientKey: process.env.TIKTOK_CLIENT_KEY || TIKTOK_CREDENTIALS.clientKey,
    clientSecret: process.env.TIKTOK_CLIENT_SECRET || TIKTOK_CREDENTIALS.clientSecret,
    redirectUri: process.env.TIKTOK_REDIRECT_URI || TIKTOK_CREDENTIALS.redirectUri,
    siteUrl:
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : TIKTOK_CREDENTIALS.siteUrl,
  }
}
