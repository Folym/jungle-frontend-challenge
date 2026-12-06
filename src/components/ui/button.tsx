// Adapted from the shadcn/ui Radix Button.
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from './cn'

const buttonVariants = cva('ui-button', {
  variants: {
    variant: {
      default: 'button',
      ghost: 'text-button',
    },
  },
  defaultVariants: { variant: 'default' },
})

export function Button({
  asChild = false, className, variant, type, ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return (
    <Component data-slot="button" type={asChild ? undefined : type ?? 'button'}
      className={cn(buttonVariants({ variant }), className)} {...props} />
  )
}
