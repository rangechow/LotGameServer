import { TcpClient } from '../../network/src';
import { MessageRequester } from '../../protocol/src';
import type { Header } from '../../protocol/src';
import type { Logger } from '../../logger/src';

export interface InternalNodeConfig {
  nodeType: string;
  host: string;
  port: number;
}

interface InternalNode {
  config: InternalNodeConfig;
  client: TcpClient;
  requester: MessageRequester;
}

/**
 * Manages outgoing TCP connections to other internal service nodes.
 *
 * For each configured node, creates a TcpClient + MessageRequester pair.
 * Incoming response frames are dispatched to the requester by msgId matching.
 */
export class InternalNodeManager {
  private nodes = new Map<string, InternalNode>();
  private logger: Logger;

  /**
   * @param configs - List of internal nodes to connect to
   * @param logger - Logger instance
   * @param responseMsgTypes - Response msgTypes to register for requester dispatch.
   *   Any frame with these msgTypes will be forwarded to the requester.
   */
  constructor(configs: InternalNodeConfig[], logger: Logger, responseMsgTypes: number[] = []) {
    this.logger = logger;

    for (const config of configs) {
      const client = new TcpClient({
        host: config.host,
        port: config.port,
        logger,
      });

      // MessageRequester needs a SendFrameFn: (frame: Buffer) => void
      // This writes pre-encoded frames directly to the socket via writeRaw
      const sendFrame = (frame: Buffer): void => {
        client.writeRaw(frame);
      };

      const requester = new MessageRequester(sendFrame);

      // Register response handlers — forward to requester for msgId matching
      for (const msgType of responseMsgTypes) {
        client.register(msgType, (header: Header, payload: Buffer) => {
          const handled = requester.handleResponse(header, payload);
          if (!handled) {
            logger.warn(`No pending request for response from "${config.nodeType}": msgType=0x${msgType.toString(16)}, msgId=${header.msgId}`);
          }
        });
      }

      this.nodes.set(config.nodeType, { config, client, requester });
    }
  }

  connectAll(): void {
    const logger = this.logger;
    for (const [nodeType, node] of this.nodes) {
      logger.info(`Connecting to internal node "${nodeType}" at ${node.config.host}:${node.config.port}`);
      node.client.connect();
    }
  }

  getRequester(nodeType: string): MessageRequester {
    const node = this.nodes.get(nodeType);
    if (!node) {
      throw new Error(`No internal node configured for nodeType="${nodeType}"`);
    }
    return node.requester;
  }

  disconnectAll(): void {
    for (const node of this.nodes.values()) {
      node.requester.clear();
      node.client.disconnect();
    }
  }
}
