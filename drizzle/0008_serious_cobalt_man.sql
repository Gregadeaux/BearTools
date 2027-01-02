CREATE TABLE `training_sim_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`scenario` text NOT NULL,
	`board` text NOT NULL,
	`version` integer NOT NULL,
	`value` integer NOT NULL,
	`time` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `training_sim_runs_best_unique` ON `training_sim_runs` (`version`,`scenario`,`board`,`member_id`);