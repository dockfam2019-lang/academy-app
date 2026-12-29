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

export type SignupRequest = z.infer<typeof signupRequestSchema>;
export type CancelRequest = z.infer<typeof cancelRequestSchema>;
export type NewSession = z.infer<typeof newSessionSchema>;
export type SessionView = z.infer<typeof sessionViewSchema>;

// ---- The event and everything in it. Organizers can edit all of this. ----

const line = z.string().trim().max(200);
const long = z.string().trim().max(5000);
const required = z.string().trim().min(1).max(200);
const website = z.string().trim().max(300);
const ref = idSchema.nullable();

export const eventSchema = z.object({
  name: required,
  bannerTitle: line,
  bannerScript: line,
  bannerUrl: website, // a picture to use in place of the drawn banner
  tagline: line,
  location: line,
  verse: long,
  verseRef: line,
  about: long,
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  timeZone: required,
  zoneLabel: required, // written after every time, such as "MDT"
  frozen: z.boolean().default(false), // nobody can change their schedule
  allowPast: z.boolean().default(false), // sessions that are over can still be added
  published: z.boolean().default(true), // false: only organizers can see the event
});
export const typeSchema = z.object({
  name: required,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  subtypes: z.array(required).max(50),
  limit: z.int().min(1).max(500).nullable().default(null), // most sessions of this type per person
});
export const venueSchema = z.object({ name: required });
export const personSchema = z.object({
  prefix: line, name: required, classYear: line, title: line, organization: line,
  bio: long, website, kind: z.enum(["speaker", "artist"]),
});
export const sponsorSchema = z.object({
  name: required, tier: z.enum(["Platinum", "Gold", "Silver", "Bronze"]), description: long, website,
});
export const exhibitorSchema = z.object({ name: required, booth: line, description: long });
export const roleSchema = z.enum(["speaker", "moderator", "artist"]);
export const sessionInfoSchema = z.object({
  description: long,
  venueId: ref,
  typeId: ref,
  subtype: line,
  audience: z.array(required).max(20),
  subject: z.array(required).max(20),
  people: z.array(z.object({ id: idSchema, role: roleSchema })).max(60),
  limited: z.boolean().default(false), // false: no seat limit, so no seats are shown
  pinned: z.boolean().default(false), // set by the organizer; people cannot change it
  ticket: z.boolean().default(false), // needs a ticket or registration elsewhere
});
export const userSchema = z.object({
  name: required, title: line, about: long, website,
  isPrivate: z.boolean().default(true),
  contacts: z.array(idSchema).max(2000).default([]),
});
export const messageSchema = z.object({ name: required, reply: line, text: z.string().trim().min(1).max(5000) });

/** What can be stored for an event, and the shape each kind must have. */
export const CATALOG = {
  event: eventSchema, type: typeSchema, venue: venueSchema, person: personSchema,
  sponsor: sponsorSchema, exhibitor: exhibitorSchema, session: sessionInfoSchema,
  user: userSchema, message: messageSchema,
} as const;
export const catalogKindSchema = z.enum(Object.keys(CATALOG) as [CatalogKind, ...CatalogKind[]]);
export type CatalogKind = keyof typeof CATALOG;

const withId = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) => schema.extend({ id: idSchema });

export const eventSessionSchema = sessionViewSchema.shape.session.extend(sessionInfoSchema.shape).extend({
  me: sessionViewSchema.shape.me,
});
export const eventViewSchema = z.object({
  event: withId(eventSchema),
  types: z.array(withId(typeSchema)),
  venues: z.array(withId(venueSchema)),
  people: z.array(withId(personSchema)),
  sponsors: z.array(withId(sponsorSchema)),
  exhibitors: z.array(withId(exhibitorSchema)),
  users: z.array(withId(userSchema)),
  sessions: z.array(eventSessionSchema),
  writesOpen: z.boolean(), // attendees can change their schedule
  organizer: z.boolean().default(false), // this visitor may edit the event
});

/** Starts an empty, unpublished event with the standard session types. */
export const newEventSchema = z
  .object({
    name: required,
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    copyFrom: idSchema.nullable().default(null), // bring over venues, people, types, sponsors and exhibitors
  })
  .refine((e) => e.startsOn <= e.endsOn, { error: "must not end before it starts", path: ["endsOn"] });
export type NewEvent = z.infer<typeof newEventSchema>;
export const eventListSchema = z.array(
  z.object({ id: idSchema, name: z.string(), startsOn: z.string(), sessions: z.int(), published: z.boolean(), current: z.boolean() }),
);
export type EventList = z.infer<typeof eventListSchema>;

/** What an organizer sends to save a session: the seat part and the rest. */
export const sessionSaveSchema = sessionInfoSchema
  .extend({
    title: z.string().trim().min(1).max(160),
    status: z.enum(["draft", "published", "cancelled"]),
    startsAt: z.int(), endsAt: z.int(), capacity: capacitySchema,
  })
  .refine((s) => s.startsAt < s.endsAt, { error: "must end after it starts", path: ["endsAt"] });

export type EventView = z.infer<typeof eventViewSchema>;
export type EventSession = z.infer<typeof eventSessionSchema>;
export type Person = EventView["people"][number];
export type User = EventView["users"][number];
export type SessionSave = z.infer<typeof sessionSaveSchema>;
