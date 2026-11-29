CREATE TABLE `suggestions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`guest_id` integer NOT NULL,
	`title` text NOT NULL,
	`title_norm` text NOT NULL,
	`link` text,
	`link_norm` text,
	`category_id` integer,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`decided_at` integer,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "suggestions_status" CHECK(status IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX `suggestions_title_norm_idx` ON `suggestions` (`title_norm`);--> statement-breakpoint
CREATE INDEX `suggestions_guest_status_idx` ON `suggestions` (`guest_id`,`status`);