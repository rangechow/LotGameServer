import type { Header } from '../../../../packages/protocol/src/types';
import type { HandlerContext } from '../../../../packages/protocol/src/handler';
import {
  MsgType,
  fromBinary,
  create, toBinary,
  LoginRequestSchema,
  NotifyLoginSuccessSchema,
  createHeader,
} from '../../../../packages/protocol/src';
import { logger, clientManager, database } from '../systems/service-context';
import { Player } from '../models/player';

/**
 * Handler for LOGIN_REQ from client (via gateway).
 *
 * Flow:
 * 1. Decode LoginRequest to extract uid
 * 2. Load player by uid from database (or create new player)
 * 3. Set online state (logicId, gatewayNodeId)
 * 4. Save to database
 * 5. Send NOTIFY_LOGIN_SUCCESS to gateway (internal TCP)
 * 6. Reply LoginResponse to client
 */
export async function loginHandler(header: Header, payload: Buffer, ctx: HandlerContext): Promise<void> {
  const msg = fromBinary(LoginRequestSchema, payload);
  const uid = msg.uid;
  const logicId = header.logicId;
  const gatewayNodeId = header.srcId;

logger.info(__LOGSITE__, `Login request: logicId=${logicId}, uid=${uid}, gatewayNodeId=${gatewayNodeId}`);

  try {
    let player: Player;

    if (database) {
      // Try to load existing player by uid
      const existingPlayer = await Player.loadByUid(database, uid);
      if (existingPlayer) {
        // Update online state — logicId changes every session, so use saveAs()
        // to update the existing DB row (keyed by old logicId) with new logicId.
        player = Player.create({
          ...existingPlayer.data,
          logicId,
          gatewayNodeId,
        }, existingPlayer.version, database);
logger.info(__LOGSITE__, `Existing player loaded: uid=${uid}, logicId=${logicId}, oldLogicId=${existingPlayer.logicId}`);

        const saveResult = await player.saveAs(existingPlayer.logicId);
        if (!saveResult.success) {
logger.warn(__LOGSITE__, `CAS conflict saving player: uid=${uid}, logicId=${logicId}`);
          ctx.replyProto(MsgType.LOGIN_RESP, { ret: -1, serverTime: BigInt(Date.now()) });
          return;
        }
      } else {
        // Create new player
        player = Player.create({ logicId, gatewayNodeId, uid }, undefined, database);
logger.info(__LOGSITE__, `New player created: uid=${uid}, logicId=${logicId}`);

        const saveResult = await player.save();
        if (!saveResult.success) {
logger.warn(__LOGSITE__, `CAS conflict saving player: uid=${uid}, logicId=${logicId}`);
          ctx.replyProto(MsgType.LOGIN_RESP, { ret: -1, serverTime: BigInt(Date.now()) });
          return;
        }
      }
    } else {
      // No database, create in-memory player
      player = Player.create({ logicId, gatewayNodeId, uid });
    }

    // Register in client manager
    player.lastHeartbeatTime = Date.now();
    await clientManager.addClient(logicId, gatewayNodeId, player);

    // Send NOTIFY_LOGIN_SUCCESS to gateway (internal message via TCP)
    const notifyBody = Buffer.from(toBinary(NotifyLoginSuccessSchema, create(NotifyLoginSuccessSchema, {
      logicId,
      uid,
    })));
    const gatewayClient = clientManager.getGatewayClient(gatewayNodeId);
    if (gatewayClient) {
      gatewayClient.sendFrame(
        createHeader({
          msgType: MsgType.NOTIFY_LOGIN_SUCCESS,
          bodyLen: notifyBody.length,
          srcId: header.destId,
          destId: gatewayNodeId,
          logicId,
        }),
        notifyBody,
      );
    } else {
logger.warn(__LOGSITE__, `NOTIFY_LOGIN_SUCCESS: gateway client not found for nodeId=${gatewayNodeId}`);
    }

    // Reply LoginResponse to client
    ctx.replyProto(MsgType.LOGIN_RESP, {
      ret: 0,
      serverTime: BigInt(Date.now()),
      player: { uid },
    });

logger.info(__LOGSITE__, `Login success: logicId=${logicId}, uid=${uid}`);
  } catch (err) {
logger.error(__LOGSITE__, `Login failed: logicId=${logicId}, uid=${uid}, error=${err instanceof Error ? err.message : err}`);
    ctx.replyProto(MsgType.LOGIN_RESP, { ret: -1, serverTime: BigInt(Date.now()) });
  }
}
