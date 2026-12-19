export interface ChatRequest {
  session_id?: string;
  message: string;
  source: "web_component" | "api";
}

export interface ChatResponse {
  session_id: string;
  response: string;
  timestamp: string;
}

export interface Message {
  id: string;
  session_id: string;
  timestamp: string;
  role: "user" | "assistant";
  content: string;
  ip_address: string | null;
  source: string;
  created_at: string;
}

export interface GuardrailEvent {
  id: string;
  timestamp: string;
  kind: "input_blocked" | "input_flagged" | "output_filtered";
  rule: string;
  detail: string | null;
  content: string | null;
  session_id: string | null;
  ip_address: string | null;
  source: string | null;
}

export interface Session {
  id: string;
  api_key_hash: string | null;
  ip_address: string | null;
  source: string;
  created_at: string;
  last_active_at: string | null;
}
