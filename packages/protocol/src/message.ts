/**
 * Internal Message Sender/Receiver
 *
 * For server internal gateway communication (gateway ↔ lobby)
 * Combines protobuf encoding and server frame encoding into single call
 */

import { createHeader, HEADER_SIZE, type Header, SystemMsgType } from './types';
import { decodeHeader } from './header';
import { encodeFrame, FrameDecoder } from './frame';
import { encodeProto, decodeProto } from './proto';
import { msgCmdToMessageName } from '@rangechow/game-protocol';

/**
 * Send a message internally (encode protobuf + frame header)
 *
 * @param msgType - Internal MsgType (e.g., MsgType.CLICK_COORDINATE_REQ)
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
  // 使用 proto.ts 的 encodeProto
  const body = encodeProto(messageName, payload as unknown as Record<string, unknown>);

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
    // 使用 proto.ts 的 decodeProto
    const payload = decodeProto<T>(messageName, body);

    return { header: decodedHeader, body, payload, messageName };
  } catch (err) {
    console.error(`[receiveInternal] Failed to decode frame: ${(err as Error).message}`);
    return null;
  }
}

// --- System message name mapping (server-internal only) ---
const systemMsgTypeToName: Record<number, string> = {
  [SystemMsgType.CLIENT_CONNECTED]: 'ClientConnected',
  [SystemMsgType.CLIENT_DISCONNECTED]: 'ClientDisconnected',
  [SystemMsgType.SERVICE_REGISTER_REQ]: 'ServiceRegisterRequest',
  [SystemMsgType.SERVICE_REGISTER_RESP]: 'ServiceRegisterResponse',
  [SystemMsgType.GET_RANDOM_VALUE_REQ]: 'GetRandomValueRequest',
  [SystemMsgType.GET_RANDOM_VALUE_RESP]: 'GetRandomValueResponse',
};

/**
 * Get message name from internal MsgType.
 * Uses game-shared msgCmdToMessageName for client-server messages,
 * and local systemMsgTypeToName for system messages.
 */
function getMessageNameFromMsgType(msgType: number): string | null {
  // Check system messages first
  const systemName = systemMsgTypeToName[msgType];
  if (systemName) return systemName;

  // Check client-server messages from game-shared
  const clientServerName = msgCmdToMessageName[msgType];
  if (clientServerName) return clientServerName;

  return null;
}
