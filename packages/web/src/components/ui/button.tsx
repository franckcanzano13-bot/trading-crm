import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-semibold tracking-tight ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[0_4px_14px_hsl(var(--primary)/0.30)] hover:shadow-[0_6px_20px_hsl(var(--primary)/0.40)] hover:brightness-110',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[0_4px_14px_hsl(var(--destructive)/0.30)] hover:brightness-110',
        outline:
          'border border-border bg-transparent hover:bg-accent hover:border-border/80 text-foreground',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline h-auto p-0',
        buy: 'bg-[linear-gradient(135deg,#10b981,#059669)] text-white shadow-[0_6px_18px_rgba(16,185,129,0.35)] hover:brightness-110',
        sell: 'bg-[linear-gradient(135deg,#f43f5e,#dc2626)] text-white shadow-[0_6px_18px_rgba(239,68,68,0.35)] hover:brightness-110',
      },
      size: {
        default: 'h-10 px-5 rounded-xl',
        sm: 'h-9 px-4 rounded-lg text-xs',
        lg: 'h-12 px-7 rounded-xl text-[15px]',
        xl: 'h-14 px-8 rounded-2xl text-base',
        icon: 'h-10 w-10 rounded-xl',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  )
);
Button.displayName = 'Button';

export { Button, buttonVariants };
