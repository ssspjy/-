import {
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";

export const boards = pgTable("boards", {
  id: uuid("id").defaultRandom().primaryKey(),
  weekStart: text("week_start").notNull().unique(),
  notes: text("notes").default("").notNull(),
  noteHeight: integer("note_height").default(180).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const screenshots = pgTable("screenshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  boardId: uuid("board_id").references(() => boards.id, { onDelete: "cascade" }),
  dayKey: text("day_key").notNull(),
  imageUrl: text("image_url").notNull(),
  fileName: text("file_name").notNull(),
  terms: jsonb("terms").$type<string[]>().default([]).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
