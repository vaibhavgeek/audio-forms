import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'http';
import type { ServerConfig } from '../types';

const GEMINI_WS_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export function createAudioFormsServer(config: ServerConfig) {
  const { apiKey, port = 3001 } = config;

  const wss = new WebSocketServer({ port });

  wss.on('connection', (clientWs: WebSocket, _req: IncomingMessage) => {
    console.log('[audio-forms] Client connected');
    const geminiUrl = `${GEMINI_WS_URL}?key=${apiKey}`;
    const geminiWs = new WebSocket(geminiUrl);

    let geminiReady = false;
    const buffered: string[] = [];

    geminiWs.on('open', () => {
      console.log('[audio-forms] Connected to Gemini Live API');
      geminiReady = true;
      for (const msg of buffered) {
        geminiWs.send(msg);
      }
      buffered.length = 0;
    });

    geminiWs.on('message', (data) => {
      const msg = data.toString();
      try {
        const parsed = JSON.parse(msg);
        if (parsed.toolCall) {
          console.log('[audio-forms] ← Tool call:', JSON.stringify(parsed.toolCall, null, 2));
        } else if (parsed.serverContent?.modelTurn?.parts) {
          const parts = parsed.serverContent.modelTurn.parts;
          const hasAudio = parts.some((p: any) => p.inlineData?.mimeType?.startsWith('audio/'));
          const hasText = parts.some((p: any) => p.text);
          if (hasText) {
            const text = parts.filter((p: any) => p.text).map((p: any) => p.text).join('');
            console.log('[audio-forms] ← Model text:', text);
          }
          if (hasAudio) {
            console.log('[audio-forms] ← Model audio chunk');
          }
        } else if (parsed.setupComplete) {
          console.log('[audio-forms] ← Setup complete');
        } else {
          console.log('[audio-forms] ← Message:', msg.slice(0, 200));
        }
      } catch {
        console.log('[audio-forms] ← Raw message:', msg.slice(0, 200));
      }
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(msg);
      }
    });

    geminiWs.on('error', (err) => {
      console.error('[audio-forms] Gemini WebSocket error:', err.message);
      clientWs.close(1011, 'Upstream error');
    });

    geminiWs.on('close', (code, reason) => {
      console.log(`[audio-forms] Gemini connection closed: ${code} ${reason.toString()}`);
      clientWs.close();
    });

    clientWs.on('message', (data) => {
      const msg = data.toString();
      try {
        const parsed = JSON.parse(msg);
        if (parsed.setup) {
          console.log('[audio-forms] → Setup:', JSON.stringify(parsed.setup.model));
        } else if (parsed.realtimeInput) {
          // Don't log every audio chunk, too noisy
        } else if (parsed.toolResponse) {
          console.log('[audio-forms] → Tool response:', JSON.stringify(parsed.toolResponse));
        } else {
          console.log('[audio-forms] → Client message:', msg.slice(0, 200));
        }
      } catch {
        console.log('[audio-forms] → Raw client message:', msg.slice(0, 100));
      }
      if (geminiReady) {
        geminiWs.send(msg);
      } else {
        buffered.push(msg);
      }
    });

    clientWs.on('close', (code, reason) => {
      console.log(`[audio-forms] Client disconnected: ${code} ${reason.toString()}`);
      geminiWs.close();
    });

    clientWs.on('error', (err) => {
      console.error('[audio-forms] Client WebSocket error:', err.message);
      geminiWs.close();
    });
  });

  console.log(`[audio-forms] Server running on ws://localhost:${port}`);

  return wss;
}
