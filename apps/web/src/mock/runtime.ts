import type { Session, SupabaseClient } from "@supabase/supabase-js";
import {
  MOCK_ALERT_ROWS,
  MOCK_ASSIST,
  MOCK_DATA_SUMMARY_EMPTY,
  MOCK_DATA_SUMMARY_LOADED,
  MOCK_MARKER,
  MOCK_SCANS,
  mockLookup,
  type MockAssistScenario,
  type MockDataScenario,
  type MockScanScenario,
} from "./fixtures";

export type MockConfig = {
  scan: MockScanScenario;
  assist: MockAssistScenario;
  data: MockDataScenario;
  cameraDenied: boolean;
  hideBar: boolean;
};

const params = new URLSearchParams(window.location.search);
const validScan: MockScanScenario[] = ["warning_signs", "no_warning_signs_found", "could_not_check", "slow", "busy", "unreadable", "failed"];
const validAssist: MockAssistScenario[] = ["answer", "urgent", "rejected", "busy"];
const validData: MockDataScenario[] = ["loaded", "empty"];

function pick<T extends string>(val: string | null, allowed: T[], fallback: T): T {
  return val && (allowed as string[]).includes(val) ? (val as T) : fallback;
}

export const mockConfig: MockConfig = {
  scan: pick(params.get("mockScan"), validScan, "warning_signs"),
  assist: pick(params.get("mockAssist"), validAssist, "answer"),
  data: pick(params.get("mockData"), validData, "loaded"),
  cameraDenied: params.get("mockCam") === "denied",
  hideBar: params.get("mockBar") === "0",
};

const listeners = new Set<(event: string, session: Session | null) => void>();
const fakeSession: Session = {
  access_token: `${MOCK_MARKER}_token`,
  refresh_token: `${MOCK_MARKER}_refresh`,
  expires_in: 3600,
  token_type: "bearer",
  user: {
    id: `${MOCK_MARKER}_user`,
    aud: "authenticated",
    role: "authenticated",
    email: "tester@example.invalid",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  },
} as Session;

let currentSession: Session | null = params.get("mockAuth") === "out" ? null : fakeSession;

function emit(event: string, session: Session | null) {
  currentSession = session;
  listeners.forEach((fn) => fn(event, session));
}

export function setMockSignedIn(signedIn: boolean) {
  emit(signedIn ? "SIGNED_IN" : "SIGNED_OUT", signedIn ? fakeSession : null);
}

export const mockSupabase = {
  auth: {
    onAuthStateChange(cb: (event: string, session: Session | null) => void) {
      listeners.add(cb);
      queueMicrotask(() => cb(currentSession ? "INITIAL_SESSION" : "SIGNED_OUT", currentSession));
      return { data: { subscription: { unsubscribe: () => { listeners.delete(cb); } } } };
    },
    async signInWithPassword() {
      emit("SIGNED_IN", fakeSession);
      return { data: { session: fakeSession, user: fakeSession.user }, error: null };
    },
    async signUp() {
      return { data: { session: null, user: null }, error: null };
    },
    async resetPasswordForEmail() {
      return { data: {}, error: null };
    },
    async updateUser() {
      emit("SIGNED_IN", fakeSession);
      return { data: { user: fakeSession.user }, error: null };
    },
    async signOut() {
      emit("SIGNED_OUT", null);
      return { error: null };
    },
    oauth: {
      async getAuthorizationDetails(id: string) {
        if (id === "expired") return { data: null, error: new Error("expired") };
        return {
          data: {
            authorization_id: id,
            client: { name: "Example AI Assistant (Mock)", uri: "https://example.invalid" },
            scope: "alerts:read",
          },
          error: null,
        };
      },
      async approveAuthorization() {
        return { data: { redirect_url: `${window.location.origin}/?mockApproved=1` }, error: null };
      },
      async denyAuthorization() {
        return { data: { redirect_url: `${window.location.origin}/?mockDenied=1` }, error: null };
      },
    },
  },
} as unknown as SupabaseClient;

function wait(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      signal.addEventListener("abort", () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      }, { once: true });
    }
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let installed = false;

export function installMockNetwork() {
  if (installed) return;
  installed = true;
  console.info(`[MediGuard] Dev mock mode active (${MOCK_MARKER}).`);

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(raw, window.location.origin);
    const path = url.pathname.replace(/^\/api/, "");

    if (!raw.startsWith("/api/") && !url.pathname.startsWith("/api/")) {
      return realFetch(input, init);
    }

    if (path === "/dashboard") {
      await wait(120, init?.signal);
      const summary = mockConfig.data === "empty" ? MOCK_DATA_SUMMARY_EMPTY : MOCK_DATA_SUMMARY_LOADED;
      return jsonResponse({
        usage: {
          scan: { used: 3, limit: 20 },
          assist: { used: 1, limit: 10 },
        },
        alerts:
          summary.records > 0
            ? { records: summary.records, latestMonth: summary.latestMonth, byAuthority: summary.byAuthority }
            : null,
      });
    }

    if (path === "/scan" && (init?.method ?? "GET").toUpperCase() === "POST") {
      const scenario = mockConfig.scan;
      if (scenario === "slow") {
        await wait(8000, init?.signal);
        return jsonResponse(MOCK_SCANS.warning_signs);
      }
      await wait(450, init?.signal);
      if (scenario === "busy") return jsonResponse({ error: "busy" }, 503);
      if (scenario === "unreadable") return jsonResponse({ error: "unreadable" }, 422);
      if (scenario === "failed") throw new TypeError("Mock network failure");
      return jsonResponse({ ...(MOCK_SCANS[scenario] as Record<string, unknown>), lookup: mockLookup(url.searchParams.get("mode")) });
    }

    if (path === "/assist" && (init?.method ?? "GET").toUpperCase() === "POST") {
      await wait(350, init?.signal);
      if (mockConfig.assist === "busy") return jsonResponse({ error: "busy" }, 503);
      return jsonResponse(MOCK_ASSIST[mockConfig.assist]);
    }

    if (path === "/data/summary") {
      await wait(100, init?.signal);
      return jsonResponse(mockConfig.data === "empty" ? MOCK_DATA_SUMMARY_EMPTY : MOCK_DATA_SUMMARY_LOADED);
    }

    if (path === "/data/search") {
      await wait(120, init?.signal);
      if (mockConfig.data === "empty") {
        return jsonResponse({ total: 0, page: 1, pageSize: 25, capped: false, rows: [] });
      }
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const kind = url.searchParams.get("kind") ?? "";
      const authority = url.searchParams.get("authority") ?? "";
      const month = url.searchParams.get("month") ?? "";
      const rows = MOCK_ALERT_ROWS.filter((r) => {
        if (q && !`${r.product} ${r.batch} ${r.manufacturer}`.toLowerCase().includes(q)) return false;
        if (kind && r.kind !== kind) return false;
        if (authority && r.authority !== authority) return false;
        if (month && r.month !== month) return false;
        return true;
      });
      return jsonResponse({ total: rows.length, page: 1, pageSize: 25, capped: false, rows });
    }

    if (path === "/account/export") {
      await wait(150, init?.signal);
      return jsonResponse({ marker: MOCK_MARKER, exportedAt: new Date().toISOString(), projects: [] });
    }

    if (path === "/account" && (init?.method ?? "GET").toUpperCase() === "DELETE") {
      await wait(150, init?.signal);
      if (url.searchParams.get("confirm") !== "DELETE") return jsonResponse({ error: "Type DELETE to confirm." }, 400);
      return jsonResponse({ ok: true });
    }

    return realFetch(input, init);
  };

  // Patch camera API in mock mode so camera-permission-denied can be tested reliably.
  if (navigator.mediaDevices) {
    const origGetUserMedia = navigator.mediaDevices.getUserMedia?.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (mockConfig.cameraDenied) {
        throw new DOMException("Permission denied (mock)", "NotAllowedError");
      }
      if (!origGetUserMedia) {
        throw new DOMException("No camera available", "NotFoundError");
      }
      return origGetUserMedia(constraints);
    };
  }
}

export function getMockInitialState() {
  return {
    supabase: mockSupabase,
    initialView: params.get("mockView"),
  };
}
