# Moments by Muzahida

A responsive photography portfolio with a public gallery and a private administrator area. The owner can upload photos from a phone or computer, add a caption, and delete photographs. Supabase provides image storage, database and authentication.

## Already configured

- Supabase project URL and browser-safe publishable key are configured in `src/config.js`.
- The website expects the Supabase table `public.photos` and public Storage bucket `portfolio-photos`.
- Only the designated administrator should be allowed to upload or delete. Confirm the database and Storage policies in your Supabase project before publishing.

## Run locally

```bash
npm install
npm run dev
```

## Deploy on Vercel (free tier)

1. Sign in at https://vercel.com/ using GitHub.
2. Import `Mahmudkuet/moments-by-muzahida`.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. Deploy. Vercel will build the site from this repository.

No environment variables are required for this starter because the public Supabase URL and publishable key are in `src/config.js`. Do not add a Supabase secret or service-role key to frontend code, GitHub, or Vercel client-side variables.

## Security

- Public visitors can read the gallery. The Storage bucket is public, so uploaded images are viewable by anyone.
- Keep public sign-ups disabled. Create admin accounts manually in Supabase.
- The Supabase policies should restrict insert and delete actions to Muzahida's administrator UUID only. Verify this before the site goes live.
- Never expose a Supabase secret/service-role key. If a secret key was shared, rotate it in Supabase.
- Do not upload private or sensitive photographs.

## Image limits

The uploader accepts JPG, PNG and WebP files up to 10 MB each. Supabase and Vercel free plans have quotas and usage limits; check their current dashboards periodically.
