import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { useRouter } from "@/client/navigation";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/** A link to another page of the app: a plain click moves there without reloading; a new tab, a modifier or a target goes as the browser does. */
export default function Link({ href, onClick, ...rest }: Props) {
  const router = useRouter();
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target) {
      return;
    }
    e.preventDefault();
    router.push(href);
  };
  return <a href={href} onClick={follow} {...rest} />;
}
