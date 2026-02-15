/**
 * cmd → Schema 自动注册表
 *
 * 通过命名约定自动建立 cmd (number) 到 protobuf-es DescMessage 的映射，
 * 消除 handler 中手动 import Schema 进行 encode/decode 的样板代码。
 */
import type { DescMessage } from '@bufbuild/protobuf';
import { msgCmdToMessageName, msgSchemaMap } from '@rangechow/game-protocol';
import { MsgType } from './types';

// 导入所有 protobuf-es 生成的 Schema 模块
import * as clientServerSchemas from './proto/generated/apps/netdemo/client-server/messages_pb';
import * as serviceInternalSchemas from './proto/generated/service-internal/messages_pb';

// ─── cmd → DescMessage 注册表 ───────────────────────────────────
const cmdSchemaRegistry = new Map<number, DescMessage>();

// ─── 命名约定转换：MsgType key → protobuf message name ─────────
const SUFFIX_MAP: [RegExp, string][] = [
  [/_REQ$/, 'Request'],
  [/_RESP$/, 'Response'],
  [/_NOTIFICATION$/, 'Notification'],
  [/_EVENT$/, 'Event'],
];

/**
 * 将 MsgType 的 UPPER_SNAKE key 转换为 PascalCase 的 protobuf message 名称。
 *
 * 例如：
 * - `MULTIPLY_REQ`          → `MultiplyRequest`
 * - `GET_RANDOM_VALUE_RESP` → `GetRandomValueResponse`
 * - `SERVICE_REGISTER_REQ`  → `ServiceRegisterRequest`
 *
 * 如果 key 不以已知后缀结尾，返回 null（表示该 cmd 没有对应的 protobuf message）。
 */
export function cmdKeyToMessageName(key: string): string | null {
  let basePart: string | null = null;
  let messageSuffix: string | null = null;

  for (const [pattern, suffix] of SUFFIX_MAP) {
    if (pattern.test(key)) {
      basePart = key.replace(pattern, '');
      messageSuffix = suffix;
      break;
    }
  }

  if (basePart === null || messageSuffix === null) {
    return null;
  }

  // UPPER_SNAKE → PascalCase: 按 `_` 分割，每段首字母大写其余小写
  const pascal = basePart
    .split('_')
    .map(segment => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join('');

  return pascal + messageSuffix;
}

// ─── 聚合所有本地 Schema 模块到一个 messageName → DescMessage 查找表 ──
const localSchemaLookup: Record<string, DescMessage> = {};

function collectSchemas(mod: Record<string, unknown>): void {
  for (const [exportName, exportValue] of Object.entries(mod)) {
    // Schema 导出命名约定：XxxSchema，且值具有 DescMessage 的特征（有 name 和 fields 属性）
    if (exportName.endsWith('Schema') && exportValue && typeof exportValue === 'object' && 'name' in exportValue) {
      const messageName = exportName.replace(/Schema$/, '');
      localSchemaLookup[messageName] = exportValue as DescMessage;
    }
  }
}

collectSchemas(clientServerSchemas as unknown as Record<string, unknown>);
collectSchemas(serviceInternalSchemas as unknown as Record<string, unknown>);

// ─── 步骤 1：从 game-shared 的 msgCmdToMessageName + msgSchemaMap 注册客户端-服务端消息 ──
for (const [cmdStr, messageName] of Object.entries(msgCmdToMessageName)) {
  const cmd = Number(cmdStr);
  const schema = msgSchemaMap[messageName];
  if (schema) {
    cmdSchemaRegistry.set(cmd, schema);
  }
}

// ─── 步骤 2：遍历 MsgType 的所有 key，通过命名约定从本地 Schema 模块查找并注册 ──
for (const [key, cmd] of Object.entries(MsgType)) {
  // 已注册的跳过（步骤 1 已处理）
  if (cmdSchemaRegistry.has(cmd)) {
    continue;
  }

  const messageName = cmdKeyToMessageName(key);
  if (!messageName) {
    // 没有后缀匹配（如 HEARTBEAT、CLIENT_CONNECTED），跳过
    continue;
  }

  // 优先从本地 Schema 模块查找
  const schema = localSchemaLookup[messageName] ?? msgSchemaMap[messageName];
  if (schema) {
    cmdSchemaRegistry.set(cmd, schema);
  }
}

// ─── 导出 API ───────────────────────────────────────────────────

/**
 * 根据 cmd 获取对应的 protobuf DescMessage Schema。
 * 如果该 cmd 没有注册 Schema，抛出错误。
 */
export function getSchemaByCmd(cmd: number): DescMessage {
  const schema = cmdSchemaRegistry.get(cmd);
  if (!schema) {
    throw new Error(`No schema registered for cmd=0x${cmd.toString(16).padStart(8, '0')}`);
  }
  return schema;
}

/**
 * 检查某个 cmd 是否有对应的 protobuf Schema。
 */
export function hasCmdSchema(cmd: number): boolean {
  return cmdSchemaRegistry.has(cmd);
}
