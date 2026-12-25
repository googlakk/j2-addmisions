CREATE TYPE "public"."essay_status" AS ENUM('draft', 'submitted');--> statement-breakpoint
CREATE TYPE "public"."admission_track" AS ENUM('college', 'abroad');--> statement-breakpoint
CREATE TABLE "essays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"track" "admission_track" NOT NULL,
	"status" "essay_status" DEFAULT 'draft' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"task" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone
);
--> statement-breakpoint
DROP INDEX "payments_one_paid_uq";--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "track" "admission_track" DEFAULT 'college' NOT NULL;--> statement-breakpoint
ALTER TABLE "essays" ADD CONSTRAINT "essays_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "essays_user_track_uq" ON "essays" USING btree ("user_id","track");--> statement-breakpoint
CREATE INDEX "essays_status_idx" ON "essays" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_paid_uq" ON "payments" USING btree ("user_id","track") WHERE "payments"."status" = 'paid';