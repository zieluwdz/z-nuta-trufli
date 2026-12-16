PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_dogs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`breed` text,
	`birth_date` text,
	`weight_kg` real,
	`avatar_key` text,
	`behavior_issues` text,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_dogs`("id", "owner_id", "name", "breed", "birth_date", "weight_kg", "avatar_key", "behavior_issues", "tags_json", "created_at", "updated_at") SELECT "id", "owner_id", "name", "breed", "birth_date", "weight_kg", "avatar_key", "behavior_issues", "tags_json", "created_at", "updated_at" FROM `dogs`;--> statement-breakpoint
DROP TABLE `dogs`;--> statement-breakpoint
ALTER TABLE `__new_dogs` RENAME TO `dogs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `dogs_owner_idx` ON `dogs` (`owner_id`);