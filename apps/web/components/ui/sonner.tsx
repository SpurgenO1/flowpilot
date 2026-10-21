"use client"

import { CheckCircleIcon, InfoIcon, SpinnerIcon, WarningIcon, WarningOctagonIcon } from "@phosphor-icons/react/dist/ssr"
import { Toaster as Sonner, type ToasterProps } from "sonner"

/* Light-only toaster in the ink style (FlowPilot has no dark theme). */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <CheckCircleIcon weight="fill" className="size-4 text-ok" />,
        info: <InfoIcon className="size-4" />,
        warning: <WarningIcon weight="fill" className="size-4 text-watch" />,
        error: <WarningOctagonIcon weight="fill" className="size-4 text-tape" />,
        loading: <SpinnerIcon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--color-ink)",
          "--normal-text": "var(--color-sheet)",
          "--normal-border": "var(--color-ink)",
          "--border-radius": "6px",
        } as React.CSSProperties
      }
      toastOptions={{ classNames: { toast: "cn-toast font-sans", description: "!text-sheet/70" } }}
      {...props}
    />
  )
}

export { Toaster }
