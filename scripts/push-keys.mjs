// Prints the keys Web Push needs (README, "Push notifications"). Run it once:
// new keys make every device sign up again the next time it opens the app.
import { createECDH, randomBytes } from 'node:crypto'

const pair = createECDH('prime256v1')
pair.generateKeys()
// Left-padded: a key that starts with a zero byte would otherwise come out short.
const privateKey = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32)

console.log(`Public, for .env.local and Vercel:
  VITE_VAPID_PUBLIC_KEY=${pair.getPublicKey('base64url')}

Secret, for Supabase only. Don't save these in the project:
  VAPID_PUBLIC_KEY=${pair.getPublicKey('base64url')}
  VAPID_PRIVATE_KEY=${privateKey.toString('base64url')}
  PUSH_SECRET=${randomBytes(32).toString('hex')}`)
