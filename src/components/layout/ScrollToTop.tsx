import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * A new page opens at its top. Back and forward keep the browser's restored
 * position, and links with a #hash scroll to their own target.
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const type = useNavigationType();
  useEffect(() => {
    if (type !== "POP" && !hash) window.scrollTo(0, 0);
    // Only a change of page scrolls; query and hash updates stay put.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
}
