/**
 * Internal Message Sender/Receiver
 *
 * For server internal gateway communication (gateway ↔ lobby)
 * Combines protobuf encoding and server frame encoding into single call
 */

import * as protobuf from 'protobufjs';
import * as path from 'path';
import { createHeader, HEADER_SIZE, type Header } from './types';
import { decodeHeader } from './header';
import { encodeFrame, FrameDecoder } from './frame';
import { getPackageName, getProtoPath } from './config';

// --- Proto root management ---

/** Game-specific proto root (client-server messages) */
let gameRoot: protobuf.Root | null = null;

/** Service-internal proto root (registration, heartbeat, etc.) */
let serviceRoot: protobuf.Root | null = null;

/** Package name for service-internal messages */
const SERVICE_INTERNAL_PACKAGE = 'service_internal';

function getGameRoot(): protobuf.Root {
  if (!gameRoot) {
    const protoPath = path.resolve(__dirname, getProtoPath('client-server'));
    gameRoot = protobuf.loadSync(protoPath);
  }
  return gameRoot;
}

function getServiceRoot(): protobuf.Root {
  if (!serviceRoot) {
    const protoPath = path.resolve(__dirname, '../proto/service-internal/messages.proto');
    serviceRoot = protobuf.loadSync(protoPath);
  }
  return serviceRoot;
}

/**
 * Resolve protobuf message type by name.
 * Service-internal messages (prefixed with SERVICE_INTERNAL_PACKAGE) use the
 * service-internal proto root; all others use the game-specific root.
 */
function getMessageType(messageName: string): protobuf.Type {
  const info = getMessageInfo(messageName);
  if (info) {
    return info.root.lookupType(`${info.packageName}.${info.shortName}`);
  }
  // Default: game-specific
  const packageName = getPackageName();
  return getGameRoot().lookupType(`${packageName}.${messageName}`);
}

/**
 * Metadata about a proto message, including which root and package it belongs to
 */
interface MessageInfo {
  root: protobuf.Root;
  packageName: string;
  shortName: string;
}

/**
 * Service-internal message names (without package prefix)
 */
const SERVICE_INTERNAL_MESSAGES = new Set([
  'ServiceRegisterRequest',
  'ServiceRegisterResponse',
]);

function getMessageInfo(messageName: string): MessageInfo | null {
  if (SERVICE_INTERNAL_MESSAGES.has(messageName)) {
    return {
      root: getServiceRoot(),
      packageName: SERVICE_INTERNAL_PACKAGE,
      shortName: messageName,
    };
  }
  return null;
}

/**
 * Send a message internally (encode protobuf + frame header)
 *
 * @param msgType - Internal MsgType (e.g., MsgType.CLICK_COORDINATE_REQUEST)
 * @param messageName - Protobuf message name
 * @param payload - Message data
 * @param logicId - Logic ID for the connection
 * @param sendFrameFn - Function to send the encoded frame
 * @returns Buffer containing the encoded frame
 */
export function sendInternal<T = Record<string, unknown>>(
  msgType: number,
  messageName: string,
  payload: T,
  logicId: bigint,
  sendFrameFn?: (header: Header, body: Buffer) => void
): Buffer {
  const MessageType = getMessageType(messageName);

  // Verify and serialize protobuf
  const errMsg = MessageType.verify(payload as any);
  if (errMsg) {
    throw new Error(`Proto encode error for ${messageName}: ${errMsg}`);
  }
  const message = MessageType.create(payload as any);
  const body = Buffer.from(MessageType.encode(message).finish());

  // Create header with server frame format
  const header = createHeader({
    msgType,
    bodyLen: body.length,
    logicId,
  });

  // Encode frame (header + body)
  const frame = encodeFrame(header, body);

  // Send if callback provided
  if (sendFrameFn) {
    sendFrameFn(header, body);
  }

  return frame;
}

/**
 * Receive a message internally (decode frame + protobuf)
 *
 * @param frame - Raw frame buffer
 * @param header - Decoded header (optional, if already decoded)
 * @returns Decoded payload or null
 */
export function receiveInternal<T = Record<string, unknown>>(
  frame: Buffer,
  header?: Header
): { header: Header; body: Buffer; payload: T; messageName: string } | null {
  try {
    let decodedHeader: Header | undefined = header;

    // Decode header if not provided
    if (!decodedHeader) {
      if (frame.length < HEADER_SIZE) {
        return null;
      }
      decodedHeader = decodeHeader(frame);
    }

    // Extract message name from msgType
    const messageName = getMessageNameFromMsgType(decodedHeader.msgType);
    if (!messageName) {
      return null;
    }

    // Decode body as protobuf
    const body = frame.slice(HEADER_SIZE, HEADER_SIZE + decodedHeader.bodyLen);
    const MessageType = getMessageType(messageName);
    const message = MessageType.decode(body);
    const payload = MessageType.toObject(message) as T;

    return { header: decodedHeader, body, payload, messageName };
  } catch (err) {
    console.error(`[receiveInternal] Failed to decode frame: ${(err as Error).message}`);
    return null;
  }
}

/**
 * Get message name from internal MsgType
 */
function getMessageNameFromMsgType(msgType: number): string | null {
  const { MsgType } = require('./types');
  // Map MsgType to message names
  const msgTypeToName: Record<number, string> = {
    [MsgType.TEXT_REQUEST]: 'TextRequest',
    [MsgType.TEXT_RESPONSE]: 'TextResponse',
    [MsgType.CLICK_COORDINATE_REQUEST]: 'ClickCoordinateRequest',
    [MsgType.CLICK_COORDINATE_RESPONSE]: 'ClickCoordinateResponse',
    [MsgType.CLIENT_CONNECTED]: 'ClientConnected',  // Empty
    [MsgType.CLIENT_DISCONNECTED]: 'ClientDisconnected',  // Empty
    [MsgType.SERVICE_REGISTER_REQ]: 'ServiceRegisterRequest',
    [MsgType.SERVICE_REGISTER_RESP]: 'ServiceRegisterResponse',
  };
  return msgTypeToName[msgType] || null;
}
