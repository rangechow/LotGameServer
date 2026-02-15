import type { Header } from '../../protocol/src/types';
import type { HandlerContext } from '../../protocol/src/handler';
import { isClientServer } from '@rangechow/game-protocol';

export interface HandlerDef {
  cmd: number;
  handler: (header: Header, payload: Buffer, ctx: HandlerContext) => Promise<void> | void;
}

/**
 * Extract client commands from handler definitions.
 * For each request cmd, also includes the corresponding response cmd (cmd + 1).
 * This ensures the gateway can route both requests TO the service and responses FROM the service.
 */
export function extractClientCmds(handlers: HandlerDef[]): number[] {
  const cmds: number[] = [];
  const seen = new Set<number>();
  
  for (const h of handlers) {
    if (isClientServer(h.cmd)) {
      // Add request cmd
      if (!seen.has(h.cmd)) {
        cmds.push(h.cmd);
        seen.add(h.cmd);
      }
      // Add corresponding response cmd (req + 1)
      const respCmd = h.cmd + 1;
      if (!seen.has(respCmd)) {
        cmds.push(respCmd);
        seen.add(respCmd);
      }
    }
  }
  return cmds;
}
