import WebSocket from 'ws';
import { loadConfig, z } from '../packages/config/src';
import protobuf from 'protobufjs';
import path from 'path';
import { WS_MAGIC, WS_VERSION, WS_HEADER_SIZE } from '@rangechow/game-protocol';

const configSchema = z.object({
  gateway: z.object({
    wsPort: z.number(),
  }),
});

const config = loadConfig(configSchema);
const url = `ws://127.0.0.1:${config.gateway.wsPort}`;

console.log(`[test] Connecting to ${url}...`);

const ws = new WebSocket(url);
const TIMEOUT = 10000;

// Load protobuf schema - resolve absolute path
const protoPath = path.resolve(__dirname, '../packages/protocol/proto/apps/netdemo/client-server/messages.proto');
const protoRoot = protobuf.loadSync(protoPath);
const TextRequest = protoRoot.lookupType('netdemomsg.TextRequest');
const TextResponse = protoRoot.lookupType('netdemomsg.TextResponse');

const timer = setTimeout(() => {
  console.error('[test] FAIL: Timeout waiting for response after 10s');
  ws.close();
  process.exit(1);
}, TIMEOUT);

ws.on('open', () => {
  console.log('[test] ✓ WebSocket connected');
  
  console.log('[test] Sending TextRequest with text="hello"...');
  const payload = TextRequest.encode({ text: 'hello' }).finish();
  const msgCmd = 0x01100004;  // TEXT_REQ
  const msgId = 1;
  const flag = 0x00;
  const bodyLen = payload.length;
  
  const totalLen = WS_HEADER_SIZE + bodyLen;
  const buf = Buffer.alloc(totalLen);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  view.setUint16(0, WS_MAGIC);           // little-endian
  view.setUint8(2, WS_VERSION);
  view.setUint8(3, flag);
  view.setUint32(4, msgCmd);             // little-endian (default)
  view.setUint32(8, msgId);              // little-endian (default)
  view.setUint32(12, bodyLen);           // little-endian (default)
  buf.set(payload, WS_HEADER_SIZE);
  
  console.log(`[test] Frame details:`);
  console.log(`[test]   - Magic: 0x${buf.readUInt16LE(0).toString(16)}`);
  console.log(`[test]   - Version: ${buf.readUInt8(2)}`);
  console.log(`[test]   - Flag: ${buf.readUInt8(3)}`);
  console.log(`[test]   - MsgCmd: 0x${buf.readUInt32LE(4).toString(16)} (${buf.readUInt32LE(4)})`);
  console.log(`[test]   - MsgId: ${buf.readUInt32LE(8)}`);
  console.log(`[test]   - BodyLen: ${buf.readUInt32LE(12)}`);
  console.log(`[test]   - Payload length: ${payload.length}`);
  
  ws.send(buf, { binary: true }, (err) => {
    if (err) {
      console.error(`[test] ✗ Send error: ${err.message}`);
    } else {
      console.log('[test] ✓ Message sent successfully');
    }
  });
});

ws.on('message', (raw: Buffer | string) => {
  console.log(`[test] Received ${Buffer.isBuffer(raw) ? raw.length : raw.length} bytes`);
  const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  console.log(`[test] Hex: ${data.toString('hex')}`);
  
  if (data.length < WS_HEADER_SIZE) {
    console.error('[test] ✗ Response too short');
    ws.close();
    process.exit(1);
  }
  
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const magic = view.getUint16(0);
  
  console.log(`[test]   - Magic: 0x${magic.toString(16)}`);
  console.log(`[test]   - Version: ${view.getUint8(2)}`);
  console.log(`[test]   - Flag: ${view.getUint8(3)}`);
  console.log(`[test]   - MsgCmd: 0x${view.getUint32(4).toString(16)}`);
  console.log(`[test]   - MsgId: ${view.getUint32(8)}`);
  console.log(`[test]   - BodyLen: ${view.getUint32(12)}`);
  
  if (magic !== WS_MAGIC) {
    console.error('[test] ✗ Invalid WS magic');
    ws.close();
    process.exit(1);
  }
  
  const msgCmd = view.getUint32(4);
  const bodyLen = view.getUint32(12);
  const payload = data.slice(WS_HEADER_SIZE, WS_HEADER_SIZE + bodyLen);
  
  console.log(`[test] Payload: ${payload.toString('hex')}`);
  
  if (msgCmd === 0x01100005) { // TEXT_RESP
    try {
      const response = TextResponse.decode(payload);
      const responseObj = response.toJSON();
      console.log(`[test] ✓ Decoded TextResponse: "${responseObj.text}"`);
      
      if (responseObj.text === 'world') {
        console.log('[test] ======================================================');
        console.log('[test] TEST PASSED!');
        console.log('[test] Text message routing: hello → world ✓');
        console.log('[test] ======================================================');
        clearTimeout(timer);
        ws.close();
        process.exit(0);
      } else {
        console.error(`[test] ✗ Expected "world", got "${responseObj.text}"`);
        ws.close();
        process.exit(1);
      }
    } catch (err) {
      console.error(`[test] ✗ Failed to decode response: ${err}`);
      ws.close();
      process.exit(1);
    }
  } else {
    console.error(`[test] ✗ Unexpected message type: 0x${msgCmd.toString(16)}`);
    ws.close();
    process.exit(1);
  }
});

ws.on('error', (err) => {
  clearTimeout(timer);
  console.error(`[test] ✗ Connection error: ${err.message}`);
  console.error(`[test] Error: ${err.stack}`);
  process.exit(1);
});

ws.on('close', (code, reason) => {
  clearTimeout(timer);
  if (code !== 1000) {
    console.error(`[test] ✗ Connection closed with code ${code}: ${reason}`);
  }
});
