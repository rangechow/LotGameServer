import { TcpClient } from '../../network/src';
import {
  MsgType, createHeader,
  create, toBinary, fromBinary,
  ServiceRegisterRequestSchema, ServiceRegisterResponseSchema,
} from '../../protocol/src';
import type { Logger } from '../../logger/src';

export interface GatewayManagerConfig {
  nodeId: number;
  serviceType: string;
  serviceId: string;
  gateways: Array<{ host: string; port: number }>;
}

/**
 * Manages TCP connections to all gateway nodes.
 *
 * Responsibilities:
 * - Creates and owns TcpClient instances (one per configured gateway address)
 * - Sends SERVICE_REGISTER_REQ on connect (including reconnect)
 * - Handles SERVICE_REGISTER_RESP to maintain the gatewayNodeId -> TcpClient mapping
 * - Cleans up gateway mapping on disconnect
 */
export class GatewayManager {
  private readonly config: GatewayManagerConfig;
  private readonly logger: Logger;

  /** All TcpClient instances (one per configured gateway address). */
  private readonly gatewayClients: TcpClient[] = [];

  /** gatewayNodeId -> TcpClient (established after successful registration). */
  private readonly gatewayNodeMap = new Map<number, TcpClient>();

  /**
   * Commands this service handles (declared in SERVICE_REGISTER_REQ so the
   * gateway can register downlink handlers for responses).
   * Both request cmds (routed TO this service) and response cmds (sent BY
   * this service back through the gateway) must be declared.
   */
  private readonly handledCmds: number[];

  constructor(config: GatewayManagerConfig, logger: Logger, handledCmds: number[] = []) {
    this.config = config;
    this.logger = logger;
    this.handledCmds = handledCmds;
  }

  /**
   * Creates TcpClient instances for each configured gateway address.
   * Sets up onConnect (sends SERVICE_REGISTER_REQ) and onDisconnect
   * (cleans gateway mapping) callbacks on each client.
   *
   * Does NOT connect — call connectAll() after setup is complete.
   */
  createClients(): void {
    for (const gw of this.config.gateways) {
      const client = new TcpClient({
        host: gw.host,
        port: gw.port,
        logger: this.logger,
      });

      // Auto-register on connect (also handles reconnect)
      client.onConnect(() => {
        const logger = this.logger;
        logger.info(`Connected to Gateway ${gw.host}:${gw.port}, sending registration`);
        const regMessage = create(ServiceRegisterRequestSchema, {
          serviceType: this.config.serviceType,
          serviceId: this.config.serviceId,
          cmds: this.handledCmds,
        });
        const body = Buffer.from(toBinary(ServiceRegisterRequestSchema, regMessage));
        const header = createHeader({
          msgType: MsgType.SERVICE_REGISTER_REQ,
          bodyLen: body.length,
          srcId: this.config.nodeId,
        });
        client.sendFrame(header, body);
      });

      // Clean up gateway mapping on disconnect
      client.onDisconnect(() => {
        const logger = this.logger;
        logger.warn(`Disconnected from Gateway ${gw.host}:${gw.port}`);
        // Remove this client from gatewayNodeMap (find by value)
        for (const [nodeId, c] of this.gatewayNodeMap) {
          if (c === client) {
            this.gatewayNodeMap.delete(nodeId);
            logger.info(`Removed Gateway nodeId=${nodeId} from connection map`);
            break;
          }
        }
      });

      this.gatewayClients.push(client);
    }
  }

  /**
   * Registers the SERVICE_REGISTER_RESP handler on each client.
   * Must be called after createClients() and before connectAll().
   */
  registerSystemHandlers(): void {
    for (const client of this.gatewayClients) {
      client.register(MsgType.SERVICE_REGISTER_RESP, (header, payload) => {
        const logger = this.logger;
        const resp = fromBinary(ServiceRegisterResponseSchema, payload);
        if (resp.code === 0) {
          const gatewayNodeId = header.srcId;
          this.gatewayNodeMap.set(gatewayNodeId, client);
          logger.info(`Registered with Gateway nodeId=${gatewayNodeId}`);
        } else {
          logger.error(`Registration failed: code=${resp.code}, message=${resp.message}`);
          client.disconnect(); // Will auto-reconnect and retry
        }
      });
    }
  }

  /** Returns the TcpClient associated with the given gateway nodeId, if any. */
  getGatewayClient(nodeId: number): TcpClient | undefined {
    return this.gatewayNodeMap.get(nodeId);
  }

  /** Returns all TcpClient instances (for handler registration). */
  getClients(): TcpClient[] {
    return this.gatewayClients;
  }

  /** Connects all clients to their respective gateways. */
  connectAll(): void {
    for (const client of this.gatewayClients) {
      client.connect();
    }
  }

  /** Disconnects all clients and clears all mappings. */
  disconnectAll(): void {
    for (const client of this.gatewayClients) {
      client.disconnect();
    }
    this.gatewayNodeMap.clear();
  }
}
