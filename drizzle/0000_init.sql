CREATE TABLE "character_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"is_reference" boolean DEFAULT false NOT NULL,
	"file_path" text,
	"thumb_path" text,
	"prompt" text DEFAULT '' NOT NULL,
	"style_version_id" uuid,
	"model" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "character_photos_position_check" CHECK ("character_photos"."position" between 1 and 3),
	CONSTRAINT "character_photos_reference_check" CHECK ("character_photos"."is_reference" = false or "character_photos"."position" = 1),
	CONSTRAINT "character_photos_status_check" CHECK ("character_photos"."status" in ('pending', 'ready', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "characters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'generating' NOT NULL,
	"age" smallint NOT NULL,
	"height_cm" smallint NOT NULL,
	"body_type" text NOT NULL,
	"hair_color" text NOT NULL,
	"hair_length" text NOT NULL,
	"eye_color" text NOT NULL,
	"look" text NOT NULL,
	"clothing_style" text NOT NULL,
	"city" text NOT NULL,
	"interests" text[] DEFAULT '{}'::text[] NOT NULL,
	"traits" text[] DEFAULT '{}'::text[] NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"job" text DEFAULT '' NOT NULL,
	"persona" text DEFAULT '' NOT NULL,
	"speech_style" text DEFAULT '' NOT NULL,
	"prompt_answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"appearance_hash" text NOT NULL,
	"seed" bigint NOT NULL,
	"filter_key" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "characters_status_check" CHECK ("characters"."status" in ('generating', 'ready', 'failed', 'hidden')),
	CONSTRAINT "characters_age_check" CHECK ("characters"."age" between 18 and 45),
	CONSTRAINT "characters_height_check" CHECK ("characters"."height_cm" between 145 and 205),
	CONSTRAINT "characters_body_type_check" CHECK ("characters"."body_type" in ('slim', 'athletic', 'average', 'curvy')),
	CONSTRAINT "characters_hair_color_check" CHECK ("characters"."hair_color" in ('black', 'dark_brown', 'brown', 'light_brown', 'blonde', 'red', 'gray', 'dyed')),
	CONSTRAINT "characters_hair_length_check" CHECK ("characters"."hair_length" in ('short', 'medium', 'long')),
	CONSTRAINT "characters_eye_color_check" CHECK ("characters"."eye_color" in ('brown', 'blue', 'green', 'gray', 'hazel')),
	CONSTRAINT "characters_look_check" CHECK ("characters"."look" in ('slavic', 'european', 'caucasian_region', 'central_asian', 'east_asian', 'south_asian', 'middle_eastern', 'african', 'latin_american', 'mixed')),
	CONSTRAINT "characters_clothing_style_check" CHECK ("characters"."clothing_style" in ('casual', 'sporty', 'classic', 'business', 'streetwear', 'boho', 'minimal', 'vintage', 'elegant')),
	CONSTRAINT "characters_city_check" CHECK ("characters"."city" in ('moscow', 'saint_petersburg', 'kazan', 'novosibirsk', 'yekaterinburg', 'nizhny_novgorod', 'krasnodar', 'sochi', 'kaliningrad', 'vladivostok', 'samara', 'rostov_on_don', 'voronezh', 'perm', 'ufa')),
	CONSTRAINT "characters_interests_check" CHECK (cardinality("characters"."interests") <= 5 and "characters"."interests" <@ array['cinema', 'coffee', 'cycling', 'vinyl', 'books', 'travel', 'cooking', 'yoga', 'running', 'museums', 'theatre', 'photography', 'music', 'board_games', 'mountains', 'swimming', 'drawing', 'plants', 'architecture', 'dancing', 'markets', 'breakfasts', 'cats', 'dogs', 'exhibitions', 'podcasts']::text[]),
	CONSTRAINT "characters_traits_check" CHECK (cardinality("characters"."traits") <= 4 and "characters"."traits" <@ array['calm', 'curious', 'direct', 'warm', 'wry', 'attentive', 'independent', 'dreamy', 'composed', 'open', 'gentle', 'decisive']::text[])
);
--> statement-breakpoint
CREATE TABLE "generation_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"filter_key" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"locked_at" timestamp with time zone,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "generation_jobs_kind_check" CHECK ("generation_jobs"."kind" in ('batch', 'profile', 'photo', 'preview', 'chat_reply')),
	CONSTRAINT "generation_jobs_status_check" CHECK ("generation_jobs"."status" in ('queued', 'running', 'done', 'failed')),
	CONSTRAINT "generation_jobs_attempts_check" CHECK ("generation_jobs"."attempts" >= 0 and "generation_jobs"."max_attempts" >= 1),
	CONSTRAINT "generation_jobs_batch_key_check" CHECK ("generation_jobs"."kind" <> 'batch' or "generation_jobs"."filter_key" is not null)
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opened_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"role" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_role_check" CHECK ("messages"."role" in ('user', 'character')),
	CONSTRAINT "messages_body_check" CHECK (char_length("messages"."body") between 1 and 4000)
);
--> statement-breakpoint
CREATE TABLE "style_previews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"style_version_id" uuid,
	"prompt" text NOT NULL,
	"file_path" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "style_previews_status_check" CHECK ("style_previews"."status" in ('pending', 'ready', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "style_prompt_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "style_prompt_versions_text_check" CHECK (char_length("style_prompt_versions"."text") between 1 and 800)
);
--> statement-breakpoint
CREATE TABLE "swipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "swipes_direction_check" CHECK ("swipes"."direction" in ('pass', 'like'))
);
--> statement-breakpoint
CREATE TABLE "user_filters" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"filters" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"filter_key" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"city" text,
	"bio" text DEFAULT '' NOT NULL,
	"job" text DEFAULT '' NOT NULL,
	"interests" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_profiles_name_check" CHECK (char_length("user_profiles"."display_name") between 1 and 40),
	CONSTRAINT "user_profiles_city_check" CHECK ("user_profiles"."city" is null or "user_profiles"."city" in ('moscow', 'saint_petersburg', 'kazan', 'novosibirsk', 'yekaterinburg', 'nizhny_novgorod', 'krasnodar', 'sochi', 'kaliningrad', 'vladivostok', 'samara', 'rostov_on_don', 'voronezh', 'perm', 'ufa')),
	CONSTRAINT "user_profiles_interests_check" CHECK (cardinality("user_profiles"."interests") <= 8 and "user_profiles"."interests" <@ array['cinema', 'coffee', 'cycling', 'vinyl', 'books', 'travel', 'cooking', 'yoga', 'running', 'museums', 'theatre', 'photography', 'music', 'board_games', 'mountains', 'swimming', 'drawing', 'plants', 'architecture', 'dancing', 'markets', 'breakfasts', 'cats', 'dogs', 'exhibitions', 'podcasts']::text[])
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "character_photos" ADD CONSTRAINT "character_photos_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_photos" ADD CONSTRAINT "character_photos_style_version_id_style_prompt_versions_id_fk" FOREIGN KEY ("style_version_id") REFERENCES "public"."style_prompt_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "style_previews" ADD CONSTRAINT "style_previews_style_version_id_style_prompt_versions_id_fk" FOREIGN KEY ("style_version_id") REFERENCES "public"."style_prompt_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swipes" ADD CONSTRAINT "swipes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swipes" ADD CONSTRAINT "swipes_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_filters" ADD CONSTRAINT "user_filters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "character_photos_character_position_uidx" ON "character_photos" USING btree ("character_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "character_photos_one_reference" ON "character_photos" USING btree ("character_id") WHERE "character_photos"."is_reference" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "characters_appearance_hash_uidx" ON "characters" USING btree ("appearance_hash");--> statement-breakpoint
CREATE INDEX "characters_status_age_idx" ON "characters" USING btree ("status","age");--> statement-breakpoint
CREATE INDEX "characters_height_idx" ON "characters" USING btree ("height_cm");--> statement-breakpoint
CREATE INDEX "characters_city_idx" ON "characters" USING btree ("city");--> statement-breakpoint
CREATE INDEX "characters_interests_gin" ON "characters" USING gin ("interests");--> statement-breakpoint
CREATE INDEX "generation_jobs_claim_idx" ON "generation_jobs" USING btree ("status","run_after");--> statement-breakpoint
CREATE UNIQUE INDEX "generation_jobs_one_active_batch" ON "generation_jobs" USING btree ("filter_key") WHERE "generation_jobs"."kind" = 'batch' and "generation_jobs"."status" in ('queued', 'running');--> statement-breakpoint
CREATE UNIQUE INDEX "matches_user_character_uidx" ON "matches" USING btree ("user_id","character_id");--> statement-breakpoint
CREATE INDEX "messages_match_created_idx" ON "messages" USING btree ("match_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "style_prompt_versions_one_active" ON "style_prompt_versions" USING btree ("is_active") WHERE "style_prompt_versions"."is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "swipes_user_character_uidx" ON "swipes" USING btree ("user_id","character_id");