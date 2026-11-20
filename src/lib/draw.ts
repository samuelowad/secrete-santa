import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { pickCodenames, shuffle } from './codenames';

export type DrawPlan = {
  /** giver -> receiver, forming one single loop through everyone */
  pairs: [string, string][];
  /** reveal running order on party night (independent of the loop) */
  order: string[];
};

/**
 * One big loop: shuffle everyone, each person gives to the next, the last gives to the first.
 * Nobody can draw themselves and there are no closed little circles.
 *
 * The reveal order is a second, separate shuffle. We also make sure the person shown as
 * "up next" is never the receiver of the gift currently being opened, so the order can't hint.
 */
export function planDraw(ids: string[], rand: () => number = Math.random): DrawPlan {
  if (ids.length < 3) throw new Error('Need at least 3 people who are coming to run the draw.');
  const loop = shuffle([...ids], rand);
  const pairs = loop.map((g, i) => [g, loop[(i + 1) % loop.length]] as [string, string]);
  const gives = new Map(pairs);

  let order = shuffle([...ids], rand);
  for (let attempt = 0; attempt < 200 && hasLeakyNeighbour(order, gives); attempt++) order = shuffle([...ids], rand);
  return { pairs, order };
}

function hasLeakyNeighbour(order: string[], gives: Map<string, string>) {
  return order.some((id, i) => i < order.length - 1 && gives.get(id) === order[i + 1]);
}

export class DrawError extends Error {}

/** Runs (or re-runs) the draw in one transaction. Returns the participant ids that were drawn. */
export async function runDraw(eventId: string, opts: { redraw?: boolean } = {}) {
  return db.transaction(async (tx) => {
    const [ev] = await tx.select().from(schema.events).where(eq(schema.events.id, eventId)).for('update');
    if (!ev) throw new DrawError('Event not found.');
    if (ev.drawnAt && !opts.redraw) throw new DrawError('The draw has already run.');
    if (opts.redraw && ev.redrawCount >= 1) throw new DrawError('The one re-draw has already been used.');

    const people = await tx
      .select({ id: schema.participants.id })
      .from(schema.participants)
      .where(and(eq(schema.participants.eventId, eventId), eq(schema.participants.rsvp, 'yes')));
    const ids = people.map((p) => p.id);
    const plan = planDraw(ids);
    const names = pickCodenames(ids.length);

    await tx.delete(schema.assignments).where(eq(schema.assignments.eventId, eventId));
    await tx.delete(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId));
    await tx.update(schema.participants).set({ codename: null }).where(eq(schema.participants.eventId, eventId));

    for (const [i, id] of ids.entries()) {
      await tx.update(schema.participants).set({ codename: names[i] }).where(eq(schema.participants.id, id));
    }
    await tx.insert(schema.assignments).values(plan.pairs.map(([giverId, receiverId]) => ({ eventId, giverId, receiverId })));
    await tx.insert(schema.revealOrder).values(plan.order.map((participantId, i) => ({ eventId, participantId, position: i + 1 })));
    await tx
      .update(schema.events)
      .set({ drawnAt: new Date(), redrawCount: opts.redraw ? ev.redrawCount + 1 : ev.redrawCount })
      .where(eq(schema.events.id, eventId));
    return ids;
  });
}

/**
 * Someone in the draw dropped out. In the loop  A -> X -> B  we make it  A -> B:
 * X's Santa (A) takes over X's target (B). X leaves the reveal order.
 * Returns A's id and B's codename so A can be emailed, or null if X wasn't in the draw.
 */
export async function rerouteDropout(eventId: string, dropoutId: string) {
  return db.transaction(async (tx) => {
    const [given] = await tx
      .select()
      .from(schema.assignments)
      .where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, dropoutId)));
    const [received] = await tx
      .select()
      .from(schema.assignments)
      .where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.receiverId, dropoutId)));
    if (!given || !received) return null;

    const santaId = received.giverId; // A
    const targetId = given.receiverId; // B

    await tx.delete(schema.assignments).where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, dropoutId)));
    if (santaId === targetId) {
      // Only two people were left in the loop: nobody to give to any more.
      await tx.delete(schema.assignments).where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, santaId)));
    } else {
      await tx
        .update(schema.assignments)
        .set({ receiverId: targetId })
        .where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, santaId)));
    }

    // Remove from the running order and close the gap (two steps to dodge the unique constraint).
    const [slot] = await tx
      .select()
      .from(schema.revealOrder)
      .where(and(eq(schema.revealOrder.eventId, eventId), eq(schema.revealOrder.participantId, dropoutId)));
    if (slot) {
      await tx.delete(schema.revealOrder).where(and(eq(schema.revealOrder.eventId, eventId), eq(schema.revealOrder.participantId, dropoutId)));
      const after = and(eq(schema.revealOrder.eventId, eventId), gt(schema.revealOrder.position, slot.position));
      await tx.update(schema.revealOrder).set({ position: sql`-(${schema.revealOrder.position} - 1)` }).where(after);
      await tx
        .update(schema.revealOrder)
        .set({ position: sql`-${schema.revealOrder.position}` })
        .where(and(eq(schema.revealOrder.eventId, eventId), sql`${schema.revealOrder.position} < 0`));
    }

    if (santaId === targetId) return { santaId, targetCodename: null as string | null };
    const [target] = await tx
      .select({ codename: schema.participants.codename })
      .from(schema.participants)
      .where(eq(schema.participants.id, targetId));
    return { santaId, targetCodename: target?.codename ?? null };
  });
}

/** Full reveal script for the host screens: in order, Santa's real name, target's codename and real name. */
export async function revealScript(eventId: string) {
  const giver = schema.participants;
  const rows = await db
    .select({
      position: schema.revealOrder.position,
      giverId: schema.revealOrder.participantId,
      giverName: giver.name,
      receiverId: schema.assignments.receiverId,
    })
    .from(schema.revealOrder)
    .innerJoin(giver, eq(giver.id, schema.revealOrder.participantId))
    .leftJoin(
      schema.assignments,
      and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, schema.revealOrder.participantId)),
    )
    .where(eq(schema.revealOrder.eventId, eventId))
    .orderBy(schema.revealOrder.position);

  const receiverIds = rows.map((r) => r.receiverId).filter((x): x is string => !!x);
  const receivers = receiverIds.length
    ? await db
        .select({ id: schema.participants.id, name: schema.participants.name, codename: schema.participants.codename })
        .from(schema.participants)
        .where(inArray(schema.participants.id, receiverIds))
    : [];
  const byId = new Map(receivers.map((r) => [r.id, r]));
  return rows
    .filter((r) => r.receiverId)
    .map((r) => ({
      position: r.position,
      santa: r.giverName,
      codename: byId.get(r.receiverId!)?.codename ?? '',
      receiver: byId.get(r.receiverId!)?.name ?? '',
    }));
}
