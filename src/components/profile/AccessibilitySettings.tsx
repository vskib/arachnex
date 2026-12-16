import { SosSoundSetting } from './SosSoundSetting'
import { Toggle } from '@/components/ui/Toggle'
import { useAccessibilityStore, type TextSize } from '@/stores/accessibilityStore'

const CARD = 'mt-2 rounded-panel border border-line bg-panel px-3.5'
const LABEL = 'font-sans text-sm font-medium text-silver'

const SIZES: { value: TextSize; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'large', label: 'Large' },
  { value: 'xl', label: 'Extra large' },
]

/** How an SOS from someone else gets my attention on this device. */
export function SosAlertSettings() {
  const screenFlash = useAccessibilityStore((s) => s.screenFlash)
  const update = useAccessibilityStore((s) => s.update)
  return (
    <section className="mt-6" aria-labelledby="sos-settings">
      <h2 id="sos-settings" className={LABEL}>
        When someone sends an SOS
      </h2>
      <div className={`${CARD} divide-y divide-line`}>
        <SosSoundSetting />
        <Toggle
          label="Screen flash"
          hint="A slow red pulse around the screen, for when you can’t hear the alarm."
          checked={screenFlash}
          onChange={(on) => update({ screenFlash: on })}
        />
      </div>
    </section>
  )
}

export function AccessibilitySettings() {
  const { textSize, highContrast, reduceMotion, update } = useAccessibilityStore()
  return (
    <>
      <fieldset className="mt-6">
        <legend className={LABEL}>Text size</legend>
        <div className={`${CARD} py-3.5`}>
          <div className="flex gap-1 rounded-3xl bg-abyss p-1">
            {SIZES.map(({ value, label }) => (
              <label
                key={value}
                className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-3xl px-1 text-center text-sm font-medium has-checked:bg-signal has-checked:text-abyss has-focus-visible:outline-2 has-focus-visible:outline-cyan"
              >
                <input
                  type="radio"
                  name="text-size"
                  className="sr-only"
                  checked={textSize === value}
                  onChange={() => update({ textSize: value })}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mt-3 rounded-ctl border border-line p-3" aria-hidden="true">
            <p className="font-semibold text-white">Miguel</p>
            <p className="text-sm text-live">At Home, just now</p>
          </div>
        </div>
      </fieldset>

      <section className="mt-6" aria-labelledby="display-settings">
        <h2 id="display-settings" className={LABEL}>
          Display
        </h2>
        <div className={`${CARD} divide-y divide-line`}>
          <Toggle
            label="High contrast"
            hint="Brighter text and stronger borders, easier to read in sunlight."
            checked={highContrast}
            onChange={(on) => update({ highContrast: on })}
          />
          <Toggle
            label="Reduce motion"
            hint="Turns off animations and map movement."
            checked={reduceMotion}
            onChange={(on) => update({ reduceMotion: on })}
          />
        </div>
      </section>

      <SosAlertSettings />
    </>
  )
}
