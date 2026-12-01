import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { pickCodenames, pickOneCodename, shuffle } from './codenames';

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

  return { pairs, order: revealOrderFor(ids, gives, rand) };
}

/** A running order where the Santa shown as "up next" is never the receiver of the gift being opened. */
export function revealOrderFor(ids: string[], gives: Map<string, string>, rand: () => number = Math.random): string[] {
  let order = shuffle([...ids], rand);
  for (let attempt = 0; attempt < 500 && hasLeakyNeighbour(order, gives); attempt++) order = shuffle([...ids], rand);
  return order;
}

export function hasLeakyNeighbour(order: string[], gives: Map<string, string>) {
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

    // Closing the gap can put A right before B on the running order, which would hint at the pair on the night.
    // The order isn't shown to guests until party night, so if that happens, draw a fresh safe order.
    const pairsNow = await tx.select().from(schema.assignments).where(eq(schema.assignments.eventId, eventId));
    const gives = new Map(pairsNow.map((p) => [p.giverId, p.receiverId]));
    const orderNow = (await tx.select().from(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId)))
      .sort((a, b) => a.position - b.position)
      .map((r) => r.participantId);
    if (orderNow.length >= 4 && hasLeakyNeighbour(orderNow, gives)) {
      const fresh = revealOrderFor(orderNow, gives);
      await tx.delete(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId));
      await tx.insert(schema.revealOrder).values(fresh.map((participantId, i) => ({ eventId, participantId, position: i + 1 })));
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

/** Wipes the draw: who-buys-for-whom, codenames and the running order. The event goes back to "not drawn". */
export async function resetDraw(eventId: string) {
  return db.transaction(async (tx) => {
    await tx.select({ id: schema.events.id }).from(schema.events).where(eq(schema.events.id, eventId)).for('update');
    const gone = await tx.delete(schema.assignments).where(eq(schema.assignments.eventId, eventId)).returning();
    await tx.delete(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId));
    await tx.update(schema.participants).set({ codename: null }).where(eq(schema.participants.eventId, eventId));
    await tx.update(schema.events).set({ drawnAt: null, redrawCount: 0 }).where(eq(schema.events.id, eventId));
    return gone.length;
  });
}

/** New running order for the party. Nobody's target changes. */
export async function reshuffleRunningOrder(eventId: string) {
  return db.transaction(async (tx) => {
    await tx.select({ id: schema.events.id }).from(schema.events).where(eq(schema.events.id, eventId)).for('update');
    const pairs = await tx.select().from(schema.assignments).where(eq(schema.assignments.eventId, eventId));
    if (!pairs.length) throw new DrawError('There’s no draw yet.');
    const gives = new Map(pairs.map((p) => [p.giverId, p.receiverId]));
    const order = revealOrderFor([...gives.keys()], gives);
    await tx.delete(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId));
    await tx.insert(schema.revealOrder).values(order.map((participantId, i) => ({ eventId, participantId, position: i + 1 })));
    return order.length;
  });
}

/**
 * Slots someone into an existing draw. Picks a Santa A (who buys for B) and makes it  A -> X -> B:
 * only A gets a new target. X gets a fresh codename and a place in the running order that doesn't
 * sit them right after A or right before B (either would hint at the pairs on party night).
 */
export async function addLateJoiner(eventId: string, joinerId: string, rand: () => number = Math.random) {
  return db.transaction(async (tx) => {
    const [ev] = await tx.select().from(schema.events).where(eq(schema.events.id, eventId)).for('update');
    if (!ev?.drawnAt) throw new DrawError('There’s no draw yet: they’ll be included when it runs.');
    const pairs = await tx.select().from(schema.assignments).where(eq(schema.assignments.eventId, eventId));
    if (pairs.length < 2) throw new DrawError('The draw is too small to add someone. Reset it and draw again.');
    if (pairs.some((p) => p.giverId === joinerId || p.receiverId === joinerId)) throw new DrawError('They’re already in the draw.');

    const gives = new Map(pairs.map((p) => [p.giverId, p.receiverId]));
    const current = (await tx.select().from(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId)))
      .sort((a, b) => a.position - b.position)
      .map((r) => r.participantId);
    const order = current.length === pairs.length ? current : revealOrderFor([...gives.keys()], gives, rand);

    let chosen: { santa: string; target: string; order: string[] } | null = null;
    for (let attempt = 0; attempt < 500 && !chosen; attempt++) {
      const pair = pairs[Math.floor(rand() * pairs.length)];
      const at = Math.floor(rand() * (order.length + 1));
      const next = [...order.slice(0, at), joinerId, ...order.slice(at)];
      const trial = new Map(gives);
      trial.set(pair.giverId, joinerId);
      trial.set(joinerId, pair.receiverId);
      if (!hasLeakyNeighbour(next, trial)) chosen = { santa: pair.giverId, target: pair.receiverId, order: next };
    }
    if (!chosen) {
      // Very small groups: keep the pairs change, re-shuffle the whole order safely.
      const pair = pairs[Math.floor(rand() * pairs.length)];
      const trial = new Map(gives);
      trial.set(pair.giverId, joinerId);
      trial.set(joinerId, pair.receiverId);
      chosen = { santa: pair.giverId, target: pair.receiverId, order: revealOrderFor([...trial.keys()], trial, rand) };
    }

    const people = await tx
      .select({ id: schema.participants.id, codename: schema.participants.codename })
      .from(schema.participants)
      .where(eq(schema.participants.eventId, eventId));
    const joinerCodename = pickOneCodename(people.filter((p) => p.id !== joinerId).map((p) => p.codename), rand);
    await tx.update(schema.participants).set({ codename: joinerCodename }).where(eq(schema.participants.id, joinerId));

    await tx
      .update(schema.assignments)
      .set({ receiverId: joinerId })
      .where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, chosen.santa)));
    await tx.insert(schema.assignments).values({ eventId, giverId: joinerId, receiverId: chosen.target });

    await tx.delete(schema.revealOrder).where(eq(schema.revealOrder.eventId, eventId));
    await tx.insert(schema.revealOrder).values(chosen.order.map((participantId, i) => ({ eventId, participantId, position: i + 1 })));

    const targetCodename = people.find((p) => p.id === chosen!.target)?.codename ?? '';
    return { santaId: chosen.santa, joinerCodename, joinerTargetCodename: targetCodename };
  });
}

/** Gives someone a fresh codename (e.g. theirs leaked). Returns their Santa's id so they can be told. */
export async function renameCodename(eventId: string, participantId: string) {
  return db.transaction(async (tx) => {
    const people = await tx
      .select({ id: schema.participants.id, codename: schema.participants.codename })
      .from(schema.participants)
      .where(eq(schema.participants.eventId, eventId))
      .for('update');
    const me = people.find((p) => p.id === participantId);
    if (!me?.codename) throw new DrawError('They don’t have a codename yet (the draw hasn’t included them).');
    const codename = pickOneCodename(people.map((p) => p.codename)); // also avoids their old words
    await tx.update(schema.participants).set({ codename }).where(eq(schema.participants.id, participantId));
    const [santa] = await tx
      .select({ id: schema.assignments.giverId })
      .from(schema.assignments)
      .where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.receiverId, participantId)));
    return { codename, santaId: santa?.id ?? null };
  });
}
