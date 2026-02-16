#!/usr/bin/env npx ts-node
/**
 * 编译后处理脚本：为日志调用注入位置信息
 * 
 * 原理：
 * 1. 扫描 dist/ 目录下所有 .js 文件
 * 2. 查找 logger.debug/info/warn/error 调用
 * 3. 将 __LOGSITE__ 替换为实际的 "filename:line"
 * 
 * 示例转换：
 * 编译前: logger.debug(__LOGSITE__, "message")
 * 编译后: logger.debug("handler.js:15", "message")
 */

import * as fs from 'fs';
import * as path from 'path';

const DIST_DIR = path.resolve(__dirname, '..', 'dist');

// 匹配 logger 方法调用，支持链式调用和变量名
// 例如: logger.debug(__LOGSITE__, ...), this.logger.info(__LOGSITE__, ...)
const LOG_CALL_PATTERN = /(\.\s*(debug|info|warn|error)\s*\(\s*)__LOGSITE__\s*,/g;

interface FileInfo {
  file: string;
  relativePath: string;
  linesModified: number;
}

function processFile(filePath: string): number {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  let modified = false;
  let linesModified = 0;

  const result = lines.map((line, index) => {
    const lineNum = index + 1;
    const fileName = path.basename(filePath);
    
    // 替换 __LOGSITE__ 为实际位置
    const newLine = line.replace(LOG_CALL_PATTERN, (match, prefix, method) => {
      modified = true;
      linesModified++;
      return `${prefix}"${fileName}:${lineNum}",`;
    });
    
    return newLine;
  });

  if (modified) {
    fs.writeFileSync(filePath, result.join('\n'), 'utf-8');
  }

  return linesModified;
}

function walkDir(dir: string, callback: (file: string) => void): void {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    
    if (entry.isDirectory()) {
      walkDir(fullPath, callback);
    } else if (entry.isFile() && fullPath.endsWith('.js')) {
      callback(fullPath);
    }
  }
}

function main(): void {
  console.log('[inject-logsite] 开始注入日志位置信息...');
  console.log(`[inject-logsite] 扫描目录: ${DIST_DIR}`);

  if (!fs.existsSync(DIST_DIR)) {
    console.error(`[inject-logsite] 错误: dist 目录不存在，请先运行 tsc 编译`);
    process.exit(1);
  }

  const results: FileInfo[] = [];

  walkDir(DIST_DIR, (file) => {
    const linesModified = processFile(file);
    if (linesModified > 0) {
      results.push({
        file,
        relativePath: path.relative(DIST_DIR, file),
        linesModified
      });
    }
  });

  if (results.length === 0) {
    console.log('[inject-logsite] 未发现需要注入的日志调用');
    return;
  }

  console.log(`[inject-logsite] 已处理 ${results.length} 个文件:`);
  
  let totalInjections = 0;
  for (const info of results) {
    console.log(`  - ${info.relativePath}: ${info.linesModified} 处注入`);
    totalInjections += info.linesModified;
  }

  console.log(`[inject-logsite] 完成！共注入 ${totalInjections} 处日志位置`);
}

main();
