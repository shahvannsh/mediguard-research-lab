/** Address of the API. Empty in development (the dev server forwards /api). Set VITE_API_URL in production, for example https://api.example.com */
const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";
export const apiUrl = (path: string) => (base ? `${base}${path}` : `/api${path}`);
