import { useState } from 'react'
import { useI18n } from '@/i18n'
import { Check, Copy } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

function CodeBlock({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const match = /language-(\w+)/.exec(className || '')
  const lang = match?.[1] || ''
  const raw = String(children).replace(/\n$/, '')

  const handleCopy = () => {
    void navigator.clipboard?.writeText(raw)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className='my-3 overflow-hidden rounded-xl border border-border bg-muted/35'>
      <div className='flex items-center justify-between border-b border-border/70 bg-muted/60 px-3 py-1.5 text-[11px] text-muted-foreground'>
        <span className='font-mono uppercase'>{lang || 'code'}</span>
        <button
          type='button'
          aria-label={copied ? t('common.copied') : t('common.copy')}
          onClick={handleCopy}
          className='inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
        >
          {copied ? (
            <>
              <Check className='size-3 text-success' />
              <span>{t('common.copied')}</span>
            </>
          ) : (
            <>
              <Copy className='size-3' />
              <span>{t('common.copy')}</span>
            </>
          )}
        </button>
      </div>
      <pre className='overflow-x-auto p-3 font-mono text-[12.5px] leading-relaxed text-foreground'>
        <code>{raw}</code>
      </pre>
    </div>
  )
}

export function MarkdownMessage({
  content,
  streaming = false,
  className,
}: {
  content: string
  streaming?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'agent-markdown min-w-0 break-words text-[14px] leading-[1.7] text-foreground',
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className='mt-4 mb-2 text-base font-semibold tracking-tight text-foreground first:mt-0'>
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className='mt-4 mb-2 text-[15px] font-semibold tracking-tight text-foreground first:mt-0'>
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className='mt-3 mb-1.5 text-[14px] font-semibold text-foreground first:mt-0'>
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className='my-2 leading-[1.7] first:mt-0 last:mb-0'>
              {children}
            </p>
          ),
          strong: ({ children }) => (
            <strong className='font-semibold text-foreground'>
              {children}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className='my-2 list-disc space-y-1.5 ps-5 first:mt-0 last:mb-0'>
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className='my-2 list-decimal space-y-1.5 ps-5 first:mt-0 last:mb-0'>
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className='leading-[1.65]'>{children}</li>
          ),
          blockquote: ({ children }) => (
            <blockquote className='my-2.5 rounded-e-lg border-s-3 border-primary/50 bg-muted/40 py-2 ps-3.5 pe-3 text-[13px] text-foreground/85'>
              {children}
            </blockquote>
          ),
          hr: () => <hr className='my-3.5 border-border' />,
          a: ({ href, children }) => (
            <a
              href={href}
              target='_blank'
              rel='noreferrer noopener'
              className='font-medium text-primary underline underline-offset-2 hover:text-primary/80'
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className='my-3 overflow-x-auto rounded-xl border border-border bg-card shadow-2xs'>
              <table className='w-full border-collapse text-left text-[13px] tabular-nums'>
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className='bg-muted/65 text-foreground'>{children}</thead>
          ),
          th: ({ children }) => (
            <th className='border-b border-border px-3 py-2 font-semibold whitespace-nowrap'>
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className='border-b border-border/60 px-3 py-2 align-top text-foreground/90'>
              {children}
            </td>
          ),
          tr: ({ children }) => (
            <tr className='transition-colors hover:bg-muted/30 [&:last-child>td]:border-b-0'>
              {children}
            </tr>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className: codeClass, children }) => {
            const text = String(children)
            const isBlock = Boolean(codeClass) || text.includes('\n')
            if (isBlock) {
              return <CodeBlock className={codeClass}>{children}</CodeBlock>
            }
            return (
              <code className='rounded-md bg-muted px-1.5 py-0.5 font-mono text-[12.5px] text-foreground'>
                {children}
              </code>
            )
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {streaming && (
        <span className='ms-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-primary/75 align-middle motion-reduce:animate-none' />
      )}
    </div>
  )
}
