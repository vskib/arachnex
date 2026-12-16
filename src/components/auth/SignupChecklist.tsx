import { Check } from 'lucide-react'
import { displayNameSchema, emailSchema, registerSchema, usernameSchema, type RegisterInput } from '@/utils/validation'

const passwordSchema = registerSchema.shape.password

/** What's left before the account can be created, using the same rules as the form. */
export function SignupChecklist({ values }: { values: Partial<RegisterInput> }) {
  const password = values.password ?? ''
  const passwordOk = passwordSchema.safeParse(password).success
  const items = [
    { label: 'Display name', done: displayNameSchema.safeParse(values.displayName ?? '').success },
    { label: 'Username', done: usernameSchema.safeParse(values.username ?? '').success },
    { label: 'Email', done: emailSchema.safeParse(values.email ?? '').success },
    { label: 'Password, 10+ characters', done: passwordOk },
    { label: 'Passwords match', done: passwordOk && password === values.confirmPassword },
    { label: 'Agreement accepted', done: values.agree === true },
  ]
  const count = items.filter((i) => i.done).length

  return (
    <div className="rounded-ctl border border-line-strong bg-deep p-3">
      <div className="flex justify-between text-xs text-silver" aria-hidden="true">
        <span>{count === items.length ? 'All set' : 'Your progress'}</span>
        <span>
          {count} of {items.length}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Account details completed"
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={count}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-signal transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${(count / items.length) * 100}%` }}
        />
      </div>
      <ul className="mt-3 grid gap-x-3 gap-y-1.5 text-xs sm:grid-cols-2">
        {items.map((i) => (
          <li
            key={i.label}
            data-done={i.done}
            className={`flex items-center gap-2 ${i.done ? 'text-white' : 'text-silver'}`}
          >
            <span
              className={`grid size-4 shrink-0 place-items-center rounded-full border ${i.done ? 'border-signal bg-signal text-abyss' : 'border-line-strong'}`}
              aria-hidden="true"
            >
              {i.done && <Check className="size-3" strokeWidth={3} />}
            </span>
            {i.label}
            <span className="sr-only">{i.done ? ', done' : ', not done yet'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
