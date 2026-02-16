CREATE TABLE "players" (
	"id" serial PRIMARY KEY NOT NULL,
	"logic_id" bigint NOT NULL,
	"gateway_node_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "players_logic_id_unique" UNIQUE("logic_id")
);
