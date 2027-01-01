import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { Button } from "./Button";
import { IconSquare, IconVolume2 } from "./Icons";

/** Optional on-device read-aloud button using the browser's built-in speechSynthesis (no external API). */
export function SpeakButton({ text, lang = "en-IN" }: { text: string; lang?: string }) {
  const { t } = useI18n();
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!supported || !text.trim()) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 0.95;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utter);
  }

  return (
    <Button variant="secondary" onClick={toggle} aria-pressed={speaking} className="!min-h-11">
      {speaking ? <IconSquare size={16} /> : <IconVolume2 size={18} />}
      <span>{speaking ? t("result.stopListening") : t("result.listen")}</span>
    </Button>
  );
}
