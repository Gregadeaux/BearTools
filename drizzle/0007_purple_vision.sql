CREATE TABLE `shop_world_areas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`shop_id` integer NOT NULL,
	`name` text NOT NULL,
	`tint` integer DEFAULT 0 NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`shop_id`) REFERENCES `shop_world_shops`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `shop_world_areas_shop` ON `shop_world_areas` (`shop_id`);--> statement-breakpoint
CREATE TABLE `shop_world_build_votes` (
	`build_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`build_id`, `person_id`),
	FOREIGN KEY (`build_id`) REFERENCES `shop_world_builds`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shop_world_builds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`shop_id` integer NOT NULL,
	`name` text NOT NULL,
	`parts` text NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`hidden_at` integer,
	`hidden_by` integer,
	`hidden_why` text,
	FOREIGN KEY (`shop_id`) REFERENCES `shop_world_shops`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hidden_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `shop_world_builds_shop` ON `shop_world_builds` (`shop_id`);--> statement-breakpoint
CREATE TABLE `shop_world_flags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_kind` text NOT NULL,
	`target_id` integer NOT NULL,
	`why` text DEFAULT '' NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`done_at` integer,
	`done_by` integer,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`done_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shop_world_links` (
	`piece_id` integer NOT NULL,
	`from_id` integer NOT NULL,
	PRIMARY KEY(`piece_id`, `from_id`),
	FOREIGN KEY (`piece_id`) REFERENCES `shop_world_pieces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_id`) REFERENCES `shop_world_pieces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `shop_world_links_from` ON `shop_world_links` (`from_id`);--> statement-breakpoint
CREATE TABLE `shop_world_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer DEFAULT (unixepoch()) NOT NULL,
	`person_id` integer NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`action` text NOT NULL,
	`target_kind` text NOT NULL,
	`target_id` text NOT NULL,
	`shop_id` integer,
	`detail` text,
	FOREIGN KEY (`person_id`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `shop_world_log_person` ON `shop_world_log` (`person_id`);--> statement-breakpoint
CREATE INDEX `shop_world_log_target` ON `shop_world_log` (`target_kind`,`target_id`);--> statement-breakpoint
CREATE TABLE `shop_world_people` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`look` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`seen_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shop_world_people_member_id_unique` ON `shop_world_people` (`member_id`);--> statement-breakpoint
CREATE TABLE `shop_world_pictures` (
	`file` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`bytes` integer NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shop_world_pieces` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`area_id` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`url` text,
	`picture` text,
	`block` text,
	`color` integer DEFAULT 0 NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`edited_at` integer,
	`hidden_at` integer,
	`hidden_by` integer,
	`hidden_why` text,
	FOREIGN KEY (`area_id`) REFERENCES `shop_world_areas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`picture`) REFERENCES `shop_world_pictures`(`file`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hidden_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `shop_world_pieces_area` ON `shop_world_pieces` (`area_id`);--> statement-breakpoint
CREATE TABLE `shop_world_replies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`piece_id` integer NOT NULL,
	`kind` text NOT NULL,
	`body` text NOT NULL,
	`card_id` integer,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`hidden_at` integer,
	`hidden_by` integer,
	`hidden_why` text,
	FOREIGN KEY (`piece_id`) REFERENCES `shop_world_pieces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`card_id`) REFERENCES `shop_world_pieces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hidden_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `shop_world_replies_piece` ON `shop_world_replies` (`piece_id`);--> statement-breakpoint
CREATE TABLE `shop_world_reply_votes` (
	`reply_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`reply_id`, `person_id`),
	FOREIGN KEY (`reply_id`) REFERENCES `shop_world_replies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shop_world_shops` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`season` integer,
	`wall` integer DEFAULT 0 NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`created_by`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shop_world_stances` (
	`piece_id` integer NOT NULL,
	`person_id` integer NOT NULL,
	`stance` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`piece_id`, `person_id`),
	FOREIGN KEY (`piece_id`) REFERENCES `shop_world_pieces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `shop_world_people`(`id`) ON UPDATE no action ON DELETE no action
);
