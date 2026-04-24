import type { Socket } from 'socket.io'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

export function registerSystemHandler(socket: Socket): void {
  socket.on(SOCKET_EVENTS.PING_LATENCY, (data: { timestamp: number }) => {
    socket.emit(SOCKET_EVENTS.PONG_LATENCY, { timestamp: data.timestamp })
  })
}
