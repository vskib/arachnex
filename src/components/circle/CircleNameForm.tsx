import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { Notice } from '@/components/ui/Notice'
import { describeError } from '@/services/errors'
import { circleFormSchema, type CircleFormInput } from '@/utils/validation'

interface CircleNameFormProps {
  defaultName?: string
  submitLabel: string
  onSubmit: (name: string) => Promise<unknown>
  onCancel?: () => void
  hint?: string
}

/** Shared by "Create circle" and "Rename circle". */
export function CircleNameForm({ defaultName = '', submitLabel, onSubmit, onCancel, hint }: CircleNameFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CircleFormInput>({ resolver: zodResolver(circleFormSchema), defaultValues: { name: defaultName } })

  const submit = handleSubmit(async ({ name }) => {
    try {
      await onSubmit(name)
    } catch (err) {
      setError('root', { message: describeError(err) })
    }
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {errors.root?.message && <Notice tone="error">{errors.root.message}</Notice>}
      <TextField
        label="Circle name"
        placeholder="Family"
        autoComplete="off"
        hint={hint}
        error={errors.name?.message}
        {...register('name')}
      />
      <div className="flex gap-2">
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
