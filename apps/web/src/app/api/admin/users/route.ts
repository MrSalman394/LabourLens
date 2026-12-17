import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_BASE_URL = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(request: NextRequest) {
  const cookieStore = cookies();
  const token = cookieStore.get('labourlens_access_token')?.value;
  if (!token) return NextResponse.json({ message: 'Authentication required' }, { status: 401 });

  try {
    const query = request.nextUrl.searchParams.toString();
    const response = await fetch(`${API_BASE_URL}/admin/users${query ? `?${query}` : ''}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });
    const body = await response.json().catch(() => ({ message: 'Unable to load administrator user directory' }));
    return NextResponse.json(body, { status: response.status, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ message: 'Administrator user directory is unavailable. Please ensure NestJS backend is running on port 4000.' }, { status: 503 });
  }
}
