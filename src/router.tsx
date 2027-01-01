import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { previewPathRewrite } from "@/lib/preview-path-prefix";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    // The desk restores the exact citation button, expanded panels and PDF
    // position itself. A second scroll-to-top on section changes loses that focus.
    scrollRestoration: ({ location }) => location.pathname !== "/",
    rewrite: previewPathRewrite(),
    defaultErrorComponent: AppErrorComponent,
  });
}
