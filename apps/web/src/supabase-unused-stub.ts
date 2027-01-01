/**
 * Build-time stub for Supabase sub-clients that MediGuard's web app does not use
 * (realtime, storage, postgrest, functions). Only @supabase/auth-js is kept real.
 *
 * If apps/web ever starts using supabase.from(), .storage, .channel(), or .functions,
 * remove the matching alias from vite.config.ts.
 */
class UnusedClient {
  setAuth() {
    return Promise.resolve();
  }
  getChannels() {
    return [];
  }
  removeChannel() {
    return Promise.resolve("ok");
  }
  removeAllChannels() {
    return Promise.resolve([]);
  }
  channel() {
    throw new Error("Supabase Realtime is not bundled in this build.");
  }
  from() {
    throw new Error("Supabase PostgREST is not bundled in this build.");
  }
  schema() {
    throw new Error("Supabase PostgREST is not bundled in this build.");
  }
  rpc() {
    throw new Error("Supabase PostgREST is not bundled in this build.");
  }
  invoke() {
    throw new Error("Supabase Functions is not bundled in this build.");
  }
}

class UnusedError extends Error {}

export const RealtimeClient = UnusedClient;
export const PostgrestClient = UnusedClient;
export const PostgrestError = UnusedError;
export const StorageClient = UnusedClient;
export const StorageApiError = UnusedError;
export const FunctionsClient = UnusedClient;
export const FunctionsError = UnusedError;
export const FunctionsFetchError = UnusedError;
export const FunctionsHttpError = UnusedError;
export const FunctionsRelayError = UnusedError;
export const FunctionRegion = {};
export const REALTIME_LISTEN_TYPES = {};
export const REALTIME_POSTGRES_CHANGES_LISTEN_EVENT = {};
export const REALTIME_PRESENCE_LISTEN_EVENTS = {};
export const REALTIME_SUBSCRIBE_STATES = {};
export const REALTIME_CHANNEL_STATES = {};
