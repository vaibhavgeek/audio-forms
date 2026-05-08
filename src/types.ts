export interface AudioFormField {
  name: string;
  label?: string;
  type?: string;
}

export type ThinkingLevel = 'none' | 'low' | 'medium' | 'high';

export interface AudioFormProps {
  serverUrl: string;
  model?: string;
  doubleCheck?: boolean;
  thinkingLevel?: ThinkingLevel;
  children: React.ReactNode;
  onFieldUpdate?: (fieldName: string, value: string) => void;
  onStatusChange?: (status: AudioFormStatus) => void;
  onError?: (error: Error) => void;
}

export type AudioFormStatus = 'idle' | 'connecting' | 'listening' | 'processing' | 'error';

export interface GeminiConfig {
  setup: {
    model: string;
    generationConfig: {
      responseModalities: string[];
    };
    systemInstruction?: {
      parts: Array<{ text: string }>;
    };
    tools?: Array<{
      functionDeclarations: Array<{
        name: string;
        description: string;
        parameters: Record<string, unknown>;
      }>;
    }>;
  };
}

export interface GeminiToolCall {
  functionCalls: Array<{
    id: string;
    name: string;
    args: Record<string, string>;
  }>;
}

export interface ServerConfig {
  apiKey: string;
  port?: number;
  cors?: string[];
}
