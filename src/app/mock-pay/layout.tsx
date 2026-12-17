import "../globals.css";

export const metadata = { title: "Sandbox checkout", robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
