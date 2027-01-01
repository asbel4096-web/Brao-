import type { ReactNode } from "react";

/** يفتح نافذة فوق أي صفحة وينتظر نتيجتها؛ زر الرجوع في المتصفح يلغيها (null). */
export async function openOverlay<T>(render: (close: (result: T | null) => void) => ReactNode): Promise<T | null> {
  const { createRoot } = await import("react-dom/client");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  return new Promise((resolve) => {
    const close = (result: T | null) => {
      window.removeEventListener("popstate", cancel);
      root.unmount();
      host.remove();
      resolve(result);
    };
    const cancel = () => close(null);
    window.addEventListener("popstate", cancel);
    root.render(render(close));
  });
}
