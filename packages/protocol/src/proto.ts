import * as protobuf from 'protobufjs';
import * as path from 'path';

let root: protobuf.Root | null = null;

function getRoot(): protobuf.Root {
  if (!root) {
    root = protobuf.loadSync(path.resolve(__dirname, '..', 'proto', 'messages.proto'));
  }
  return root;
}

export function encodeProto(messageName: string, obj: Record<string, unknown>): Buffer {
  const MessageType = getRoot().lookupType(`easymsg.${messageName}`);
  const errMsg = MessageType.verify(obj);
  if (errMsg) {
    throw new Error(`Proto encode error for ${messageName}: ${errMsg}`);
  }
  const message = MessageType.create(obj);
  return Buffer.from(MessageType.encode(message).finish());
}

export function decodeProto<T = Record<string, unknown>>(messageName: string, buf: Buffer): T {
  const MessageType = getRoot().lookupType(`easymsg.${messageName}`);
  const message = MessageType.decode(buf);
  return MessageType.toObject(message) as T;
}

// Convenience: encode empty message (e.g., ClientEvent)
export function encodeEmpty(): Buffer {
  return Buffer.alloc(0);
}
