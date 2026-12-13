import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { parseCode } from '@/services/invitation'

/** Checks only the code's shape; the invitation page looks it up and asks before joining. */
export function JoinCodeForm({ onCode }: { onCode: (code: string) => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()

  function submit(e: FormEvent) {
    e.preventDefault()
    const code = parseCode(value)
    if (code) onCode(code)
    else setError('Codes have 8 letters and numbers, like K7QM-4XNP.')
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label="Invitation code"
        placeholder="XXXX-XXXX"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        error={error}
        onChange={(e) => {
          setValue(e.target.value.toUpperCase())
          setError(undefined)
        }}
        className="invite-code-field"
      />
      <Button type="submit" className="self-start">
        Continue
      </Button>
    </form>
  )
}
