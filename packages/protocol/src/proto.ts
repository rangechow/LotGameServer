import * as protobuf from 'protobufjs';
import * as path from 'path';
import { getPackageName, getProtoPath } from './config';

/** Game-specific proto root (client-server messages) */
let gameRoot: protobuf.Root | null = null;

/** Service-internal proto root (registration, etc.) */
let serviceRoot: protobuf.Root | null = null;

/** Package name for service-internal messages */
const SERVICE_INTERNAL_PACKAGE = 'service_internal';

/**
 * Service-internal message names
 */
const SERVICE_INTERNAL_MESSAGES = new Set([
  'ServiceRegisterRequest',
  'ServiceRegisterResponse',
  'GetRandomValueRequest',
  'GetRandomValueResponse',
]);

/**
 * Get the game-specific protobuf root, loading proto file if needed
 */
function getGameRoot(): protobuf.Root {
  if (!gameRoot) {
    const protoPath = path.resolve(__dirname, getProtoPath('client-server'));
    gameRoot = protobuf.loadSync(protoPath);
  }
  return gameRoot;
}

/**
 * Get the service-internal protobuf root, loading proto file if needed
 */
function getServiceRoot(): protobuf.Root {
  if (!serviceRoot) {
    const protoPath = path.resolve(__dirname, '../proto/service-internal/messages.proto');
    serviceRoot = protobuf.loadSync(protoPath);
  }
  return serviceRoot;
}

/**
 * Resolve the protobuf Type for a given message name.
 * Routes to the correct proto root based on whether the message is
 * service-internal or game-specific.
 */
function resolveMessageType(messageName: string): protobuf.Type {
  if (SERVICE_INTERNAL_MESSAGES.has(messageName)) {
    return getServiceRoot().lookupType(`${SERVICE_INTERNAL_PACKAGE}.${messageName}`);
  }
  const packageName = getPackageName();
  return getGameRoot().lookupType(`${packageName}.${messageName}`);
}

/**
 * Encode an object to protobuf binary.
 * Automatically routes to the correct proto root based on message name.
 *
 * @param messageName - The name of the message type (without package prefix)
 * @param obj - The object to encode
 * @returns Buffer containing the encoded protobuf message
 */
export function encodeProto(messageName: string, obj: Record<string, unknown>): Buffer {
  const MessageType = resolveMessageType(messageName);
  const errMsg = MessageType.verify(obj);
  if (errMsg) {
    throw new Error(`Proto encode error for ${messageName}: ${errMsg}`);
  }
  const message = MessageType.create(obj);
  return Buffer.from(MessageType.encode(message).finish());
}

/**
 * Decode a protobuf binary buffer.
 * Automatically routes to the correct proto root based on message name.
 *
 * @param messageName - The name of the message type (without package prefix)
 * @param buf - The buffer to decode
 * @returns The decoded object
 */
export function decodeProto<T = Record<string, unknown>>(messageName: string, buf: Buffer): T {
  const MessageType = resolveMessageType(messageName);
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
