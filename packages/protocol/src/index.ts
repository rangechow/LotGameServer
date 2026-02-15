// Types and constants
export { Header, MsgType, MsgTypeValue, SystemMsgType, SystemMsgTypeValue, Flags, MAGIC, VERSION, HEADER_SIZE, MAX_BODY_SIZE, createHeader } from './types';

// Header encode/decode
export { encodeHeader, decodeHeader, HeaderError } from './header';

// Frame encode/decode
export { encodeFrame, FrameDecoder } from './frame';
export type { FrameCallback, FrameErrorCallback } from './frame';

// Protobuf
export { encodeProto, decodeProto, encodeEmpty, resolveSchema } from './proto';

// Internal message send/receive
export { sendInternal, receiveInternal } from './message';

// Handler
export { createHandlerContext } from './handler';
export type { HandlerContext, MessageHandler, SendFrameFn } from './handler';

// Dispatcher
export { MessageDispatcher } from './dispatcher';

// Requester
export { MessageRequester } from './requester';

// WS frame codec (client <-> gateway)
export { WS_MAGIC, WS_VERSION, WS_HEADER_SIZE, WsMsgCmd, MsgKind, encodeWsFrame, decodeWsFrame } from './ws-codec';
export type { WsFrame, WsMsgCmdValue } from './ws-codec';

// Re-export protobuf-es generated schemas and types
export {
  TextRequestSchema, TextResponseSchema,
  ClickCoordinateRequestSchema, ClickCoordinateResponseSchema,
  MultiplyRequestSchema, MultiplyResponseSchema,
} from './proto/generated/apps/netdemo/client-server/messages_pb';

export type {
  TextRequest, TextResponse,
  ClickCoordinateRequest, ClickCoordinateResponse,
  MultiplyRequest, MultiplyResponse,
} from './proto/generated/apps/netdemo/client-server/messages_pb';

export {
  ServiceRegisterRequestSchema, ServiceRegisterResponseSchema,
  GetRandomValueRequestSchema, GetRandomValueResponseSchema,
} from './proto/generated/service-internal/messages_pb';

export type {
  ServiceRegisterRequest, ServiceRegisterResponse,
  GetRandomValueRequest, GetRandomValueResponse,
} from './proto/generated/service-internal/messages_pb';

export { create, toBinary, fromBinary } from '@bufbuild/protobuf';
