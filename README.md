# React OTP Vault

An OTP screen that opens like a bank vault. Every digit turns the dial and lights one sixth of the ring. The right code
pulls back the bolts and splits the door open. A wrong one turns red, the wheel jams and the door stays shut.

Built with React, TypeScript and GSAP.

## Run it

```bash
npm install
npm run dev
```

Try `482916` (right code) or any other six digits (wrong code, 3 tries).

## Use it in your project
Copy the `src/otp-vault/` folder, install `gsap`, then:

```tsx
import { OtpVault } from './otp-vault'

<OtpVault />
```

Out of the box it uses the mock in `service.ts`: `482916` is accepted, any other code is refused (3 tries).

## Connect your API
```tsx
<OtpVault
  destination="+91 98••• ••821"
  verify={async (code) => {
    const res = await fetch('/api/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
    const data = await res.json()
    return { ok: data.ok, attemptsLeft: data.attemptsLeft }
  }}
  resend={async () => {
    await fetch('/api/otp/resend', { method: 'POST' })
  }}
  onContinue={() => router.push('/home')}
/>
```

## Props
| Prop | Default | What it does |
| --- | --- | --- |
| `verify(code)` | mock | Returns `Promise<{ ok, attemptsLeft }>`. |
| `resend()` | mock | Sends a new code. |
| `destination` | `+91 98••• ••821` | Where the code was sent, shown under the title. |
| `attempts` | `3` | Tries per code. Match your server's limit. |
| `resendAfter` | `30` | Seconds before a new code can be requested. |
| `theme` | `'dark'` | `'light'` or `'dark'`. |
| `accent` | `#22D3EE` | Colour of the ring while a code is entered and checked. |
| `fill` | `false` | Fill the parent instead of drawing a card. |
| `sound` | `true` | Small sounds for the dial, the bolts and the door. |
| `autoFocus` | `false` | Focus the field on mount. |
| `onResult(result)` | | Fires when the server answers. |
| `onFeedback(kind)` | | `'success'` as the door opens, `'error'` as the wheel jams. Good place for a haptic. |
| `onVerified(code)` | | Fires once the vault is open. |
| `onContinue()` | starts over | The Continue button. |

Ref methods: `focus()`, `paste(text)`, `typeDigit(d)`, `backspace()`, `submit()`, `reset()`.

---

Made by [@starloom.in](https://instagram.com/starloom.in). Leave a ⭐ if you like it!
