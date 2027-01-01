import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const unusedSupabase = fileURLToPath(new URL("./src/supabase-unused-stub.ts", import.meta.url));

export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: {
    // MediGuard web uses only supabase.auth; keep unused sub-clients out of the initial JS bundle.
    alias: {
      "@supabase/realtime-js": unusedSupabase,
      "@supabase/storage-js": unusedSupabase,
      "@supabase/postgrest-js": unusedSupabase,
      "@supabase/functions-js": unusedSupabase,
    },
  },
  server: { proxy: { "/api": { target: "http://localhost:8787", rewrite: (p) => p.replace(/^\/api/, "") } } },
});
