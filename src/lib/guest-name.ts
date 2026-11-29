import { z } from "zod";

export const GuestNameSchema = z.string().trim().min(1).max(40);
