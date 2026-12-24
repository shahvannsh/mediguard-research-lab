# Connecting an AI app to MediGuard (MCP)

MediGuard runs a small read-only MCP server at `<PUBLIC_URL>/mcp`. A user's AI app can search the official alert lists and check a product and batch against them. It can see nothing else: no photos, projects or account data.

## How the sign-in works
1. The AI app calls `/mcp` with no token. MediGuard answers 401 and points to `/.well-known/oauth-protected-resource`.
2. That page names the Supabase project as the authorization server. The AI app registers itself there and sends the user to your approval page, `/oauth/consent` (Consent.tsx).
3. The user signs in, sees the app's name and what it can do, and presses Allow. Supabase issues a token to that app.
4. The token carries a `client_id`. The API accepts such tokens ONLY at `/mcp` and rejects them everywhere else (403). Ordinary web-session tokens are rejected at `/mcp`.

## Set-up (Supabase dashboard)
- Authentication > OAuth Server: enable it, set the Authorization Path to `/oauth/consent`, and set the Site URL to your web app's address.
- Decide on dynamic client registration. ON means any AI app can register itself and ask a user for approval (least hassle). OFF means you register trusted apps by hand. The blast radius is small because the tools read only public data, but users could still be tricked into approving a look-alike app.
- API Worker settings: `PUBLIC_URL` (the Worker's public https address, no trailing slash). Give `<PUBLIC_URL>/mcp` to the AI app as a remote MCP server.

## Not verified yet
- Not tried with a real AI app or a live Supabase OAuth server. Tested only with locally signed tokens and the MCP SDK's own request format.
- Check on a live token that `iss`, `aud` and `client_id` look as the code expects (aud "authenticated", a `client_id` claim).
- Users need a way to see and revoke connected apps. Check Supabase's tools for this before launch.
- The AI app writes its own answers. MediGuard's tools return the safety wording with every result, but cannot control how it is repeated.
