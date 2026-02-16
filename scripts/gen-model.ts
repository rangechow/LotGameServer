#!/usr/bin/env ts-node
/**
 * 模型类生成器
 *
 * 根据 proto message 自动生成包装 protobuf 数据的 TypeScript Model 类。
 *
 * 用法:
 *   npx ts-node scripts/gen-model.ts <protoFile> <messageName> <outputPath>
 *
 * 示例:
 *   npx ts-node scripts/gen-model.ts proto/models/player.proto PlayerData services/lobby/src/models/player.ts
 *
 * 生成的类包含:
 *   - data: protobuf 持久化数据对象
 *   - 各字段的便捷 getter
 *   - static create() 工厂方法
 *   - static fromBytes() 反序列化
 *   - toBytes() 序列化
 */

import * as fs from 'fs';
import * as path from 'path';

// ---- proto 解析 ----

interface ProtoField {
  /** proto 字段类型 (int64, int32, string, etc.) */
  protoType: string;
  /** proto 中的原始字段名 (snake_case) */
  protoName: string;
  /** TypeScript 驼峰字段名 */
  tsName: string;
  /** TypeScript 类型 */
  tsType: string;
  /** 字段编号 */
  number: number;
  /** 注释 */
  comment?: string;
}

interface ProtoMessage {
  /** message 名称 (如 PlayerData) */
  name: string;
  /** package 名称 (如 models) */
  packageName: string;
  /** proto 文件相对路径 */
  protoFile: string;
  /** 字段列表 */
  fields: ProtoField[];
}

/** proto 类型 -> TypeScript 类型 映射 */
const PROTO_TYPE_MAP: Record<string, string> = {
  'double': 'number',
  'float': 'number',
  'int32': 'number',
  'int64': 'bigint',
  'uint32': 'number',
  'uint64': 'bigint',
  'sint32': 'number',
  'sint64': 'bigint',
  'fixed32': 'number',
  'fixed64': 'bigint',
  'sfixed32': 'number',
  'sfixed64': 'bigint',
  'bool': 'boolean',
  'string': 'string',
  'bytes': 'Uint8Array',
};

/** snake_case -> camelCase */
function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

/** 从 message 名称生成类名（去掉 Data 后缀，如 PlayerData -> Player） */
function messageToClassName(messageName: string): string {
  return messageName.replace(/Data$/, '');
}

/** 解析 .proto 文件，提取指定 message 的信息 */
function parseProto(protoFilePath: string, messageName: string): ProtoMessage {
  const content = fs.readFileSync(protoFilePath, 'utf-8');
  const lines = content.split('\n');

  // 提取 package
  const packageMatch = content.match(/^package\s+(\w+)\s*;/m);
  const packageName = packageMatch ? packageMatch[1] : '';

  // 提取 message 块
  const messageRegex = new RegExp(`message\\s+${messageName}\\s*\\{([^}]*)\\}`, 's');
  const messageMatch = content.match(messageRegex);
  if (!messageMatch) {
    throw new Error(`在 ${protoFilePath} 中未找到 message ${messageName}`);
  }

  const messageBody = messageMatch[1];
  const fieldLines = messageBody.split('\n');
  const fields: ProtoField[] = [];
  let lastComment = '';

  for (const line of fieldLines) {
    const trimmed = line.trim();

    // 收集注释
    if (trimmed.startsWith('//')) {
      lastComment = trimmed.replace(/^\/\/\s*/, '');
      continue;
    }

    // 解析字段: type name = number;
    const fieldMatch = trimmed.match(/^(\w+)\s+(\w+)\s*=\s*(\d+)\s*;/);
    if (fieldMatch) {
      const [, protoType, protoName, fieldNumber] = fieldMatch;
      const tsName = snakeToCamel(protoName);
      const tsType = PROTO_TYPE_MAP[protoType] || protoType;

      fields.push({
        protoType,
        protoName,
        tsName,
        tsType,
        number: parseInt(fieldNumber, 10),
        comment: lastComment || undefined,
      });
      lastComment = '';
    }
  }

  // proto 文件相对路径（相对于 proto/ 目录）
  const protoDir = path.resolve(__dirname, '..', 'proto');
  const protoFile = path.relative(protoDir, path.resolve(protoFilePath));

  return { name: messageName, packageName, protoFile, fields };
}

// ---- 代码生成 ----

function generateModel(msg: ProtoMessage, outputPath: string): string {
  const className = messageToClassName(msg.name);
  const schemaName = `${msg.name}Schema`;

  // 计算 proto generated 文件的相对导入路径
  const outputDir = path.dirname(path.resolve(outputPath));
  const generatedDir = path.resolve(__dirname, '..', 'packages/database/src/proto/generated');
  const protoRelImport = path
    .relative(outputDir, path.join(generatedDir, path.dirname(msg.protoFile), path.basename(msg.protoFile, '.proto') + '_pb'))
    .replace(/\\/g, '/');

  // 生成 getter 代码
  const getters = msg.fields
    .map((f) => {
      const comment = f.comment ? `  /** ${f.comment} */\n` : '';
      return `${comment}  get ${f.tsName}(): ${f.tsType} { return this.data.${f.tsName}; }`;
    })
    .join('\n');

  // 找到主键字段（默认第一个 bigint 字段，或者第一个字段）
  const pkField = msg.fields.find((f) => f.tsType === 'bigint') || msg.fields[0];
  const pkType = pkField ? pkField.tsType : 'bigint';
  const pkName = pkField ? pkField.tsName : 'id';

  return `import { create, toBinary, fromBinary, type MessageInitShape } from '@bufbuild/protobuf';
import { ${schemaName}, type ${msg.name} } from '${protoRelImport}';

/**
 * ${className} 类 — 包装 protobuf 生成的 ${msg.name}
 *
 * - \`data\`: protobuf 持久化数据对象，序列化后存入数据库
 * - 类本身可持有不需要持久化的临时字段（如 lastHeartbeat 等）
 * - 新增 proto 字段后只需改 .proto 并重新生成，此类无需修改序列化逻辑
 */
export class ${className} {
  /** protobuf 持久化数据 */
  readonly data: ${msg.name};

  // ---- 便捷访问器：直接透传 protobuf 字段 ----
${getters}

  // ---- 临时字段（不会被持久化到数据库） ----
  // 在此添加运行时状态，如：lastHeartbeat?: number;

  private constructor(data: ${msg.name}) {
    this.data = data;
  }

  // ---- 工厂方法 ----

  /** 从初始化参数创建 ${className} 实例 */
  static create(init: MessageInitShape<typeof ${schemaName}>): ${className} {
    return new ${className}(create(${schemaName}, init));
  }

  /** 从 protobuf 二进制数据反序列化创建 ${className} 实例 */
  static fromBytes(buf: Uint8Array): ${className} {
    return new ${className}(fromBinary(${schemaName}, buf));
  }

  // ---- 序列化 ----

  /** 将持久化数据序列化为 protobuf bytes（用于存入数据库） */
  toBytes(): Buffer {
    return Buffer.from(toBinary(${schemaName}, this.data));
  }

  // ---- 业务方法 ----
  // 在此添加业务方法
}
`;
}

// ---- 主流程 ----

function main(): void {
  const args = process.argv.slice(2);

  if (args.length < 3) {
    console.log(`
模型类生成器 - 根据 proto message 生成 TypeScript Model 类

用法:
  npx ts-node scripts/gen-model.ts <protoFile> <messageName> <outputPath>

参数:
  protoFile     .proto 文件路径（相对于项目根目录）
  messageName   proto message 名称（如 PlayerData）
  outputPath    输出 .ts 文件路径（相对于项目根目录）

示例:
  npx ts-node scripts/gen-model.ts proto/models/player.proto PlayerData services/lobby/src/models/player.ts

生成规则:
  - 类名 = message 名称去掉 Data 后缀（PlayerData -> Player）
  - 自动生成各字段的 getter
  - 自动生成 create() / fromBytes() / toBytes() 方法
  - 临时字段和业务方法标注了占位注释，按需填写
`);
    process.exit(1);
  }

  const [protoFile, messageName, outputPath] = args;
  const rootDir = path.resolve(__dirname, '..');

  const absoluteProto = path.resolve(rootDir, protoFile);
  const absoluteOutput = path.resolve(rootDir, outputPath);

  // 解析 proto
  console.log(`📖 解析 ${protoFile} 中的 ${messageName}...`);
  const msg = parseProto(absoluteProto, messageName);
  console.log(`   找到 ${msg.fields.length} 个字段: ${msg.fields.map((f) => f.tsName).join(', ')}`);

  // 检查输出文件是否已存在
  if (fs.existsSync(absoluteOutput)) {
    console.log(`⚠️  输出文件 ${outputPath} 已存在，将被覆盖`);
  }

  // 生成代码
  const code = generateModel(msg, absoluteOutput);

  // 写入文件
  const outputDir = path.dirname(absoluteOutput);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  fs.writeFileSync(absoluteOutput, code, 'utf-8');

  console.log(`✅ 已生成 ${outputPath}`);
  console.log(`   类名: ${messageToClassName(messageName)}`);
  console.log(`   字段: ${msg.fields.map((f) => `${f.tsName}: ${f.tsType}`).join(', ')}`);
}

main();
