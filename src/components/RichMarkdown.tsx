import { Children, cloneElement, isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Play } from 'lucide-react';
import { normalizeMarkdownBold } from '../lib/markdown';

interface RichMarkdownProps {
  content: string;
  onSelectFallback?: (text: string) => void;
  onRunCode?: (htmlCode: string) => void;
}

function isSafeUrl(href?: string): boolean {
  if (!href) return false;
  return href.startsWith('https://') || href.startsWith('http://');
}

function renderCleanBoldText(node: ReactNode): ReactNode {
  if (typeof node === 'string') {
    if (!node.includes('**')) return node;
    const parts = node.split(/(\*\*[^*\n]+?\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const inner = part.slice(2, -2).trim();
        if (!inner) return null;
        return (
          <strong key={idx} className="font-semibold astra-text-primary">
            {inner}
          </strong>
        );
      }
      return part.includes('**') ? part.replace(/\*\*/g, '') : part;
    });
  }
  if (Array.isArray(node)) {
    return Children.map(node, (child) => renderCleanBoldText(child));
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    if (node.type === 'code' || node.type === 'pre') {
      return node;
    }
    if (node.props && node.props.children !== undefined) {
      return cloneElement(node, undefined, renderCleanBoldText(node.props.children));
    }
  }
  return node;
}

function wrapJsIntoRunnableHtml(rawCode: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body { margin: 0; padding: 24px; background: #06070A; color: #F4F1EA; font-family: system-ui, sans-serif; }
  pre { background: #12141A; border: 1px solid rgba(232,184,75,0.3); border-radius: 12px; padding: 16px; overflow: auto; }
</style>
</head>
<body>
<div id="app"></div>
<pre id="console-out"></pre>
<script>
const out = document.getElementById('console-out');
const origLog = console.log;
console.log = (...args) => {
  origLog(...args);
  out.textContent += args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ') + '\\n';
};
try {
${rawCode}
} catch (err) {
  out.textContent += 'Error: ' + (err && err.message ? err.message : String(err));
}
</script>
</body>
</html>`;
}

export function RichMarkdown({ content, onSelectFallback, onRunCode }: RichMarkdownProps) {
  const [copiedBlockKey, setCopiedBlockKey] = useState<string | null>(null);

  async function copyCodeOnly(codeText: string, key: string) {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedBlockKey(key);
      window.setTimeout(() => setCopiedBlockKey(null), 1800);
    } catch {
      onSelectFallback?.(codeText);
    }
  }

  // Normalize all bold markers & unclosed asterisks outside code blocks/inline code
  const sanitizedContent = normalizeMarkdownBold(content);

  return (
    <div className="space-y-3.5 text-[15.5px] sm:text-[16px] leading-[1.7] astra-text-primary select-text break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-display text-xl sm:text-2xl font-semibold astra-text-primary pt-1.5 tracking-tight">
              {renderCleanBoldText(children)}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-display text-lg sm:text-xl font-semibold astra-text-primary pt-1.5 tracking-tight">
              {renderCleanBoldText(children)}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-display text-base sm:text-lg font-semibold astra-text-gold pt-1">
              {renderCleanBoldText(children)}
            </h3>
          ),
          p: ({ children }) => (
            <p className="leading-[1.7] astra-text-primary">{renderCleanBoldText(children)}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold astra-text-primary">{renderCleanBoldText(children)}</strong>
          ),
          em: ({ children }) => <em className="italic astra-text-secondary">{renderCleanBoldText(children)}</em>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5 astra-text-primary">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 astra-text-primary">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-[1.7]">{renderCleanBoldText(children)}</li>,
          blockquote: ({ children }) => (
            <blockquote className="rounded-xl bg-black/[0.035] dark:bg-white/[0.04] border-l-2 border-[#C68B24] dark:border-[#E8B84B] px-4 py-2.5 italic astra-text-secondary">
              {renderCleanBoldText(children)}
            </blockquote>
          ),
          hr: () => <hr className="border-black/10 dark:border-white/10 my-4" />,
          a: ({ href, children }) =>
            isSafeUrl(href) ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="astra-text-gold underline underline-offset-2 hover:opacity-80"
              >
                {renderCleanBoldText(children)}
              </a>
            ) : (
              <span>{renderCleanBoldText(children)}</span>
            ),
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-2xl border border-black/10 dark:border-white/10 my-3">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-black/[0.04] dark:bg-white/[0.05] font-display text-xs astra-text-gold">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-semibold border-b border-black/10 dark:border-white/10 whitespace-nowrap">
              {renderCleanBoldText(children)}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 border-b border-black/[0.06] dark:border-white/[0.06] astra-text-primary align-top">
              {renderCleanBoldText(children)}
            </td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const match = /language-([a-zA-Z0-9_+-]+)/.exec(className || '');
            const rawCode = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || rawCode.includes('\n');

            if (!isBlock) {
              return (
                <code className="px-1.5 py-0.5 rounded-md bg-black/[0.07] dark:bg-white/[0.09] font-mono text-[13px] astra-text-gold">
                  {children}
                </code>
              );
            }

            const lang = (match?.[1] || 'code').toLowerCase();
            const isPromptBlock = lang === 'prompt' || lang === 'template' || lang === 'script';
            const isRunnable =
              Boolean(onRunCode) &&
              (lang === 'html' || lang === 'htm' || lang === 'svg' || lang === 'js' || lang === 'javascript');
            const blockKey = `${lang}-${rawCode.slice(0, 28)}-${rawCode.length}`;
            const copied = copiedBlockKey === blockKey;

            return (
              <div className="my-3 rounded-[16px] overflow-hidden bg-[#07080C] border border-[#E8B84B]/28 shadow-inner text-[#E6EBF5]">
                <div className="flex items-center justify-between px-3.5 py-2 bg-[#0E1017] border-b border-white/[0.08]">
                  <span className="font-mono text-[11px] text-[#E8B84B] tracking-wide">
                    {isPromptBlock ? 'SCOPED PROMPT BLOCK' : lang.toUpperCase()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isRunnable && onRunCode && (
                      <button
                        type="button"
                        onClick={() =>
                          onRunCode(
                            lang === 'js' || lang === 'javascript'
                              ? wrapJsIntoRunnableHtml(rawCode)
                              : rawCode,
                          )
                        }
                        className="h-7 px-2.5 rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/40 text-[11px] font-medium text-emerald-300 flex items-center gap-1 active:scale-[0.96] transition-all cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Run</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => copyCodeOnly(rawCode, blockKey)}
                      className="h-7 px-2.5 rounded-lg bg-[#E8B84B]/16 hover:bg-[#E8B84B]/26 border border-[#E8B84B]/35 text-[11px] font-medium text-[#F5D37E] flex items-center gap-1.5 active:scale-[0.96] transition-all cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <pre className="p-3.5 overflow-x-auto font-mono text-xs leading-relaxed text-[#E6EBF5] select-text m-0">
                  <code>{rawCode}</code>
                </pre>
              </div>
            );
          },
        }}
      >
        {sanitizedContent}
      </ReactMarkdown>
    </div>
  );
}
