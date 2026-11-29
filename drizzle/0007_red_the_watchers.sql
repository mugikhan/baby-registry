CREATE TABLE `magic_links` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`guest_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
