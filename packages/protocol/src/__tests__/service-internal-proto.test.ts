import { describe, it, expect } from 'vitest';
import { encodeProto, decodeProto, MsgType } from '../index';

describe('service-internal proto: ServiceRegisterRequest', () => {
  it('encodes and decodes ServiceRegisterRequest', () => {
    const original = {
      serviceType: 'lobby',
      serviceId: 'lobby-001',
      cmds: [0x0100, 0x0200, 0x0201],
    };

    const buf = encodeProto('ServiceRegisterRequest', original as unknown as Record<string, unknown>);
    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.length).toBeGreaterThan(0);

    const decoded = decodeProto<{ serviceType: string; serviceId: string; cmds: number[] }>(
      'ServiceRegisterRequest',
      buf,
    );

    expect(decoded.serviceType).toBe('lobby');
    expect(decoded.serviceId).toBe('lobby-001');
    expect(decoded.cmds).toEqual([0x0100, 0x0200, 0x0201]);
  });

  it('encodes empty cmds list', () => {
    const original = {
      serviceType: 'chat',
      serviceId: 'chat-001',
      cmds: [],
    };

    const buf = encodeProto('ServiceRegisterRequest', original as unknown as Record<string, unknown>);
    const decoded = decodeProto<{ serviceType: string; serviceId: string; cmds: number[] }>(
      'ServiceRegisterRequest',
      buf,
    );

    expect(decoded.serviceType).toBe('chat');
    expect(decoded.serviceId).toBe('chat-001');
    // protobufjs omits empty arrays by default; accept either undefined or []
    expect(decoded.cmds ?? []).toEqual([]);
  });
});

describe('service-internal proto: ServiceRegisterResponse', () => {
  it('encodes and decodes success response', () => {
    const original = {
      code: 0,
      message: 'OK',
    };

    const buf = encodeProto('ServiceRegisterResponse', original as unknown as Record<string, unknown>);
    expect(buf).toBeInstanceOf(Buffer);

    const decoded = decodeProto<{ code: number; message: string }>(
      'ServiceRegisterResponse',
      buf,
    );

    // protobufjs omits default values (0) by default
    expect(decoded.code ?? 0).toBe(0);
    expect(decoded.message).toBe('OK');
  });

  it('encodes and decodes error response', () => {
    const original = {
      code: 1,
      message: 'Service ID conflict: lobby-001 already registered',
    };

    const buf = encodeProto('ServiceRegisterResponse', original as unknown as Record<string, unknown>);
    const decoded = decodeProto<{ code: number; message: string }>(
      'ServiceRegisterResponse',
      buf,
    );

    expect(decoded.code).toBe(1);
    expect(decoded.message).toBe('Service ID conflict: lobby-001 already registered');
  });

  it('encodes and decodes cmd conflict error', () => {
    const original = {
      code: 2,
      message: 'Cmd 0x0100 already registered by serviceType=lobby',
    };

    const buf = encodeProto('ServiceRegisterResponse', original as unknown as Record<string, unknown>);
    const decoded = decodeProto<{ code: number; message: string }>(
      'ServiceRegisterResponse',
      buf,
    );

    expect(decoded.code).toBe(2);
    expect(decoded.message).toBe('Cmd 0x0100 already registered by serviceType=lobby');
  });
});

describe('MsgType constants for service registration', () => {
  it('SERVICE_REGISTER_REQ is 0x0020', () => {
    expect(MsgType.SERVICE_REGISTER_REQ).toBe(0x0020);
  });

  it('SERVICE_REGISTER_RESP is 0x0021', () => {
    expect(MsgType.SERVICE_REGISTER_RESP).toBe(0x0021);
  });
});
