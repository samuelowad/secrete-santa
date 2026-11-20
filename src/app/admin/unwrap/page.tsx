import { requireAdmin } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { revealScript } from '@/lib/draw';
import { Unwrap } from './Unwrap';

export const dynamic = 'force-dynamic';

export default async function UnwrapPage() {
  await requireAdmin();
  const ev = await getEvent();
  const script = await revealScript(ev.id);
  return <Unwrap script={script} eventId={ev.id} title={ev.name} handle={ev.hostInstagram ?? ''} />;
}
