import { useState } from "react";
import { MOCK_MARKER, type MockAssistScenario, type MockDataScenario, type MockScanScenario } from "./fixtures";
import { mockConfig, setMockSignedIn } from "./runtime";

export function MockControls({ onChange }: { onChange?: () => void }) {
  const [open, setOpen] = useState(false);
  const [scan, setScan] = useState<MockScanScenario>(mockConfig.scan);
  const [assist, setAssist] = useState<MockAssistScenario>(mockConfig.assist);
  const [data, setData] = useState<MockDataScenario>(mockConfig.data);
  const [camDenied, setCamDenied] = useState(mockConfig.cameraDenied);

  if (mockConfig.hideBar) return null;

  return (
    <div className="fixed bottom-3 right-3 z-50 text-sm">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 rounded-full border border-(--warn-line) bg-(--warn-bg) px-3 py-1.5 font-semibold text-(--warn) shadow-md cursor-pointer"
          aria-label="Open developer mock controls"
        >
          DEV MOCK
        </button>
      ) : (
        <div
          className="w-72 space-y-2 rounded-xl border border-(--warn-line) bg-(--panel) p-3 shadow-lg"
          data-mock={MOCK_MARKER}
        >
          <div className="flex items-center justify-between">
            <strong className="text-(--warn)">DEV MOCK</strong>
            <button type="button" className="link min-h-8" onClick={() => setOpen(false)}>
              Hide
            </button>
          </div>
          <label className="block">
            Scan
            <select
              className="field"
              value={scan}
              onChange={(e) => {
                const v = e.target.value as MockScanScenario;
                mockConfig.scan = v;
                setScan(v);
              }}
            >
              <option value="warning_signs">Warning signs</option>
              <option value="no_warning_signs_found">No warning signs found</option>
              <option value="could_not_check">Could not check</option>
              <option value="slow">Slow (8s, cancellable)</option>
              <option value="busy">Checker busy (503)</option>
              <option value="unreadable">Unreadable (422)</option>
              <option value="failed">Network error</option>
            </select>
          </label>
          <label className="block">
            AI helper
            <select
              className="field"
              value={assist}
              onChange={(e) => {
                const v = e.target.value as MockAssistScenario;
                mockConfig.assist = v;
                setAssist(v);
              }}
            >
              <option value="answer">Answer</option>
              <option value="urgent">Urgent medical (112)</option>
              <option value="rejected">Rejected fallback</option>
              <option value="busy">Busy (503)</option>
            </select>
          </label>
          <label className="block">
            Alert data
            <select
              className="field"
              value={data}
              onChange={(e) => {
                const v = e.target.value as MockDataScenario;
                mockConfig.data = v;
                setData(v);
                onChange?.();
              }}
            >
              <option value="loaded">Loaded</option>
              <option value="empty">Empty</option>
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={camDenied}
              onChange={(e) => {
                mockConfig.cameraDenied = e.target.checked;
                setCamDenied(e.target.checked);
              }}
            />
            <span>Block camera permission</span>
          </label>
          <div className="flex gap-3 pt-1">
            <button type="button" className="link" onClick={() => setMockSignedIn(true)}>
              Sign in
            </button>
            <button type="button" className="link" onClick={() => setMockSignedIn(false)}>
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
