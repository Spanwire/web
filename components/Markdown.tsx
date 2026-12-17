// Text an agent or a person wrote, drawn as Markdown (#268): paragraphs, lists, code, links, tables, quotes. Raw HTML in it stays text
// (react-markdown never renders it), and links open in a new tab without handing over the page. The elements are styled from here, by
// descendant selectors, so only the link needs its own component.
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

const COMPONENTS: Components = {
  a: ({ node: _node, children, ...p }) => (
    <a {...p} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
};

/** How each element looks: block spacing, lists, headings (one size up at most), quotes, code, tables that scroll only within themselves. */
const LOOK = [
  "[&_:is(p,ul,ol,pre,blockquote,table)]:my-2 [&>div>:first-child]:mt-0 [&>div>:last-child]:mb-0",
  "[&_ul]:list-disc [&_ol]:list-decimal [&_:is(ul,ol)]:pl-5 [&_li]:my-0.5",
  "[&_:is(h1,h2)]:mt-4 [&_:is(h1,h2)]:mb-2 [&_:is(h1,h2)]:text-base [&_:is(h3,h4,h5,h6)]:mt-3 [&_:is(h3,h4,h5,h6)]:mb-1.5 [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_hr]:my-3 [&_hr]:border-border",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em]",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-label [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  // Tables as in the Claude app (#284): only horizontal rules between the rows, no grid, and code in a cell without its own box.
  "[&_table]:block [&_table]:overflow-x-auto [&_table]:border-collapse [&_:is(th,td)]:border-b [&_:is(th,td)]:border-border [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:align-top [&_:is(th,td):first-child]:pl-0 [&_th]:text-left [&_th]:font-semibold [&_tr:last-child_td]:border-b-0 [&_td_code]:bg-transparent [&_td_code]:p-0",
].join(" ");

/** Markdown text, in the size and colour of its surroundings. */
export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("min-w-0 text-sm leading-relaxed break-words", LOOK, className)}>
      <div>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
          {text}
        </ReactMarkdown>
      </div>
    </div>
  );
}
