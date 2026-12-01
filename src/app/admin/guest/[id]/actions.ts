'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import {
  OpError,
  addToDraw,
  changeEmail,
  deleteClip,
  editDetails,
  newCodename,
  removeGuest,
  resendLink,
  setGuestRsvp,
} from '@/lib/admin-ops';

/** Runs one host fix for a guest, then comes back to their page with the result (or the problem). */
async function run(formData: FormData, op: (ev: Awaited<ReturnType<typeof getEvent>>, id: string, notify: boolean) => Promise<string>, after?: string) {
  await requireAdmin();
  const ev = await getEvent();
  const id = String(formData.get('id') ?? '');
  const notify = formData.get('notify') === 'on';
  let msg: string;
  let kind = 'msg';
  try {
    msg = await op(ev, id, notify);
  } catch (e) {
    if (!(e instanceof OpError)) throw e;
    msg = e.message;
    kind = 'error';
  }
  revalidatePath('/admin');
  const target = kind === 'msg' && after ? after : `/admin/guest/${id}`;
  redirect(`${target}?${kind}=${encodeURIComponent(msg)}`);
}

export async function saveDetailsAction(fd: FormData) {
  await run(fd, (ev, id) => editDetails(ev, id, { name: fd.get('name'), instagram: fd.get('instagram') }));
}
export async function changeEmailAction(fd: FormData) {
  await run(fd, (ev, id) => changeEmail(ev, id, fd.get('email')));
}
export async function resendLinkAction(fd: FormData) {
  await run(fd, (ev, id) => resendLink(ev, id));
}
export async function markComingAction(fd: FormData) {
  await run(fd, (ev, id, notify) => setGuestRsvp(ev, id, 'yes', notify));
}
export async function markNotComingAction(fd: FormData) {
  await run(fd, (ev, id, notify) => setGuestRsvp(ev, id, 'no', notify));
}
export async function addToDrawAction(fd: FormData) {
  await run(fd, (ev, id, notify) => addToDraw(ev, id, notify));
}
export async function newCodenameAction(fd: FormData) {
  await run(fd, (ev, id, notify) => newCodename(ev, id, notify));
}
export async function deleteClipAction(fd: FormData) {
  await run(fd, (ev, id) => deleteClip(ev, id, String(fd.get('day') ?? '')));
}
export async function removeGuestAction(fd: FormData) {
  await run(fd, (ev, id, notify) => removeGuest(ev, id, fd.get('confirm'), notify), '/admin');
}
