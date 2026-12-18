// Cloudflare Worker entry (PartyServer). Hosted PartyKit shut down in Oct 2026, so the room logic in server.js
// runs inside a Durable Object here: one instance per room code, reached at /parties/main/<CODE> like before.
import { Server, routePartykitRequest } from 'partyserver';
import Room from './server.js';

export class Main extends Server {
  onStart() {
    const self = this; // server.js was written against PartyKit's room object: hand it the same shape
    this.logic = new Room({
      get id() { return self.name; },
      storage: this.ctx.storage,
      broadcast: (m, without) => self.broadcast(m, without),
      getConnection: id => self.getConnection(id),
    });
    return this.logic.onStart();
  }
  onMessage(conn, msg) { this.logic.onMessage(msg, conn); }
  onClose(conn) { return this.logic.onClose(conn); }
}

export default {
  async fetch(req, env) { return (await routePartykitRequest(req, env)) || new Response('Not found', { status: 404 }); },
};
