CREATE TABLE `catalog` (
	`event_id` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`event_id`, `kind`, `id`),
	CONSTRAINT "catalog_json" CHECK(json_valid(data))
);
