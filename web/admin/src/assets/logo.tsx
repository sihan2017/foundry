import { type ImgHTMLAttributes } from 'react'
import assistantAvatarImg from '@/assets/brand/assistant-avatar.jpg'
import foundryLogoImg from '@/assets/brand/foundry-logo.jpg'
import { cn } from '@/lib/utils'

/**
 * Foundry brand icon — geometric prism anvil with luminous cyan core.
 */
export function LogoMark({
  className,
  alt = 'Foundry',
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      src={foundryLogoImg}
      alt={alt}
      className={cn(
        'size-7 shrink-0 rounded-lg object-cover shadow-2xs select-none',
        className
      )}
      {...props}
    />
  )
}

/**
 * Foundry brand badge — slightly larger mark for auth & hero headers.
 */
export function Logo({
  className,
  alt = 'Foundry',
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      id='foundry-logo'
      src={foundryLogoImg}
      alt={alt}
      className={cn(
        'size-9 shrink-0 rounded-xl object-cover shadow-xs select-none',
        className
      )}
      {...props}
    />
  )
}

/**
 * 铸灵 (Foundry AI Assistant) avatar.
 */
export function AssistantAvatar({
  className,
  alt = '铸灵',
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      src={assistantAvatarImg}
      alt={alt}
      className={cn(
        'size-8 shrink-0 rounded-full border border-primary/20 object-cover shadow-2xs select-none',
        className
      )}
      {...props}
    />
  )
}
