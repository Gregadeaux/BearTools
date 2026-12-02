DROP INDEX `batteries_batteries_name_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `batteries_batteries_name_year_unique` ON `batteries_batteries` (`name`,`year`);