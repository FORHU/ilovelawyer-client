import { NotFoundPage } from "@/components/site/not-found-page";

/** Any address the app doesn't have. Next sends this with every route, so it must not read the request
 * (as ServerSite does): that would stop every static page of the app being static. */
export default function NotFound() {
  return <NotFoundPage />;
}
