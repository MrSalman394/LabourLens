import { NextRequest, NextResponse } from 'next/server';
import { getBackendBaseUrl } from '@/lib/backend-url';

type RouteContext = { params: { path: string[] } };

async function proxy(request: NextRequest, context: RouteContext) {
  let backendUrl: string;
  try {
    backendUrl = getBackendBaseUrl();
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Backend API configuration is missing.' },
      { status: 503 },
    );
  }

  const path = context.params.path.map(encodeURIComponent).join('/');
  const target = new URL(`/${path}`, `${backendUrl}/`);
  target.search = request.nextUrl.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('connection');

  try {
    const response = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
      redirect: 'manual',
    });
    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete('transfer-encoding');
    responseHeaders.set('Cache-Control', 'no-store');
    return new NextResponse(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return NextResponse.json({ message: 'LabourLens backend API is unavailable. Check API_BASE_URL and the NestJS service.' }, { status: 503 });
  }
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
