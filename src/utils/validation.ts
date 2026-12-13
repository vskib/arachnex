import { z } from 'zod'

/** Mirrors the profiles.username CHECK constraint in the database. */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, 'Use 3–24 lowercase letters, numbers or underscores.')

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter the name your circle will see.')
  .max(50, 'Keep it under 50 characters.')

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.')

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
})
export type LoginInput = z.infer<typeof loginSchema>

const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(72, 'Passwords are limited to 72 characters.')

export const forgotPasswordSchema = z.object({ email: emailSchema })
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

export const newPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords don’t match.',
  })
export type NewPasswordInput = z.infer<typeof newPasswordSchema>

export const registerSchema = z
  .object({
    displayName: displayNameSchema,
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    agree: z.boolean().refine((v) => v, 'Tick the box to create an account.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords don’t match.',
  })
export type RegisterInput = z.infer<typeof registerSchema>

export const profileSchema = z.object({ displayName: displayNameSchema, username: usernameSchema })
export type ProfileInput = z.infer<typeof profileSchema>

/** Mirrors check_in(). */
export const CHECK_IN_NOTE_MAX = 140

/** Mirrors add_place() and the places_name_length CHECK. */
export const PLACE_NAME_MAX = 40
export const placeNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the place a name.')
  .max(PLACE_NAME_MAX, 'Keep it to 40 characters.')

/** Coordinate validation shared with the location service. */
export const coordinatesSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().nonnegative().max(100_000),
})

/** Only allow same-app relative paths, never an external URL. */
export function safeRedirect(from: string | undefined): string {
  if (!from || !from.startsWith('/') || from.startsWith('//')) return '/'
  return from
}

/** Mirrors create_circle() and the circles_name_length CHECK. */
export const circleNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the circle a name.')
  .max(60, 'Keep it under 60 characters.')

export const circleFormSchema = z.object({ name: circleNameSchema })
export type CircleFormInput = z.infer<typeof circleFormSchema>
