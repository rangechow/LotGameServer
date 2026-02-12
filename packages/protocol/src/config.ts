/**
 * Game Configuration for easy_server
 *
 * Server-side game configuration for proto registry
 */

/**
 * Default game ID for the server
 */
export const DEFAULT_GAME_ID = 'netdemo';

/**
 * Environment variable name for overriding game ID
 */
export const GAME_ID_ENV_VAR = 'GAME_ID';

/**
 * Get the current game ID
 * Priority:
 * 1. Environment variable GAME_ID
 * 2. DEFAULT_GAME_ID constant
 *
 * @returns The game ID to use
 */
export function getGameId(): string {
  // Check environment variable
  if (process.env[GAME_ID_ENV_VAR]) {
    return process.env[GAME_ID_ENV_VAR]!;
  }

  // Return default
  return DEFAULT_GAME_ID;
}

/**
 * Get the proto package name for the current game
 * Format: {game}msg
 *
 * @returns The package name (e.g., "netdemomsg")
 */
export function getPackageName(): string {
  return `${getGameId()}msg`;
}

/**
 * Get the proto path for the current game and category
 *
 * @param category - The category ('client-server' or 'internal')
 * @returns The proto path relative to the protocol package
 */
export function getProtoPath(category: 'client-server' | 'internal' = 'client-server'): string {
  const gameId = getGameId();
  const categoryPath = category === 'client-server' ? 'client-server' : 'internal';
  return `../proto/apps/${gameId}/${categoryPath}/messages.proto`;
}
