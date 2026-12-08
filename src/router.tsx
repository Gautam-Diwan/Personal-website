import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Toaster } from "sonner";
import { DarkModeProvider } from "./contexts/DarkModeContext";
import { SceneBackground } from "./components/layout/SceneBackground";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { CursorDot } from "./components/layout/CursorDot";
import { SmoothScroll } from "./components/layout/SmoothScroll";
import { DocumentMeta } from "./components/layout/DocumentMeta";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { HomePage } from "./pages/HomePage";
import { AboutPage } from "./pages/AboutPage";
import { GroupPage } from "./pages/GroupPage";
import { VisualizationsPage } from "./pages/VisualizationsPage";
import { WorkInProgress } from "./pages/WorkInProgress";
import { PageContainer } from "./components/ui";
import { GROUPS } from "./lib/groups";
import { ease } from "./lib/motion";

function RootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <DarkModeProvider>
      <SmoothScroll />
      <DocumentMeta />
      <SceneBackground />
      <Navbar />
      <motion.main
        key={pathname}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease }}
        className="min-h-screen"
      >
        <ErrorBoundary key={pathname} fallback={() => <PageError />}>
          <Outlet />
        </ErrorBoundary>
      </motion.main>
      <Footer />
      <Toaster theme="system" />
      <CursorDot />
    </DarkModeProvider>
  );
}

/** Last line of defence: a page crashed, but the navbar and footer still work. */
function PageError() {
  return (
    <PageContainer className="flex min-h-[70svh] items-center pb-20 pt-32">
      <div className="max-w-[40rem]">
        <h1 className="text-[clamp(2.2rem,6vw,3.6rem)] font-black leading-[1.05] tracking-[-0.03em] text-fg">
          Something on this page broke.
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted">
          Reloading usually fixes it. If not, the rest of the site still works.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-6">
          <button
            onClick={() => window.location.reload()}
            className="btn-primary"
          >
            Reload page
          </button>
          <Link to="/" className="btn-ghost">
            Back home
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}

function NotFound() {
  return (
    <PageContainer className="flex min-h-[70svh] items-center pb-20 pt-32">
      <div className="max-w-[40rem]">
        <p
          className="text-sm font-extrabold uppercase tracking-[0.14em]"
          style={{ color: "rgb(var(--ai))" }}
        >
          Error 404
        </p>
        <h1 className="mt-3 text-[clamp(2.6rem,7vw,4.8rem)] font-black leading-[1.02] tracking-[-0.03em] text-fg">
          This page{" "}
          <span style={{ color: "rgb(var(--accent))" }}>drifted off</span>.
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-muted sm:text-xl">
          The link might be old (project pages now open as panels on each domain
          page) or mistyped.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-6">
          <Link to="/" className="btn-primary">
            Back home
          </Link>
          <Link to="/systems" className="btn-ghost">
            Browse projects
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about",
  component: AboutPage,
});

const groupRoutes = GROUPS.map((g) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path: g.path,
    component: () => <GroupPage key={g.id} groupId={g.id} />,
  }),
);

const vizRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/visualizations",
  component: VisualizationsPage,
});

// The blog CMS (components/Blog.tsx) is parked until there are posts to show.
const blogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/blog",
  component: WorkInProgress,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  aboutRoute,
  ...groupRoutes,
  vizRoute,
  blogRoute,
]);

export const router = createRouter({
  routeTree,
  scrollRestoration: true,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
