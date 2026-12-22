// Talks to the phone (Bluetooth, then an encrypted relay) in its own process:
// the library cannot cancel a request, so cancelling means stopping this process.
// webauthn.node: built from its sources, see native/README.md.
import { createRequire } from 'node:module';

const webauthn = createRequire(import.meta.url)('./webauthn.node');

process.parentPort.once('message', async ({ data: { origin, publicKey } }) => {
  const send = (m) => process.parentPort.postMessage(m);
  try {
    const credential = await webauthn.cableAuthenticate(origin, { publicKey }, (e) => {
      if (e.event === 'cableQrCode') send({ qr: e.url });
      else if (e.event === 'dismissQrCode') send({ step: 'found' });
      else if (e.event === 'cableStatusUpdate' && e.state === 'waitingForAuthenticatorResponse') send({ step: 'confirm' });
    });
    send({ credential });
  } catch (e) {
    send({ error: e.message });
  }
});
