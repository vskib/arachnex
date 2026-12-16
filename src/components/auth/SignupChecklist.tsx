import { Check } from 'lucide-react'
import { displayNameSchema, emailSchema, registerSchema, usernameSchema, type RegisterInput } from '@/utils/validation'

const passwordSchema = registerSchema.shape.password

type State = 'done' | 'current' | 'todo'

const circle: Record<State, string> = {
  done: 'border-[#3cb457] bg-[#3cb457] text-white',
  current: 'border-[#3cb457] bg-[#3cb457] text-white',
  todo: 'border-slate-300 bg-white text-slate-500',
}
const label: Record<State, string> = {
  done: 'text-[#1d7a33]',
  current: 'text-slate-900',
  todo: 'text-slate-500',
}

/** How far along sign-up is, using the same rules as the form. */
export function SignupChecklist({ values }: { values: Partial<RegisterInput> }) {
  const password = values.password ?? ''
  const steps = [
    {
      name: 'Profile',
      done:
        displayNameSchema.safeParse(values.displayName ?? '').success &&
        usernameSchema.safeParse(values.username ?? '').success,
    },
    { name: 'Email', done: emailSchema.safeParse(values.email ?? '').success },
    { name: 'Password', done: passwordSchema.safeParse(password).success && password === values.confirmPassword },
    { name: 'Agree', done: values.agree === true },
  ]
  const current = steps.findIndex((s) => !s.done)

  return (
    <ol aria-label="Sign-up progress" className="sticky top-[calc(env(safe-area-inset-top)+0.5rem)] z-10 grid grid-cols-4 rounded-2xl bg-white px-1 py-4 shadow-lg shadow-black/40">
      {steps.map((step, i) => {
        const state: State = step.done ? 'done' : i === current ? 'current' : 'todo'
        return (
          <li
            key={step.name}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
            className="relative flex flex-col items-center gap-1.5"
          >
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`absolute top-[11px] right-[calc(50%+18px)] left-[calc(-50%+18px)] h-0.5 rounded-full transition-colors duration-300 motion-reduce:transition-none ${steps[i - 1]!.done ? 'bg-[#3cb457]' : 'bg-slate-200'}`}
              />
            )}
            <span
              aria-hidden="true"
              className={`grid size-6 place-items-center rounded-full border-2 text-xs font-medium transition-colors duration-300 motion-reduce:transition-none ${circle[state]}`}
            >
              {state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={`text-xs ${label[state]}`}>{step.name}</span>
            {state === 'done' && <span className="sr-only">, done</span>}
          </li>
        )
      })}
    </ol>
  )
}
