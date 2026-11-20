import { NextResponse } from 'next/server';
import { signOut } from '@/lib/auth';

export async function POST(req: Request) {
  await signOut();
  return NextResponse.redirect(new URL('/', req.url), { status: 303 });
}
