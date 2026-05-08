# audio-forms

> Fill forms with voice. Powered by Gemini Live API.

[![npm version](https://img.shields.io/npm/v/audio-forms.svg)](https://www.npmjs.com/package/audio-forms)
[![npm downloads](https://img.shields.io/npm/dm/audio-forms.svg)](https://www.npmjs.com/package/audio-forms)
[![license](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](https://github.com/vaibhavgeek/audio-forms/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/vaibhavgeek/audio-forms.svg)](https://github.com/vaibhavgeek/audio-forms)

A React component that lets users fill out forms by speaking. Drop in `<AudioForm>` around your inputs, run the included server, and your forms fill themselves from voice.

---

## Why audio-forms?

Filling forms is tedious. On mobile, it's painful. For accessibility, it's a barrier. `audio-forms` turns any HTML form into a conversational voice experience — users just talk, and the AI fills in the fields.

- **One component** — wrap your inputs, get voice input
- **Secure** — API key stays on your server, never exposed to the browser
- **Accurate** — optional double-check mode confirms tricky values before filling
- **Smart** — adjustable thinking levels for complex or ambiguous inputs
- **Universal** — works with any React app, no framework lock-in
- **Real-time** — streams audio bidirectionally, fields fill as the user speaks

---

## Quick Start

### 1. Install

```bash
npm install audio-forms
```

### 2. Start the server

The server keeps your Gemini API key secure. It runs a WebSocket proxy between the browser and the Gemini Live API.

```ts
// server.ts
import { createAudioFormsServer } from 'audio-forms/server';

createAudioFormsServer({
  apiKey: process.env.GEMINI_API_KEY,
  port: 3001,
});
```

```bash
npx tsx server.ts
```

### 3. Add to your React app

```tsx
import { AudioForm } from 'audio-forms';

function ContactForm() {
  return (
    <AudioForm serverUrl="ws://localhost:3001">
      <input name="fullName" placeholder="Full Name" />
      <input name="email" placeholder="Email" type="email" />
      <input name="phone" placeholder="Phone" type="tel" />
    </AudioForm>
  );
}
```

Click the mic button. Speak. Watch the form fill itself.

---

## How It Works

```
Browser                    Your Server                 Gemini Live API
┌──────────┐    WebSocket    ┌──────────┐    WebSocket    ┌──────────┐
│ AudioForm│ ──────────────> │  Proxy   │ ──────────────> │  Gemini  │
│ (mic)    │ <────────────── │ (apiKey) │ <────────────── │  (voice) │
└──────────┘   audio/tools   └──────────┘   audio/tools   └──────────┘
```

1. User clicks mic — browser captures audio (16kHz PCM via AudioWorklet)
2. Audio streams to your server via WebSocket
3. Server proxies to Gemini Live API (API key injected here)
4. Model identifies field values using function calling
5. Fields update in real-time, model speaks back to the user

---

## API Reference

### `<AudioForm>` Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `serverUrl` | `string` | *required* | WebSocket URL of your audio-forms server |
| `model` | `string` | `"gemini-3.1-flash-live-preview"` | Gemini model to use |
| `doubleCheck` | `boolean` | `false` | Spell back and confirm values before filling |
| `thinkingLevel` | `"none" \| "low" \| "medium" \| "high"` | `"none"` | Model reasoning depth for accuracy |
| `onFieldUpdate` | `(field: string, value: string) => void` | — | Called when a field is filled |
| `onStatusChange` | `(status: AudioFormStatus) => void` | — | Status updates: `idle` → `connecting` → `listening` → `idle` |
| `onError` | `(error: Error) => void` | — | Called on errors |

### `createAudioFormsServer(config)`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | `string` | *required* | Your Gemini API key |
| `port` | `number` | `3001` | WebSocket server port |

---

## Accuracy Options

### `doubleCheck`

When enabled, the model:
- Spells back names letter-by-letter and asks "Is that correct?"
- Asks users to spell out email addresses
- Reads phone numbers back digit-by-digit
- Only fills the field after user confirmation

```tsx
<AudioForm serverUrl="ws://localhost:3001" doubleCheck={true}>
  <input name="name" placeholder="Name" />
  <input name="email" placeholder="Email" />
</AudioForm>
```

### `thinkingLevel`

Controls how much internal reasoning the model performs before responding:

| Level | Budget | Best for |
|-------|--------|----------|
| `"none"` | 0 | Simple forms, fastest response |
| `"low"` | 1024 tokens | Standard forms |
| `"medium"` | 4096 tokens | Forms with ambiguous fields |
| `"high"` | 16384 tokens | Complex forms requiring careful interpretation |

```tsx
<AudioForm serverUrl="ws://localhost:3001" thinkingLevel="medium">
  <input name="address" placeholder="Full Address" />
  <input name="dob" placeholder="Date of Birth" />
</AudioForm>
```

---

## Examples

### Basic

```tsx
<AudioForm serverUrl="ws://localhost:3001">
  <input name="name" placeholder="Name" />
  <input name="email" placeholder="Email" />
</AudioForm>
```

### Full-featured

```tsx
<AudioForm
  serverUrl="ws://localhost:3001"
  doubleCheck={true}
  thinkingLevel="medium"
  onFieldUpdate={(field, value) => console.log(`${field} = ${value}`)}
  onStatusChange={(status) => console.log('Status:', status)}
  onError={(err) => console.error(err)}
>
  <label>Full Name <input name="fullName" placeholder="Full Name" /></label>
  <label>Email <input name="email" placeholder="Email" type="email" /></label>
  <label>Phone <input name="phone" placeholder="Phone" type="tel" /></label>
  <label>Address <input name="address" placeholder="Street Address" /></label>
  <label>DOB <input name="dob" placeholder="Date of Birth" /></label>
  <label>Notes <textarea name="notes" placeholder="Any additional notes" /></label>
</AudioForm>
```

### With controlled state (e.g., React Hook Form, Formik)

```tsx
<AudioForm
  serverUrl="ws://localhost:3001"
  onFieldUpdate={(field, value) => {
    setValue(field, value); // react-hook-form
  }}
>
  <input name="name" placeholder="Name" {...register('name')} />
  <input name="email" placeholder="Email" {...register('email')} />
</AudioForm>
```

---

## Field Detection

The component scans its children for `<input>`, `<textarea>`, and `<select>` elements with a `name` attribute.

| Attribute | Used for |
|-----------|----------|
| `name` | Field identifier (what the model calls in function args) |
| `placeholder` | Human-readable label the model sees when asking for the field |
| `aria-label` | Fallback label if no placeholder |

Fields without a `name` attribute are ignored.

---

## Security

Your Gemini API key **never** reaches the browser:

- The `audio-forms/server` package creates a WebSocket proxy
- Browser connects to your proxy server only
- Proxy injects the API key when connecting upstream to Gemini
- Client code has zero knowledge of the API key

For production, deploy the proxy server behind HTTPS/WSS and restrict CORS origins.

---

## Use with LLMs

Want an AI coding assistant to integrate `audio-forms` into your project? Copy the contents of [`llms.txt`](./llms.txt) into your LLM's context window. It contains a complete integration guide optimized for AI consumption.

---

## Requirements

- **Node.js** 18+
- **React** 18+
- **Gemini API key** — get one at [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
- **HTTPS** in production (required for microphone access)

---

## Development

```bash
git clone https://github.com/vaibhavgeek/audio-forms
cd audio-forms
npm install
npm run build        # Build with tsup → dist/
npm run example      # Run demo at http://localhost:3000
```

---

## Contributing

Contributions are welcome. Please open an issue first to discuss what you'd like to change.

---

## License

[Apache 2.0](./LICENSE)
