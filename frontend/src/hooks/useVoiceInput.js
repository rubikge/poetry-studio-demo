import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || "");
      const idx = dataUrl.indexOf(",");
      resolve(idx >= 0 ? dataUrl.slice(idx + 1) : "");
    };
    reader.onerror = () => reject(new Error("Failed to read audio clip"));
    reader.readAsDataURL(blob);
  });
}

export function useVoiceInput({
  lang = "en-US",
  mode = "chat",
  autoStopSilenceMs = 0,
  messages = {},
  onLiveUpdate,
  onFinalTranscript,
}) {
  const [isListening, setIsListening] = useState(false);
  const [isFormatting, setIsFormatting] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState("");

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const transcribeInFlightRef = useRef(false);
  const latestTextRef = useRef("");
  const finalizedRef = useRef(false);
  const silenceTimerRef = useRef(null);

  const onLiveUpdateRef = useRef(onLiveUpdate);
  const onFinalTranscriptRef = useRef(onFinalTranscript);

  useEffect(() => {
    onLiveUpdateRef.current = onLiveUpdate;
  }, [onLiveUpdate]);

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const SpeechRecognitionCtor =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const hasMediaRecorder =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";

  const supported = Boolean(SpeechRecognitionCtor || hasMediaRecorder);

  const finalizeText = useCallback(
    async (rawText) => {
      if (finalizedRef.current) return;
      finalizedRef.current = true;
      const clean = String(rawText || "").trim();
      setInterimText("");
      if (!clean) {
        onFinalTranscriptRef.current?.("");
        return;
      }

      if (mode === "stanza") {
        setIsFormatting(true);
        try {
          const res = await api.formatStanza({ text: clean, lang });
          onFinalTranscriptRef.current?.((res?.text || clean).trim());
        } catch {
          onFinalTranscriptRef.current?.(clean);
        } finally {
          setIsFormatting(false);
        }
      } else {
        onFinalTranscriptRef.current?.(clean);
      }
    },
    [lang, mode]
  );

  const stopMediaRecorder = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // ignore already stopped recorder
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearSilenceTimer();
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        rec.stop();
      } catch {
        // ignore already stopped instance
      }
      setIsListening(false);
      finalizeText(latestTextRef.current);
      return;
    }

    if (mediaRecorderRef.current) {
      setIsListening(false);
      stopMediaRecorder();
      return;
    }

    setIsListening(false);
  }, [clearSilenceTimer, finalizeText, stopMediaRecorder]);

  const startGeminiRecorderFallback = useCallback(async () => {
    if (!hasMediaRecorder) {
      setVoiceError(messages.unsupported || "Voice input is supported in Chrome, Safari, or Edge.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });

      recorder.ondataavailable = async (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
        if (
          recorder.state === "recording" &&
          !transcribeInFlightRef.current &&
          audioChunksRef.current.length > 0
        ) {
          transcribeInFlightRef.current = true;
          try {
            const clip = new Blob(audioChunksRef.current, { type: mimeType });
            const base64 = await blobToBase64(clip);
            const res = await api.transcribeAudio({
              audio_base64: base64,
              mime_type: mimeType,
              lang,
              mode: "chat",
            });
            const text = (res?.text || "").trim();
            if (text) {
              latestTextRef.current = text;
              setInterimText("");
              onLiveUpdateRef.current?.({ committed: text, interim: "" });
            }
          } catch {
            // keep recording silently; final pass will transcribe
          } finally {
            transcribeInFlightRef.current = false;
          }
        }
      };

      recorder.onstop = async () => {
        setIsListening(false);
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        if (audioChunksRef.current.length === 0) {
          finalizeText(latestTextRef.current);
          return;
        }
        setIsFormatting(true);
        try {
          const fullBlob = new Blob(audioChunksRef.current, { type: mimeType });
          const base64 = await blobToBase64(fullBlob);
          const res = await api.transcribeAudio({
            audio_base64: base64,
            mime_type: mimeType,
            lang,
            mode,
          });
          const text = (res?.text || latestTextRef.current || "").trim();
          finalizedRef.current = true;
          setInterimText("");
          onFinalTranscriptRef.current?.(text);
        } catch (err) {
          setVoiceError(err?.message || messages.transcribeFail || "Failed to transcribe audio.");
          finalizeText(latestTextRef.current);
        } finally {
          setIsFormatting(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(3500);
      setIsListening(true);
    } catch (err) {
      setVoiceError(err?.message || messages.micAccess || "Could not access microphone.");
      setIsListening(false);
    }
  }, [finalizeText, hasMediaRecorder, lang, messages, mode]);

  const toggle = useCallback(() => {
    setVoiceError("");
    if (isListening) {
      stop();
      return;
    }

    finalizedRef.current = false;
    latestTextRef.current = "";
    setInterimText("");

    if (!SpeechRecognitionCtor) {
      startGeminiRecorderFallback();
      return;
    }

    try {
      const rec = new SpeechRecognitionCtor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = true;

      rec.onresult = (event) => {
        let committed = "";
        let interim = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const chunk = result[0]?.transcript || "";
          if (result.isFinal) {
            committed += `${chunk} `;
          } else {
            interim += chunk;
          }
        }
        const cleanCommitted = committed.replace(/\s+/g, " ").trim();
        const cleanInterim = interim.trim();
        latestTextRef.current = [cleanCommitted, cleanInterim]
          .filter(Boolean)
          .join(" ")
          .trim();
        setInterimText(cleanInterim);
        onLiveUpdateRef.current?.({
          committed: cleanCommitted,
          interim: cleanInterim,
        });

        if (autoStopSilenceMs > 0 && latestTextRef.current) {
          clearSilenceTimer();
          silenceTimerRef.current = setTimeout(() => {
            stop();
          }, autoStopSilenceMs);
        }
      };

      rec.onerror = (event) => {
        if (event.error === "aborted") return;
        clearSilenceTimer();
        if (event.error === "not-allowed" || event.error === "audio-capture") {
          setVoiceError(messages.denied || "Microphone access was denied.");
          setIsListening(false);
          recognitionRef.current = null;
          return;
        }
        if (event.error === "service-not-allowed" || event.error === "network") {
          recognitionRef.current = null;
          setIsListening(false);
          startGeminiRecorderFallback();
          return;
        }
        setVoiceError(`${messages.micError || "Microphone error"}: ${event.error}`);
        setIsListening(false);
      };

      rec.onend = () => {
        clearSilenceTimer();
        setIsListening(false);
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
          finalizeText(latestTextRef.current);
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      startGeminiRecorderFallback();
    }
  }, [
    SpeechRecognitionCtor,
    autoStopSilenceMs,
    clearSilenceTimer,
    finalizeText,
    isListening,
    lang,
    messages,
    startGeminiRecorderFallback,
    stop,
  ]);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopMediaRecorder();
    };
  }, [clearSilenceTimer, stopMediaRecorder]);

  return {
    supported,
    isListening,
    isFormatting,
    interimText,
    lang,
    voiceError,
    toggle,
    stop,
  };
}
