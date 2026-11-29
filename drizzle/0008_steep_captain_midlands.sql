CREATE TABLE `guest_devices` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`guest_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `guest_devices_guest_id_idx` ON `guest_devices` (`guest_id`);
--> statement-breakpoint
INSERT INTO `guest_devices` (`token_hash`, `guest_id`, `created_at`) SELECT `device_token_hash`, `id`, `created_at` FROM `guests`;
