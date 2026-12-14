import { ScrollViewStyleReset } from "expo-router/html";
import type { PropsWithChildren } from "react";

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <ScrollViewStyleReset />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                function showStartupError(title, detail) {
                  var root = document.getElementById('root');
                  if (!root || root.childNodes.length > 0) return;
                  root.style.display = 'flex';
                  root.style.flexDirection = 'column';
                  root.style.justifyContent = 'center';
                  root.style.alignItems = 'center';
                  root.style.padding = '24px';
                  root.style.fontFamily = 'sans-serif';
                  root.style.backgroundColor = '#F6F7F5';
                  root.style.color = '#141A18';
                  root.innerHTML =
                    '<h2 style="color:#C63D3D;margin:0 0 8px 0;">' + title + '</h2>' +
                    '<pre style="white-space:pre-wrap;word-break:break-word;max-width:720px;font-size:13px;">' +
                    String(detail || 'Unknown error') +
                    '</pre>';
                }
                window.addEventListener('error', function (event) {
                  showStartupError('Startup Error', event.error ? (event.error.stack || event.error.message) : event.message);
                });
                window.addEventListener('unhandledrejection', function (event) {
                  var reason = event.reason;
                  showStartupError('Unhandled Promise Rejection', reason && reason.stack ? reason.stack : reason);
                });
              })();
            `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
