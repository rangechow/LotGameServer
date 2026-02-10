export const MAX_PAYLOAD_SIZE = 16 * 1024 * 1024; // 16MB

export function encode(payload: string): Buffer {
  const body = Buffer.from(payload, 'utf-8');
  if (body.length > MAX_PAYLOAD_SIZE) {
    throw new Error(`Payload size ${body.length} exceeds max ${MAX_PAYLOAD_SIZE}`);
  }
  const header = Buffer.alloc(4);
  header.writeUInt32BE(body.length, 0);
  return Buffer.concat([header, body]);
}
