CREATE TABLE `outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`registration_id` text NOT NULL,
	`op_id` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_once` ON `outbox` (`kind`,`registration_id`,`op_id`);--> statement-breakpoint
CREATE TABLE `registrations` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`session_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`promoted_at` integer,
	`cancelled_at` integer,
	`last_op_id` text,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "registration_status" CHECK(status IN ('confirmed','waitlisted','cancelled'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `registrations_id_unique` ON `registrations` (`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `one_active_reg` ON `registrations` (`session_id`,`user_id`) WHERE status <> 'cancelled';--> statement-breakpoint
CREATE INDEX `reg_user` ON `registrations` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `reg_queue` ON `registrations` (`session_id`,`status`,`seq`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`event_id` text NOT NULL,
	`title` text NOT NULL,
	`room_id` text,
	`status` text DEFAULT 'published' NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`capacity` integer NOT NULL,
	`confirmed_count` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "session_times" CHECK(starts_at < ends_at),
	CONSTRAINT "not_overbooked" CHECK(confirmed_count BETWEEN 0 AND capacity)
);
--> statement-breakpoint
CREATE INDEX `sessions_room` ON `sessions` (`room_id`,`starts_at`);