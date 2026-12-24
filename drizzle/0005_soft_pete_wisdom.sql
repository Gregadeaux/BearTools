CREATE TABLE `parts_approvals` (
	`note_id` text PRIMARY KEY NOT NULL,
	`fingerprint` text NOT NULL,
	`reviewer` text NOT NULL,
	`approved_at` integer DEFAULT (unixepoch()) NOT NULL
);
