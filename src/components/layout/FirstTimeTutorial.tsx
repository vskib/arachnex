import { useState } from 'react'
import { BellRing, MapPin, ShieldCheck, UsersRound } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'

const TUTORIAL_KEY = 'arx-first-time-tutorial-complete'

const STEPS = [
  {
    title: 'Welcome to ArachneX',
    description: 'A private place for you and the people you choose to stay connected with.',
    detail: 'Create or join a circle, then see everyone’s latest location in one place.',
    icon: MapPin,
  },
  {
    title: 'Build your circle',
    description: 'A circle is a small, private group for family, friends, or a team.',
    detail: 'Open My circle to create a group or accept an invitation.',
    icon: UsersRound,
  },
  {
    title: 'See and share',
    description: 'The Tracker shows circle members and the places that matter to you.',
    detail: 'Choose when to share your location in the Tracker or Profile.',
    icon: ShieldCheck,
  },
  {
    title: 'Know when help is needed',
    description: 'Use SOS for urgent alerts that are sent to your circle.',
    detail: 'Only use SOS for a real emergency. Circle members can respond from Activity.',
    icon: BellRing,
  },
] as const

export function FirstTimeTutorial() {
  const [open, setOpen] = useState(() => localStorage.getItem(TUTORIAL_KEY) !== 'true')
  const [stepIndex, setStepIndex] = useState(0)

  const complete = () => {
    localStorage.setItem(TUTORIAL_KEY, 'true')
    setOpen(false)
  }

  const step = STEPS[stepIndex] ?? STEPS[0]
  const Icon = step.icon
  const lastStep = stepIndex === STEPS.length - 1

  return (
    <Dialog open={open} onClose={complete} title={step.title}>
      <div className="rounded-panel border border-line bg-panel/35 p-4">
        <span className="mx-auto grid size-12 place-items-center rounded-full border border-line-strong text-cyan">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <p className="mt-4 text-center text-sm text-white">{step.description}</p>
        <p className="mt-2 text-center text-xs leading-relaxed text-silver">{step.detail}</p>
      </div>

      <div className="mt-5 flex items-center justify-center gap-1.5" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
        {STEPS.map((_, index) => (
          <span
            key={index}
            className={`h-1.5 rounded-full transition-all ${
              index === stepIndex ? 'w-6 bg-cyan' : 'w-1.5 bg-silver/40'
            }`}
            aria-hidden="true"
          />
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={complete} className="px-2">
          Skip tutorial
        </Button>
        <div className="flex gap-2">
          {stepIndex > 0 && (
            <Button variant="secondary" onClick={() => setStepIndex((index) => index - 1)}>
              Back
            </Button>
          )}
          <Button
            onClick={() => {
              if (lastStep) complete()
              else setStepIndex((index) => index + 1)
            }}
          >
            {lastStep ? 'Get started' : 'Next'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
