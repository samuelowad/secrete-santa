CREATE TABLE "auth_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"ip" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "invite_code" text DEFAULT substr(md5(random()::text), 1, 10) NOT NULL;--> statement-breakpoint
CREATE INDEX "auth_requests_email" ON "auth_requests" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "auth_requests_ip" ON "auth_requests" USING btree ("ip","created_at");