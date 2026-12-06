import { z } from "zod";
import { GuestHomePageSchema } from "@/lib/home-page";
import { ImageUrlsSchema, PhotoKeySchema } from "@/lib/photo";

const CategorySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  emoji: z.string(),
});

const ItemBaseShape = {
  id: z.number().int(),
  title: z.string(),
  note: z.string(),
  categoryId: z.number().int(),
  emoji: z.string().nullable(),
  imageKey: PhotoKeySchema.nullable(),
  imageUrls: ImageUrlsSchema,
  link: z.string().nullable(),
};

const GiftSchema = z.object({
  ...ItemBaseShape,
  kind: z.literal("gift"),
  qty: z.number().int(),
  taken: z.number().int(),
  takenBy: z.array(z.string()),
  takenOn: z.string().nullable(),
});

const FundSchema = z.object({
  ...ItemBaseShape,
  kind: z.literal("fund"),
  givers: z.number().int(),
});

const ItemSchema = z.discriminatedUnion("kind", [GiftSchema, FundSchema]);

export const GuestListSchema = z.object({
  title: z.string(),
  welcome: z.string(),
  homePage: GuestHomePageSchema,
  suggestionsEnabled: z.boolean(),
  categories: z.array(CategorySchema),
  items: z.array(ItemSchema),
});

export type GuestListCategory = z.infer<typeof CategorySchema>;
export type GuestListGift = z.infer<typeof GiftSchema>;
export type GuestListFund = z.infer<typeof FundSchema>;
export type GuestListItem = z.infer<typeof ItemSchema>;
export type GuestList = z.infer<typeof GuestListSchema>;
