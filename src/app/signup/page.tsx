import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { requireUser } from '@/lib/auth';
import { getEvent, signupsOpen } from '@/lib/event';
import { findParticipant } from '@/lib/participant';
import { shortDateTime } from '@/lib/time';
import { Header, Snow } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';

const Form = z.object({
  name: z.string().trim().min(1, 'Add your name').max(60),
  instagram: z
    .string()
    .trim()
    .min(2, 'Instagram is required')
    .max(31)
    .transform((v) => (v.startsWith('@') ? v : '@' + v))
    .refine((v) => /^@[A-Za-z0-9._]{1,30}$/.test(v), 'That doesn’t look like an Instagram handle'),
  gender: z.enum(['male', 'female', 'unspecified']),
  taste: z.enum(['sweet', 'savoury', 'both']),
  vibe: z.enum(['cosy', 'practical', 'surprise']),
  drink: z.enum(['coffee', 'tea', 'neither']),
  alcohol: z.enum(['yes', 'no']),
  hardNo: z.string().trim().max(200).optional(),
});

async function save(formData: FormData) {
  'use server';
  const user = await requireUser();
  const event = await getEvent();
  if (!signupsOpen(event)) redirect('/home');
  const parsed = Form.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect('/signup?error=' + encodeURIComponent(parsed.error.issues[0].message));
  const data = { ...parsed.data, hardNo: parsed.data.hardNo || null };

  const existing = await findParticipant(event.id, user.id);
  if (existing) {
    await db.update(schema.participants).set(data).where(eq(schema.participants.id, existing.id));
    redirect('/home');
  }
  await db.insert(schema.participants).values({ ...data, eventId: event.id, userId: user.id });
  redirect('/rsvp');
}

const GROUPS = [
  { name: 'gender', label: 'Gender', hint: 'the one hint your Santa definitely gets', options: [['male', 'Male'], ['female', 'Female'], ['unspecified', 'Rather not say']] },
  { name: 'taste', label: 'Sweet or savoury?', options: [['sweet', 'Sweet'], ['savoury', 'Savoury'], ['both', 'Both']] },
  { name: 'vibe', label: 'Cosy or practical?', options: [['cosy', 'Cosy'], ['practical', 'Practical'], ['surprise', 'Surprise me']] },
  { name: 'drink', label: 'Coffee or tea?', options: [['coffee', 'Coffee'], ['tea', 'Tea'], ['neither', 'Neither']] },
  { name: 'alcohol', label: 'Alcohol as a gift?', options: [['yes', 'Yes please'], ['no', 'No alcohol']] },
] as const;

export default async function Signup({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const event = await getEvent();
  if (!signupsOpen(event)) redirect('/home');
  const me = await findParticipant(event.id, user.id);
  const { error } = await searchParams;

  return (
    <main className="screen">
      <Snow count={18} color="#C9DDED" />
      <Header right={<span className="pill white">Closes {shortDateTime(event.signupCloseAt, event.timezone)}</span>} />

      <div className="card-pine rise" style={{ position: 'relative' }}>
        <h1 className="h1" style={{ fontSize: 32 }}>
          Tell your Santa
          <br />
          <i>a little.</i>
        </h1>
        <p className="lead" style={{ marginTop: 6, fontSize: 14 }}>
          They see your gender and these taps. Never your name.
        </p>
      </div>

      <form action={save} className="stack" style={{ gap: 18 }}>
        <div className="card stack rise d1" style={{ gap: 22 }}>
          <div className="field">
            <label htmlFor="name">
              Your name <span>· shown to everyone at the party</span>
            </label>
            <input id="name" name="name" className="input" required maxLength={60} defaultValue={me?.name} placeholder="First name" autoComplete="given-name" />
          </div>

          {GROUPS.map((g) => (
            <fieldset key={g.name}>
              <legend className="legend">
                {g.label} {'hint' in g && <span>· {g.hint}</span>}
              </legend>
              <div className="chips">
                {g.options.map(([value, label], i) => (
                  <label key={value} className="chip">
                    <input type="radio" name={g.name} value={value} required defaultChecked={me ? me[g.name] === value : i === 0} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}

          <div className="field">
            <label htmlFor="hardNo">
              Hard no <span>· allergies, things you won’t use</span>
            </label>
            <textarea id="hardNo" name="hardNo" className="input" rows={3} maxLength={200} defaultValue={me?.hardNo ?? ''} placeholder="e.g. nuts, scented candles, mugs" />
          </div>

          <div className="field">
            <label htmlFor="instagram">
              Instagram <span>· required, you’ll be tagged in the final video</span>
            </label>
            <input id="instagram" name="instagram" className="input" required defaultValue={me?.instagram} placeholder="@yourhandle" autoCapitalize="none" autoCorrect="off" />
          </div>
        </div>

        {error && (
          <p className="alert red" role="alert">
            {error}
          </p>
        )}
        <SubmitButton pending="Saving…">{me ? 'Save' : 'Next'}</SubmitButton>
        <p className="small center" style={{ margin: '-6px 0 0' }}>
          Signed in as {user.email}. You can edit this until signups close.
        </p>
      </form>
    </main>
  );
}
