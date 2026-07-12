import { z } from 'zod';
import { USER_TYPES, USER_ROLES } from '../enums';

export const loginSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  password: z.string().min(1, 'Password is required'),
  totp: z.string().length(6).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
  userId: z.string().min(1, 'Username is required'),
  email: z.string().email('Invalid email address'),
  fullName: z.string().min(1, 'Full name is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(/[A-Z]/, 'Needs an uppercase letter')
      .regex(/[0-9]/, 'Needs a digit'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const userUpsertSchema = z.object({
  userId: z.string().min(1, 'User ID is required').max(50),
  password: z.string().min(8).optional(), // required on create, enforced in service
  fullName: z.string().min(1, 'Full name is required').max(200),
  email: z.string().email(),
  designation: z.string().max(100).optional().nullable(),
  userType: z.enum(USER_TYPES).default('USER'),
  role: z.enum(USER_ROLES).default('EMPLOYEE'),
  approveLevel: z.coerce.number().int().min(0).max(9).default(0),
  userGroupId: z.string().uuid(),
  departmentId: z.string().uuid().optional().nullable(),
  custodianId: z.string().uuid().optional().nullable(),
  photoKey: z.string().optional().nullable(),
  canModify: z.boolean().default(true),
  canDelete: z.boolean().default(false),
  isActive: z.boolean().default(true),
  version: z.number().int().optional(),
});
export type UserUpsertInput = z.infer<typeof userUpsertSchema>;

export const userGroupUpsertSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
  permissions: z
    .array(
      z.object({
        resourceType: z.enum(['MENU', 'CATEGORY', 'LOCATION', 'REPORT']),
        resourceKey: z.string().min(1),
        canView: z.boolean().default(false),
        canEdit: z.boolean().default(false),
        canApprove: z.boolean().default(false),
      }),
    )
    .default([]),
  version: z.number().int().optional(),
});
export type UserGroupUpsertInput = z.infer<typeof userGroupUpsertSchema>;
