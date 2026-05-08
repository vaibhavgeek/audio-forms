import React, { useCallback, useRef, useState } from 'react';
import { AudioCapture } from './audio-capture';
import { AudioPlayback } from './audio-playback';
import { WebSocketClient } from './websocket';
import type { AudioFormField, AudioFormProps, AudioFormStatus } from './types';

export function AudioForm({
  serverUrl,
  model = 'gemini-3.1-flash-live-preview',
  doubleCheck = false,
  thinkingLevel = 'none',
  children,
  onFieldUpdate,
  onStatusChange,
  onError,
}: AudioFormProps) {
  const [status, setStatus] = useState<AudioFormStatus>('idle');
  const formRef = useRef<HTMLFormElement>(null);
  const captureRef = useRef<AudioCapture | null>(null);
  const playbackRef = useRef<AudioPlayback | null>(null);
  const wsRef = useRef<WebSocketClient | null>(null);

  const updateStatus = useCallback((s: AudioFormStatus) => {
    setStatus(s);
    onStatusChange?.(s);
  }, [onStatusChange]);

  const getFields = useCallback((): AudioFormField[] => {
    if (!formRef.current) return [];
    const inputs = formRef.current.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input[name], textarea[name], select[name]'
    );
    return Array.from(inputs).map((el) => ({
      name: el.getAttribute('name')!,
      label: el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.getAttribute('name')!,
      type: el.getAttribute('type') || 'text',
    }));
  }, []);

  const handleFieldUpdate = useCallback((fieldName: string, value: string) => {
    if (!formRef.current) return;
    const input = formRef.current.querySelector<HTMLInputElement>(`[name="${fieldName}"]`);
    if (input) {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, 'value'
      )?.set;
      nativeInputValueSetter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    onFieldUpdate?.(fieldName, value);
  }, [onFieldUpdate]);

  const start = useCallback(async () => {
    try {
      updateStatus('connecting');

      const fields = getFields();
      if (fields.length === 0) {
        throw new Error('No form fields found. Add inputs with name attributes inside <AudioForm>.');
      }

      const playback = new AudioPlayback();
      playback.start();
      playbackRef.current = playback;

      const ws = new WebSocketClient({
        serverUrl,
        model,
        fields,
        doubleCheck,
        thinkingLevel,
        onToolCall: handleFieldUpdate,
        onAudio: (base64) => playback.play(base64),
        onError: (err) => {
          onError?.(err);
          updateStatus('error');
        },
      });
      ws.connect();
      wsRef.current = ws;

      const capture = new AudioCapture();
      await capture.start((base64) => ws.sendAudio(base64));
      captureRef.current = capture;

      updateStatus('listening');
    } catch (err) {
      onError?.(err as Error);
      updateStatus('error');
    }
  }, [serverUrl, model, getFields, handleFieldUpdate, updateStatus, onError]);

  const stop = useCallback(() => {
    captureRef.current?.stop();
    captureRef.current = null;
    playbackRef.current?.stop();
    playbackRef.current = null;
    wsRef.current?.disconnect();
    wsRef.current = null;
    updateStatus('idle');
  }, [updateStatus]);

  const toggle = useCallback(() => {
    if (status === 'listening' || status === 'processing') {
      stop();
    } else {
      start();
    }
  }, [status, start, stop]);

  return (
    <form ref={formRef} style={{ position: 'relative' }} onSubmit={(e) => e.preventDefault()}>
      {children}
      <button
        type="button"
        onClick={toggle}
        aria-label={status === 'listening' ? 'Stop recording' : 'Start recording'}
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          border: 'none',
          background: status === 'listening' ? '#ef4444' : '#3b82f6',
          color: 'white',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          transition: 'background 0.2s',
          fontSize: '24px',
        }}
      >
        {status === 'listening' ? '⏹' : '🎤'}
      </button>
    </form>
  );
}
