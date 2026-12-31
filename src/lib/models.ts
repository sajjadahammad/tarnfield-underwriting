/** Providers a person can use with their own key. Safe to import in the browser. */
export const OWN_KEY_PROVIDERS = [
  { id: "anthropic", label: "Anthropic", model: "claude-opus-5-6", keys: "https://platform.claude.com/settings/keys" },
  { id: "openai", label: "OpenAI", model: "gpt-6-astra", keys: "https://platform.openai.com/api-keys" },
  { id: "google", label: "Google", model: "gemini-4-carbon", keys: "https://aistudio.google.com/apikey" },
  // A dated version, so audit records always name one exact model.
  { id: "mistral", label: "Mistral", model: "mistral-medium-2604", keys: "https://console.mistral.ai/api-keys" },
] as const;
export type OwnKeyProvider = (typeof OWN_KEY_PROVIDERS)[number]["id"];
export const providerInfo = (id: OwnKeyProvider) => OWN_KEY_PROVIDERS.find((p) => p.id === id)!;
/** What the browser may know about a saved key. */
export type OwnKeyView = { provider: OwnKeyProvider; model: string; ending: string };
