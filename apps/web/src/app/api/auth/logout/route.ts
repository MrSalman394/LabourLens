import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import { getBackendBaseUrl } from '@/lib/backend-url';

export async function POST() {
  try {
    const cookieStore = cookies();
    const refreshToken = cookieStore.get('labourlens_refresh_token')?.value;

    if (refreshToken) {
      try {
        await fetch(`${getBackendBaseUrl()}/auth/logout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
      } catch {
        // Continue clearing cookies regardless
      }
    }

    const response = NextResponse.json({ success: true, message: 'Logged out successfully' });

    // Clear all session cookies
    response.cookies.delete('labourlens_access_token');
    response.cookies.delete('labourlens_refresh_token');
    response.cookies.delete('labourlens_user_role');

    return response;
  } catch (error: any) {
    return NextResponse.json({ message: error.message || 'Logout failed' }, { status: 500 });
  }
}
