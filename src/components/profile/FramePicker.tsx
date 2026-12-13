import { useId } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { FRAMES, type FrameId } from '@/components/ui/avatarFrames'

interface FramePickerProps {
  name: string
  url?: string | null
  value: FrameId
  onChange: (frame: FrameId) => void
}

/** Native radio buttons, so arrow keys and screen readers work as expected. */
export function FramePicker({ name, url, value, onChange }: FramePickerProps) {
  const group = useId()
  return (
    <fieldset>
      <legend className="sr-only">Border</legend>
      <div className="grid max-w-xl grid-cols-4 gap-1 sm:gap-2">
        {FRAMES.map((f) => (
          <label
            key={f.id}
            className="flex cursor-pointer flex-col items-center gap-2.5 rounded-ctl border border-transparent px-1 pt-3.5 pb-2.5 text-center text-xs text-silver hover:bg-white/5 has-checked:border-white/70 has-checked:bg-white/8 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cyan"
          >
            <input
              type="radio"
              name={group}
              value={f.id}
              checked={value === f.id}
              onChange={() => onChange(f.id)}
              className="sr-only"
            />
            <Avatar name={name} url={url} size={54} frame={f.id} />
            {f.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
