# Fix: CLIENT_CONNECTED/DISCONNECTED broadcast to all peers

## Problem

When a client connects via WebSocket, the Gateway's `ClientConnection.broadcastClientEvent` sends `CLIENT_CONNECTED` to **all** registered backend service peers (`registry.getAllPeerIds()`). When multiple lobby instances are running (e.g. lobby-1 and lobby-2), both receive the event and both add the player to their local `ClientManager.players` map.

However, actual business messages are routed via consistent hashing on `logicId` in `UplinkRouter`, meaning only one lobby instance will ever handle requests for a given player. This causes:

1. Ghost player entries in the non-owning lobby instance
2. Duplicate database upserts
3. State inconsistency between lobby instances

## Solution

Change `ClientConnection.broadcastClientEvent` to use **consistent-hash-based routing** (same as `UplinkRouter`) instead of broadcasting to all peers. For each service type that has registered instances, use the consistent hash ring with `logicId.toString()` as the hash key to pick exactly one peer per service type to receive the lifecycle event.

This ensures that `CLIENT_CONNECTED` and `CLIENT_DISCONNECTED` are only delivered to the same instance that will handle the player's business messages.

## Affected Files

- `services/gateway/src/systems/client-connection.ts` - Change `broadcastClientEvent` to use consistent hashing per service type
