import Header from "./components/header";
import UmamiScript from "./components/umamiScript";
import "./globals.css";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pageTitle = process.env.NODE_ENV == "development" ? "[dev] okiscape" : "okiscape"
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
    <head>
     <title>{ pageTitle }</title>
     <link rel="icon" href="/icon.png" />
    </head>
    <body>
     <Header/>
     {children}
     <UmamiScript domain={process.env.DOMAIN ?? ''} website_id={process.env.UMAMI_WEBSITE_ID ?? ''} />
    </body>
   </html>
  );
}
