// The composer's microphone (#284, as in the Claude app): the browser's own speech recognition (Web Speech API; Safari and Chrome have
// it) writes what the person says into the field, where they read it before sending. A browser without it shows no microphone.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionClass = new () => Recognition;

/** The browser's speech recognition, if it has one. */
function recognitionClass(): RecognitionClass | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const never = () => () => {};

type Listeners = { add: (text: string) => void; failed: (why: string) => void; ended: () => void };

/**
 * Starts listening: each finished phrase goes to `add`; `failed` is told why it stopped on an error (the browser's code, as
 * "not-allowed" when the microphone is refused, or "no-speech"), and `ended` when it stops. Throws when the browser won't start.
 */
function listen(make: RecognitionClass, on: Listeners): Recognition {
  const r = new make();
  r.lang = document.documentElement.lang || navigator.language;
  r.continuous = true;
  r.interimResults = false;
  r.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]!;
      if (res.isFinal && res[0].transcript.trim()) {
        on.add(res[0].transcript.trim());
      }
    }
  };
  r.onerror = e => on.failed(e.error);
  r.onend = on.ended;
  r.start();
  return r;
}

/** Whether the browser takes dictation; false on the server and while hydrating, so the HTML matches, and the browser shows it after. */
const useSupported = () =>
  useSyncExternalStore(
    never,
    () => recognitionClass() !== null,
    () => false,
  );

/** The phrases go to the newest `add`, without starting over when it changes. */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

/**
 * Dictation into the composer: whether the browser can, whether it listens, why it last stopped on an error, and the switch; each finished
 * phrase goes to `add`. The composer holds it, so it keeps listening while the field fills.
 */
export function useDictation(add: (text: string) => void) {
  const supported = useSupported();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<Recognition | null>(null);
  const addRef = useLatest(add);
  useEffect(() => () => current.current?.stop(), []);
  const stopped = useCallback(() => {
    current.current = null;
    setListening(false);
  }, []);
  const toggle = useCallback(() => {
    const make = recognitionClass();
    if (current.current || !make) {
      current.current?.stop();
      return;
    }
    setError(null);
    try {
      const on: Listeners = {
        add: text => addRef.current(text),
        failed: setError,
        ended: stopped,
      };
      current.current = listen(make, on);
      setListening(true);
    } catch (e) {
      stopped();
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [addRef, stopped]);
  return { supported, listening, error, toggle };
}
