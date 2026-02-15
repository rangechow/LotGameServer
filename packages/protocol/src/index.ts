// Types and constants
export { Header, MsgType, MsgTypeValue, SystemMsgType, SystemMsgTypeValue, Flags, MAGIC, VERSION, HEADER_SIZE, MAX_BODY_SIZE, createHeader } from './types';

// Header encode/decode
export { encodeHeader, decodeHeader, HeaderError } from './header';

// Frame encode/decode
export { encodeFrame, FrameDecoder } from './frame';
export type { FrameCallback, FrameErrorCallback } from './frame';

// Protobuf
export { encodeProto, decodeProto, encodeEmpty } from './proto';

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
