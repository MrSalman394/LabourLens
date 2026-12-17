import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_BASE_URL = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

function clearAllAuthCookies(res: NextResponse) {
  const cookieNames = [
    'labourlens_access_token',
    'labourlens_refresh_token',
    'labourlens_user_role',
  ];
  for (const name of cookieNames) {
    res.cookies.delete(name);
  }
}

export async function GET() {
  try {
    const cookieStore = cookies();
    let accessToken = cookieStore.get('labourlens_access_token')?.value;
    const refreshToken = cookieStore.get('labourlens_refresh_token')?.value;

    if (!accessToken && !refreshToken) {
      const unauthRes = NextResponse.json({ authenticated: false, user: null }, { status: 401 });
      clearAllAuthCookies(unauthRes);
      return unauthRes;
    }

    const isProd = process.env.NODE_ENV === 'production';

    // 1. Try fetching /auth/me with existing access token
    if (accessToken) {
      try {
        const backendRes = await fetch(`${API_BASE_URL}/auth/me`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
          cache: 'no-store',
        });

        if (backendRes.ok) {
          const user = await backendRes.json();
          return NextResponse.json({
            authenticated: true,
            user,
          });
        }
      } catch (connErr) {
        // Backend service is unreachable
        return NextResponse.json(
          {
            authenticated: false,
            user: null,
            message: 'LabourLens backend API is currently unavailable. Please verify port 4000 is running.',
          },
          { status: 503 },
        );
      }
    }

    // 2. If access token is missing or expired, attempt refresh
    if (refreshToken) {
      try {
        const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ refreshToken }),
          cache: 'no-store',
        });

        if (refreshRes.ok) {
          const refreshData = await refreshRes.json();
          const newAccessToken = refreshData.accessToken;
          const newRefreshToken = refreshData.refreshToken;

          // Fetch /auth/me with freshly rotated token
          const meRes = await fetch(`${API_BASE_URL}/auth/me`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${newAccessToken}`,
            },
            cache: 'no-store',
          });

          if (meRes.ok) {
            const user = await meRes.json();
            const response = NextResponse.json({
              authenticated: true,
              user,
            });

            // Update cookies with rotated tokens
            response.cookies.set('labourlens_access_token', newAccessToken, {
              httpOnly: true,
              secure: isProd,
              sameSite: 'lax',
              path: '/',
              maxAge: 15 * 60,
            });


            if (newRefreshToken) {
              response.cookies.set('labourlens_refresh_token', newRefreshToken, {
                httpOnly: true,
                secure: isProd,
                sameSite: 'lax',
                path: '/',
                maxAge: 7 * 24 * 60 * 60,
              });

            }

            if (user.roles) {
              response.cookies.set('labourlens_user_role', JSON.stringify(user.roles), {
                httpOnly: true,
                secure: isProd,
                sameSite: 'lax',
                path: '/',
                maxAge: 7 * 24 * 60 * 60,
              });
            }

            return response;
          }
        }
      } catch (connErr) {
        return NextResponse.json(
          {
            authenticated: false,
            user: null,
            message: 'LabourLens backend API is currently unavailable. Please verify port 4000 is running.',
          },
          { status: 503 },
        );
      }
    }

    // 3. Both access token and refresh failed: clear stale cookies and return 401
    const clearResponse = NextResponse.json(
      { authenticated: false, user: null, message: 'Session expired' },
      { status: 401 },
    );
    clearAllAuthCookies(clearResponse);
    return clearResponse;
  } catch (error: any) {
    const errorRes = NextResponse.json(
      { authenticated: false, user: null, message: error.message || 'Authentication error' },
      { status: 401 },
    );
    clearAllAuthCookies(errorRes);
    return errorRes;
  }
}
