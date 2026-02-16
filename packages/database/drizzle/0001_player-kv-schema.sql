-- 改造 players 表为 KV 模式：id(bigint PK) + data(bytea)
-- 旧表结构：id(serial PK), logic_id(bigint), gateway_node_id(int), created_at, updated_at
-- 注意：此操作会删除旧表中的所有数据

DROP TABLE IF EXISTS "players";
--> statement-breakpoint
CREATE TABLE "players" (
	"id" bigint PRIMARY KEY NOT NULL,
	"data" bytea NOT NULL
);