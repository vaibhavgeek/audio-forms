import type { AudioFormField, GeminiConfig, GeminiToolCall, ThinkingLevel } from './types';

export interface WebSocketClientOptions {
  serverUrl: string;
  model: string;
  fields: AudioFormField[];
  doubleCheck?: boolean;
  thinkingLevel?: ThinkingLevel;
  onToolCall: (fieldName: string, value: string) => void;
  onAudio: (base64Pcm: string) => void;
  onError: (error: Error) => void;
}

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private options: WebSocketClientOptions;

  constructor(options: WebSocketClientOptions) {
    this.options = options;
  }

  connect(): void {
    this.ws = new WebSocket(this.options.serverUrl);
    this.ws.onopen = () => this.sendSetup();
    this.ws.onmessage = (event) => this.handleMessage(event);
    this.ws.onerror = () => this.options.onError(new Error('WebSocket connection failed'));
    this.ws.onclose = () => { this.ws = null; };
  }

  sendAudio(base64Pcm: string): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({
      realtimeInput: {
        audio: {
          mimeType: 'audio/pcm;rate=16000',
          data: base64Pcm,
        },
      },
    }));
  }

  disconnect(): void {
    this.ws?.close();
    this.ws = null;
  }

  private sendSetup(): void {
    const fieldList = this.options.fields
      .map((f) => `${f.name}${f.label ? ` (${f.label})` : ''}`)
      .join(', ');

    let systemText = `You are a friendly form-filling assistant. Your job is to help the user fill out a form by asking them for each field value conversationally. The form has these fields: ${fieldList}. Ask for one field at a time. Be concise and natural. Move to the next field after filling one.`;

    if (this.options.doubleCheck) {
      systemText += `

IMPORTANT RULES FOR ACCURACY:
- For names: After hearing a name, spell it back letter by letter and ask "Is that correct?" before calling update_form_field. If the user corrects you, use their correction.
- For email addresses: Ask the user to spell it out letter by letter, including saying "at" for @ and "dot" for periods. Repeat it back before confirming.
- For phone numbers: Read the number back digit by digit before confirming.
- For any field where you're unsure of the spelling, ask the user to spell it out.
- Only call update_form_field AFTER the user confirms the value is correct.`;
    }

    const generationConfig: Record<string, unknown> = {
      responseModalities: ['AUDIO'],
    };

    const thinkingLevel = this.options.thinkingLevel || 'none';
    if (thinkingLevel !== 'none') {
      const budgetMap = { low: 1024, medium: 4096, high: 16384 };
      generationConfig.thinkingConfig = {
        thinkingBudget: budgetMap[thinkingLevel],
      };
    }

    const config: GeminiConfig = {
      setup: {
        model: `models/${this.options.model}`,
        generationConfig: generationConfig as GeminiConfig['setup']['generationConfig'],
        systemInstruction: {
          parts: [{ text: systemText }],
        },
        tools: [{
          functionDeclarations: [{
            name: 'update_form_field',
            description: 'Update a form field with the value provided by the user',
            parameters: {
              type: 'object',
              properties: {
                fieldName: {
                  type: 'string',
                  description: `The name of the form field. Must be one of: ${this.options.fields.map((f) => f.name).join(', ')}`,
                },
                value: {
                  type: 'string',
                  description: 'The value to set for this field',
                },
              },
              required: ['fieldName', 'value'],
            },
          }],
        }],
      },
    };

    this.ws?.send(JSON.stringify(config));
  }

  private handleMessage(event: MessageEvent): void {
    try {
      const data = JSON.parse(event.data as string);

      if (data.toolCall) {
        const toolCall = data.toolCall as GeminiToolCall;
        for (const call of toolCall.functionCalls) {
          if (call.name === 'update_form_field') {
            this.options.onToolCall(call.args.fieldName, call.args.value);
            this.sendToolResponse(call.id, call.args.fieldName, call.args.value);
          }
        }
      }

      if (data.serverContent?.modelTurn?.parts) {
        for (const part of data.serverContent.modelTurn.parts) {
          if (part.inlineData?.mimeType?.startsWith('audio/')) {
            this.options.onAudio(part.inlineData.data);
          }
        }
      }
    } catch {
      // ignore non-JSON or malformed messages
    }
  }

  private sendToolResponse(id: string, fieldName: string, value: string): void {
    this.ws?.send(JSON.stringify({
      toolResponse: {
        functionResponses: [{
          id,
          name: 'update_form_field',
          response: { success: true, fieldName, value },
        }],
      },
    }));
  }
}
