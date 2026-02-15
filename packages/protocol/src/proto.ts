import { create, toBinary, fromBinary, type DescMessage, type MessageShape } from '@bufbuild/protobuf';

// 导入生成的 Schema
import {
  TextRequestSchema,
  TextResponseSchema,
  ClickCoordinateRequestSchema,
  ClickCoordinateResponseSchema,
  MultiplyRequestSchema,
  MultiplyResponseSchema,
} from './proto/generated/apps/netdemo/client-server/messages_pb';

import {
  ServiceRegisterRequestSchema,
  ServiceRegisterResponseSchema,
  GetRandomValueRequestSchema,
  GetRandomValueResponseSchema,
} from './proto/generated/service-internal/messages_pb';

// messageName → Schema 映射表
const schemaMap: Record<string, DescMessage> = {
  'TextRequest': TextRequestSchema,
  'TextResponse': TextResponseSchema,
  'ClickCoordinateRequest': ClickCoordinateRequestSchema,
  'ClickCoordinateResponse': ClickCoordinateResponseSchema,
  'MultiplyRequest': MultiplyRequestSchema,
  'MultiplyResponse': MultiplyResponseSchema,
  'ServiceRegisterRequest': ServiceRegisterRequestSchema,
  'ServiceRegisterResponse': ServiceRegisterResponseSchema,
  'GetRandomValueRequest': GetRandomValueRequestSchema,
  'GetRandomValueResponse': GetRandomValueResponseSchema,
};

/**
 * Resolve the DescMessage schema for a given message name.
 */
export function resolveSchema(messageName: string): DescMessage {
  const schema = schemaMap[messageName];
  if (!schema) {
    throw new Error(`Unknown message type: ${messageName}`);
  }
  return schema;
}

/**
 * Encode an object to protobuf binary.
 * Automatically routes to the correct schema based on message name.
 *
 * @param messageName - The name of the message type (without package prefix)
 * @param obj - The object to encode
 * @returns Buffer containing the encoded protobuf message
 */
export function encodeProto(messageName: string, obj: Record<string, unknown>): Buffer {
  const schema = resolveSchema(messageName);
  const message = create(schema, obj as any);
  return Buffer.from(toBinary(schema, message));
}

/**
 * Decode a protobuf binary buffer.
 * Automatically routes to the correct schema based on message name.
 *
 * @param messageName - The name of the message type (without package prefix)
 * @param buf - The buffer to decode
 * @returns The decoded object
 */
export function decodeProto<T = Record<string, unknown>>(messageName: string, buf: Buffer): T {
  const schema = resolveSchema(messageName);
  const message = fromBinary(schema, buf);
  return message as unknown as T;
}

/**
 * Convenience: encode empty message (e.g., ClientEvent)
 */
export function encodeEmpty(messageName?: string): Buffer {
  if (messageName) {
    return encodeProto(messageName, {});
  }
  return Buffer.alloc(0);
}

/**
 * Get the current game ID (for debugging/logging)
 */
export function getCurrentGameId(): string {
  const { getGameId } = require('./config');
  return getGameId();
}
