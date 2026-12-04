import {
  preconnectOriginsForRoute,
  type PreconnectOrigin,
} from "@/lib/cwv/preconnect";

type Props = {
  route: "/dashboard" | "/map";
};

function LinkTags({ origins }: { origins: PreconnectOrigin[] }) {
  return (
    <>
      {origins.map((origin) => (
        <link
          key={`preconnect:${origin.href}`}
          rel="preconnect"
          href={origin.href}
          {...(origin.crossOrigin ? { crossOrigin: origin.crossOrigin } : {})}
        />
      ))}
      {origins
        .filter((o) => o.dnsPrefetch)
        .map((origin) => (
          <link key={`dns-prefetch:${origin.href}`} rel="dns-prefetch" href={origin.href} />
        ))}
    </>
  );
}

/** Server component — `<link>` tags hoist to `<head>` during static export. */
export default function PreconnectLinks({ route }: Props) {
  const origins = preconnectOriginsForRoute(route);
  if (origins.length === 0) return null;
  return <LinkTags origins={origins} />;
}
