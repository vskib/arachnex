import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Trash2 } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { TextField } from '@/components/ui/TextField'
import { describeError } from '@/services/errors'
import { removeAvatar, updateProfile, uploadAvatar } from '@/services/profile'
import type { ProfileRow } from '@/types/database'
import { profileSchema, type ProfileInput } from '@/utils/validation'

/** Photo, display name and username. Mount with key={profile.id}. */
export function ProfileEditor({ profile }: { profile: ProfileRow }) {
  const qc = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['profile'] }),
      qc.invalidateQueries({ queryKey: ['circle-members'] }),
    ])

  const photo = useMutation({
    mutationFn: (file: File | null) => (file ? uploadAvatar(profile.id, file) : removeAvatar(profile.id)),
    onSettled: refresh,
  })
  const save = useMutation({
    mutationFn: (input: ProfileInput) => updateProfile(profile.id, input),
    onSuccess: async (_d, input) => {
      reset(input)
      await refresh()
    },
  })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: profile.display_name, username: profile.username },
  })

  return (
    <section aria-label="Your profile" className="border-b border-line pb-8">
      <div className="flex items-center gap-4">
        <Avatar name={profile.display_name} url={profile.avatar_url} frame={profile.avatar_frame} size={72} />
        <div className="min-w-0">
          <p className="truncate text-xl">{profile.display_name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a profile photo"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = '' // so picking the same file again still fires
                if (file) photo.mutate(file)
              }}
            />
            <Button
              variant="secondary"
              icon={<Camera className="size-4" aria-hidden="true" />}
              loading={photo.isPending}
              onClick={() => fileRef.current?.click()}
            >
              {profile.avatar_url ? 'Change photo' : 'Add a photo'}
            </Button>
            {profile.avatar_url && (
              <Button
                variant="ghost"
                icon={<Trash2 className="size-4" aria-hidden="true" />}
                disabled={photo.isPending}
                onClick={() => photo.mutate(null)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {photo.isError && (
        <div className="mt-4">
          <Notice tone="error">{describeError(photo.error)}</Notice>
        </div>
      )}

      <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="mt-6 grid gap-4 sm:grid-cols-2">
        <TextField label="Display name" autoComplete="name" error={errors.displayName?.message} {...register('displayName')} />
        <TextField
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.username?.message}
          {...register('username')}
        />
        <div className="flex flex-col items-start gap-3 sm:col-span-2" aria-live="polite">
          {save.isError && <Notice tone="error">{describeError(save.error)}</Notice>}
          <div className="flex items-center gap-3">
            <Button type="submit" loading={save.isPending} disabled={!isDirty}>
              Save changes
            </Button>
            {save.isSuccess && !isDirty && <span className="text-sm text-cyan">Saved</span>}
          </div>
        </div>
      </form>
    </section>
  )
}
