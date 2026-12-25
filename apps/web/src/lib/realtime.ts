import { io, Socket } from 'socket.io-client';

let sharedSocket: Socket | null = null;
let subscriberCount = 0;

export function acquireRealtimeSocket(): Socket | null {
  if (typeof window === 'undefined') return null;
  subscriberCount += 1;
  if (!sharedSocket) {
    const realtimeUrl = process.env.NEXT_PUBLIC_REALTIME_URL;
    if (!realtimeUrl) return null;
    sharedSocket = io(`${realtimeUrl.replace(/\/$/, '')}/realtime`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
  } else if (!sharedSocket.connected) {
    sharedSocket.connect();
  }
  return sharedSocket;
}

export function releaseRealtimeSocket(): void {
  subscriberCount = Math.max(0, subscriberCount - 1);
  if (subscriberCount === 0 && sharedSocket) {
    sharedSocket.disconnect();
    sharedSocket = null;
  }
}

export function getActiveRealtimeSocket(): Socket | null {
  return sharedSocket;
}
