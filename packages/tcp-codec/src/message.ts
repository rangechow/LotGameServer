export type MessageType = 'request' | 'response' | 'push' | 'system';

export interface ServiceMessage {
  connId: string;
  type: MessageType;
  data: string;
}

export function serialize(msg: ServiceMessage): string {
  return JSON.stringify(msg);
}

export function deserialize(payload: string): ServiceMessage | null {
  try {
    const obj = JSON.parse(payload);
    if (
      typeof obj.connId === 'string' &&
      typeof obj.type === 'string' &&
      typeof obj.data === 'string'
    ) {
      return obj as ServiceMessage;
    }
    console.warn('[tcp-codec] Invalid message structure:', payload);
    return null;
  } catch {
    console.warn('[tcp-codec] Invalid JSON payload:', payload);
    return null;
  }
}
