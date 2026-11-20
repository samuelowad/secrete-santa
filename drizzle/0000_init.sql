CREATE TYPE "public"."alcohol" AS ENUM('yes', 'no');--> statement-breakpoint
CREATE TYPE "public"."clip_status" AS ENUM('uploaded', 'processing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."drink" AS ENUM('coffee', 'tea', 'neither');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('male', 'female', 'unspecified');--> statement-breakpoint
CREATE TYPE "public"."rsvp" AS ENUM('pending', 'yes', 'no');--> statement-breakpoint
CREATE TYPE "public"."taste" AS ENUM('sweet', 'savoury', 'both');--> statement-breakpoint
CREATE TYPE "public"."vibe" AS ENUM('cosy', 'practical', 'surprise');--> statement-breakpoint
CREATE TABLE "assignments" (
	"event_id" uuid NOT NULL,
	"giver_id" uuid NOT NULL,
	"receiver_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignments_event_id_giver_id_pk" PRIMARY KEY("event_id","giver_id"),
	CONSTRAINT "assignments_one_santa_each" UNIQUE("event_id","receiver_id"),
	CONSTRAINT "assignments_not_self" CHECK ("assignments"."giver_id" <> "assignments"."receiver_id")
);
--> statement-breakpoint
CREATE TABLE "clips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"participant_id" uuid NOT NULL,
	"day" date NOT NULL,
	"object_key" text NOT NULL,
	"original_key" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"status" "clip_status" DEFAULT 'uploaded' NOT NULL,
	"error" text,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "clips_one_per_day" UNIQUE("participant_id","day")
);
--> statement-breakpoint
CREATE TABLE "event_plan_items" (
	"event_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"time" text,
	"label" text NOT NULL,
	CONSTRAINT "event_plan_items_event_id_position_pk" PRIMARY KEY("event_id","position")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text DEFAULT 'Secret Santa' NOT NULL,
	"timezone" text DEFAULT 'Europe/Budapest' NOT NULL,
	"party_date" date NOT NULL,
	"doors_time" text,
	"venue_name" text,
	"address" text,
	"map_url" text,
	"address_visible_from" date,
	"dress_code" text,
	"bring" text,
	"budget_huf" integer DEFAULT 10000 NOT NULL,
	"signup_close_at" timestamp with time zone NOT NULL,
	"gift_deadline" date NOT NULL,
	"host_instagram" text,
	"drawn_at" timestamp with time zone,
	"redraw_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_tokens" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"instagram" text NOT NULL,
	"gender" "gender" NOT NULL,
	"taste" "taste" NOT NULL,
	"vibe" "vibe" NOT NULL,
	"drink" "drink" NOT NULL,
	"alcohol" "alcohol" NOT NULL,
	"hard_no" text,
	"codename" text,
	"rsvp" "rsvp" DEFAULT 'pending' NOT NULL,
	"rsvp_at" timestamp with time zone,
	"onboarded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "participants_event_user" UNIQUE("event_id","user_id"),
	CONSTRAINT "participants_event_codename" UNIQUE("event_id","codename"),
	CONSTRAINT "participants_event_id" UNIQUE("event_id","id")
);
--> statement-breakpoint
CREATE TABLE "reminder_sends" (
	"participant_id" uuid NOT NULL,
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_sends_participant_id_day_kind_pk" PRIMARY KEY("participant_id","day","kind")
);
--> statement-breakpoint
CREATE TABLE "reveal_order" (
	"event_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "reveal_order_event_id_participant_id_pk" PRIMARY KEY("event_id","participant_id"),
	CONSTRAINT "reveal_order_position" UNIQUE("event_id","position")
);
--> statement-breakpoint
CREATE TABLE "rsvp_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"participant_id" uuid NOT NULL,
	"status" "rsvp" NOT NULL,
	"after_draw" boolean DEFAULT false NOT NULL,
	"note" text,
	"seen_by_host_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_event_id_giver_id_participants_event_id_id_fk" FOREIGN KEY ("event_id","giver_id") REFERENCES "public"."participants"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_event_id_receiver_id_participants_event_id_id_fk" FOREIGN KEY ("event_id","receiver_id") REFERENCES "public"."participants"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clips" ADD CONSTRAINT "clips_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_plan_items" ADD CONSTRAINT "event_plan_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_tokens" ADD CONSTRAINT "login_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_sends" ADD CONSTRAINT "reminder_sends_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reveal_order" ADD CONSTRAINT "reveal_order_event_id_participant_id_participants_event_id_id_fk" FOREIGN KEY ("event_id","participant_id") REFERENCES "public"."participants"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsvp_changes" ADD CONSTRAINT "rsvp_changes_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clips_status" ON "clips" USING btree ("status");--> statement-breakpoint
CREATE INDEX "rsvp_changes_participant" ON "rsvp_changes" USING btree ("participant_id");