// The shapes of the data the page and the API exchange. Both sides use these,
// so they cannot disagree about what a valid request or answer looks like.
import { z } from "zod";

/** Ids: 1 to 64 letters, digits, hyphens or underscores. */
export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const signupRequestSchema = z.object({ sessionId: idSchema, userId: idSchema });
export const cancelRequestSchema = z.object({ sessionId: idSchema, userId: idSchema });

/** How many seats a session can have. */
export const capacitySchema = z.int().min(1).max(5000);

// Times are whole milliseconds since 1970, UTC.
export const newSessionSchema = z
  .object({
    id: idSchema,
    title: z.string().min(1).max(120),
    eventId: idSchema,
    roomId: idSchema.nullable(), // null: no room chosen yet
    startsAt: z.int(),
    endsAt: z.int(),
    capacity: capacitySchema,
  })
  .refine((s) => s.startsAt < s.endsAt, { error: "must end after it starts", path: ["endsAt"] });

export const regStatusSchema = z.enum(["confirmed", "waitlisted"]);

export const sessionViewSchema = z.object({
  session: z.object({
    id: idSchema,
    title: z.string(),
    status: z.enum(["published", "cancelled"]), // a draft is never sent out
    roomId: z.string().nullable(),
    startsAt: z.number(), // milliseconds since 1970, UTC
    endsAt: z.number(),
    capacity: z.number(),
    confirmedCount: z.number(),
    waitlistCount: z.number(),
  }),
  // The visitor's own registration, or null if they are not signed up.
  me: z
    .object({
      status: regStatusSchema,
      waitlistPosition: z.number().nullable(), // 1 is next in line; null with a seat
    })
    .nullable(),
});

/** Every session of the event, in time order, with the visitor's own status. */
export const scheduleViewSchema = z.object({ sessions: z.array(sessionViewSchema) });

export type SignupRequest = z.infer<typeof signupRequestSchema>;
export type CancelRequest = z.infer<typeof cancelRequestSchema>;
export type NewSession = z.infer<typeof newSessionSchema>;
export type SessionView = z.infer<typeof sessionViewSchema>;
export type ScheduleView = z.infer<typeof scheduleViewSchema>;
