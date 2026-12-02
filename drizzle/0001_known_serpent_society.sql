CREATE TABLE `batteries_batteries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`year` integer NOT NULL,
	`fishy` integer DEFAULT false NOT NULL,
	`fishy_note` text,
	`fishy_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `batteries_batteries_name_unique` ON `batteries_batteries` (`name`);--> statement-breakpoint
CREATE TABLE `batteries_readings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`battery_id` integer NOT NULL,
	`resistance` real NOT NULL,
	`voltage` real NOT NULL,
	`measured_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`battery_id`) REFERENCES `batteries_batteries`(`id`) ON UPDATE no action ON DELETE cascade
);
