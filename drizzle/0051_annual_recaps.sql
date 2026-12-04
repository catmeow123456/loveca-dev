CREATE TABLE "annual_recap_platforms" (
	"year" integer PRIMARY KEY NOT NULL,
	"calculated_at" timestamp with time zone NOT NULL,
	"report" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "annual_recap_players" (
	"year" integer NOT NULL,
	"user_id" uuid NOT NULL,
	"report" jsonb NOT NULL,
	CONSTRAINT "annual_recap_players_year_user_id_pk" PRIMARY KEY("year","user_id")
);
--> statement-breakpoint
CREATE TABLE "annual_recap_years" (
	"year" integer PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"failed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "annual_recap_platforms" ADD CONSTRAINT "annual_recap_platforms_year_annual_recap_years_year_fk" FOREIGN KEY ("year") REFERENCES "public"."annual_recap_years"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "annual_recap_players" ADD CONSTRAINT "annual_recap_players_year_annual_recap_platforms_year_fk" FOREIGN KEY ("year") REFERENCES "public"."annual_recap_platforms"("year") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "annual_recap_players" ADD CONSTRAINT "annual_recap_players_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;