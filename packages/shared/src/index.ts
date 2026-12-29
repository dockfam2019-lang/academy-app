// The shapes of the data the page and the API exchange. Both sides use these,
// so they cannot disagree about what a valid request or answer looks like.
import { z } from "zod";

/** Ids: 1 to 64 letters, digits, hyphens or underscores. */
export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const signupRequestSchema = z.object({ sessionId: idSchema, userId: idSchema });

export const regStatusSchema = z.enum(["confirmed", "waitlisted"]);

export const sessionViewSchema = z.object({
  session: z.object({
    id: idSchema,
    title: z.string(),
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

export type SignupRequest = z.infer<typeof signupRequestSchema>;
export type SessionView = z.infer<typeof sessionViewSchema>;
