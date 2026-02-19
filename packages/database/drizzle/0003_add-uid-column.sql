ALTER TABLE "players" ADD COLUMN "uid" bigint;--> statement-breakpoint
CREATE UNIQUE INDEX "players_uid_idx" ON "players" USING btree ("uid");
