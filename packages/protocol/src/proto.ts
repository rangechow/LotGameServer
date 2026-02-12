import * as protobuf from 'protobufjs';
import * as path from 'path';
import { getPackageName, getProtoPath } from './config';

let root: protobuf.Root | null = null;

/**
 * Get the protobuf root, loading proto file if needed
 * Uses game configuration to determine the correct proto path
 */
function getRoot(): protobuf.Root {
  if (!root) {
    const protoPath = path.resolve(__dirname, getProtoPath('client-server'));
    root = protobuf.loadSync(protoPath);
  }
  return root;
}

/**
 * Encode an object to protobuf binary using the current game's package name
 *
 * @param messageName - The name of the message type (without package prefix)
 * @param obj - The object to encode
 * @returns Buffer containing the encoded protobuf message
 */
export function encodeProto(messageName: string, obj: Record<string, unknown>): Buffer {
  const packageName = getPackageName();
  const MessageType = getRoot().lookupType(`${packageName}.${messageName}`);
  const errMsg = MessageType.verify(obj);
  if (errMsg) {
    throw new Error(`Proto encode error for ${messageName}: ${errMsg}`);
  }
  const message = MessageType.create(obj);
  return Buffer.from(MessageType.encode(message).finish());
}

/**
 * Decode a protobuf binary buffer using the current game's package name
 *
 * @param messageName - The name of the message type (without package prefix)
 * @param buf - The buffer to decode
 * @returns The decoded object
 */
export function decodeProto<T = Record<string, unknown>>(messageName: string, buf: Buffer): T {
  const packageName = getPackageName();
  const MessageType = getRoot().lookupType(`${packageName}.${messageName}`);
  const message = MessageType.decode(buf);
  return MessageType.toObject(message) as T;
}

/**
 * Convenience: encode empty message (e.g., ClientEvent)
 */
export function encodeEmpty(): Buffer {
  return Buffer.alloc(0);
}

/**
 * Get the current game ID (for debugging/logging)
 */
export function getCurrentGameId(): string {
  const { getGameId } = require('./config');
  return getGameId();
}
